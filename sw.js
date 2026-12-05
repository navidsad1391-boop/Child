/* ==========================================================================
   نی‌نی‌یار — Service Worker
   هدف: (۱) نصب‌شدن به‌عنوان برنامهٔ واقعی روی گوشی (Chrome / Safari)
        (۲) بازشدن بدون اینترنت — همهٔ فایل‌ها بعد از اولین بازدید کش می‌شوند.
   راهبرد: صفحه و کدها «اول شبکه، بعد کش» (تا آپدیت‌ها فوری بیایند)،
            تصویر و فونت «اول کش» (سریع و آفلاین).
   ========================================================================== */
const V = 'niniyar-v14';
const SHELL = [
  './',
  './index.html',
  './manifest.json',
  './css/style.css',
  './js/app.js',
  './js/camera.js',
  './js/cryaudio.js',
  './js/chat.js',
  './js/who.js',
  './js/vaccines.js',
  './js/sleep.js',
  './js/sound.js',
  './js/jalali.js',
  './assets/who-data.js',
  './assets/aap2022.js',
  './assets/fonts/Vazirmatn-Regular.woff2',
  './assets/fonts/Vazirmatn-Medium.woff2',
  './assets/fonts/Vazirmatn-Bold.woff2',
  './assets/icon-192.png',
  './assets/icon-512.png',
  './assets/card-frame-empty.jpg',
  './assets/milestone-card-7month.jpg',
];

self.addEventListener('install', (e) => {
  e.waitUntil(
    caches.open(V).then((c) => Promise.all(
      SHELL.map((u) => c.add(u).catch(() => null))   // یک فایل نبود، نصب متوقف نشود
    )).then(() => self.skipWaiting())
  );
});

self.addEventListener('activate', (e) => {
  e.waitUntil(
    caches.keys().then((keys) => Promise.all(
      keys.filter((k) => k !== V).map((k) => caches.delete(k))
    )).then(() => self.clients.claim())
  );
});

self.addEventListener('fetch', (e) => {
  const req = e.request;
  if (req.method !== 'GET') return;
  const url = new URL(req.url);
  if (url.origin !== location.origin) return;   // فقط فایل‌های خودمان

  const isDoc = req.mode === 'navigate' || /\.(html|js|css|json)$/.test(url.pathname);
  if (isDoc) {
    e.respondWith(
      fetch(req).then((res) => {
        const cp = res.clone();
        caches.open(V).then((c) => c.put(req, cp)).catch(() => {});
        return res;
      }).catch(() => caches.match(req).then((r) => r || caches.match('./index.html')))
    );
  } else {
    e.respondWith(
      caches.match(req).then((hit) => hit || fetch(req).then((res) => {
        const cp = res.clone();
        caches.open(V).then((c) => c.put(req, cp)).catch(() => {});
        return res;
      }).catch(() => hit))
    );
  }
});
