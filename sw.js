// Service worker: ทำให้แอปเปิดได้แม้ออฟไลน์ และติดตั้งลงหน้าจอได้
// เปลี่ยนชื่อแคชทุกครั้งที่ออกเวอร์ชันใหม่ (ให้ตรงกับ APP_VERSION ใน index.html และ version.json)
const CACHE = 'smart-expense-2.13.0';
const SHELL = [
  './',
  './index.html',
  './manifest.webmanifest',
  './google-apps-script.gs',
  './icons/icon.svg?v=2.12',
  './icons/icon-192.png?v=2.12',
  './icons/icon-512.png?v=2.12',
  './icons/maskable-512.png?v=2.12',
  './icons/apple-touch-icon.png?v=2.12'
];

self.addEventListener('install', (event) => {
  event.waitUntil(caches.open(CACHE).then((c) => c.addAll(SHELL)).then(() => self.skipWaiting()));
});

self.addEventListener('activate', (event) => {
  event.waitUntil(
    caches.keys()
      .then((keys) => Promise.all(keys.filter((k) => k !== CACHE).map((k) => caches.delete(k))))
      .then(() => self.clients.claim())
  );
});

self.addEventListener('fetch', (event) => {
  const req = event.request;
  if (req.method !== 'GET') return;
  const url = new URL(req.url);

  // ไฟล์ตรวจเวอร์ชัน: ดึงจากเน็ตเสมอ ไม่ใช้แคช
  if (url.origin === self.location.origin && url.pathname.endsWith('/version.json')) return;

  // หน้าเว็บ: เปิดจากแคชทันที (เร็ว ไม่ต้องรอเน็ต) แล้วอัปเดตแคชเบื้องหลัง
  // แอปตรวจ version.json เอง ถ้ามีเวอร์ชันใหม่จะรีโหลดด้วย ?v=… → กรณีนั้นดึงจากเน็ตก่อนเสมอ
  if (req.mode === 'navigate') {
    const fresh = fetch(req)
      .then((res) => {
        if (res && res.ok) { const copy = res.clone(); caches.open(CACHE).then((c) => c.put('./index.html', copy)); }
        return res;
      });
    if (url.searchParams.has('v')) {
      event.respondWith(fresh.catch(() => caches.match('./index.html')));
      return;
    }
    event.respondWith(
      caches.match('./index.html').then((cached) => {
        if (cached) { event.waitUntil(fresh.catch(() => {})); return cached; }
        return fresh;
      })
    );
    return;
  }

  // ไฟล์ในแอปและฟอนต์: ใช้แคชก่อน แล้วอัปเดตเบื้องหลัง
  const isFont = url.hostname === 'fonts.googleapis.com' || url.hostname === 'fonts.gstatic.com';
  if (url.origin === self.location.origin || isFont) {
    event.respondWith(
      caches.match(req).then((cached) => {
        const network = fetch(req)
          .then((res) => {
            if (res && (res.ok || res.type === 'opaque')) {
              const copy = res.clone();
              caches.open(CACHE).then((c) => c.put(req, copy));
            }
            return res;
          })
          .catch(() => cached);
        return cached || network;
      })
    );
  }
});
