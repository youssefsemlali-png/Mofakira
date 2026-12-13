/* عامل الخدمة: يخزّن واجهة التطبيق ليعمل دون اتصال، ولا يتدخل إلا في ملفاته هو. بيانات المستخدم لا تمرّ عبره. */
const CACHE = 'notebook-pwa-v1';
const SCOPE = self.registration.scope;               // مثال: https://name.github.io/repo/
const FILES = ['index.html', 'manifest.webmanifest', 'icon-192.png', 'icon-512.png',
               'icon-maskable-512.png', 'apple-touch-icon.png'];
const OWN = new Set(['', ...FILES].map(f => new URL(f, SCOPE).href));
const INDEX = new URL('index.html', SCOPE).href;

self.addEventListener('install', e => {
  e.waitUntil(
    caches.open(CACHE)
      .then(c => Promise.all([INDEX, ...FILES.map(f => new URL(f, SCOPE).href)].map(u => c.add(u).catch(() => {}))))
      .then(() => self.skipWaiting())
  );
});

self.addEventListener('activate', e => {
  e.waitUntil(
    caches.keys().then(keys => Promise.all(keys.filter(k => k !== CACHE).map(k => caches.delete(k))))
      .then(() => self.clients.claim())
  );
});

self.addEventListener('fetch', e => {
  const req = e.request;
  if (req.method !== 'GET') return;
  const url = new URL(req.url);
  const clean = url.origin + url.pathname;

  // الصفحة الرئيسية لهذا التطبيق فقط: الشبكة أولاً ثم النسخة المخزّنة
  if (req.mode === 'navigate') {
    if (!OWN.has(clean)) return;
    e.respondWith(
      fetch(req).then(res => {
        const copy = res.clone();
        caches.open(CACHE).then(c => c.put(INDEX, copy));
        return res;
      }).catch(() => caches.match(INDEX))
    );
    return;
  }

  // ملفات هذا التطبيق والخطوط: المخزّن أولاً مع تحديث في الخلفية
  const fonts = url.hostname === 'fonts.googleapis.com' || url.hostname === 'fonts.gstatic.com';
  if (OWN.has(clean) || fonts) {
    e.respondWith(
      caches.match(req).then(cached => {
        const net = fetch(req).then(res => {
          if (res && (res.ok || res.type === 'opaque')) {
            const copy = res.clone();
            caches.open(CACHE).then(c => c.put(req, copy));
          }
          return res;
        }).catch(() => cached);
        return cached || net;
      })
    );
  }
});
