// Service worker: ทำให้แอปเปิดได้แม้ออฟไลน์ และติดตั้งลงหน้าจอได้
// เปลี่ยนชื่อแคชทุกครั้งที่ออกเวอร์ชันใหม่ (ให้ตรงกับ APP_VERSION ใน index.html และ version.json)
const CACHE = 'smart-expense-2.14.0';
// ฟอนต์แทบไม่เปลี่ยน → แยกแคชไว้ต่างหาก ไม่ต้องโหลดใหม่ทุกเวอร์ชัน (เปลี่ยนไฟล์ฟอนต์เมื่อไรให้เพิ่มเลข)
const FONT_CACHE = 'smart-expense-fonts-1';

const SHELL = ['./index.html', './manifest.webmanifest', './google-apps-script.gs'];
const FONTS = ['./fonts/anuphan-thai.woff2', './fonts/anuphan-latin.woff2'];
const EXTRAS = ['./icons/icon-192.png?v=2.12', './icons/icon-512.png?v=2.12', './icons/apple-touch-icon.png?v=2.12'];

// ข้ามแคชของเบราว์เซอร์ ไม่ให้ได้ไฟล์เก่าค้างตอนติดตั้งเวอร์ชันใหม่
const reload = (url) => new Request(url, { cache: 'reload' });

self.addEventListener('install', (event) => {
  event.waitUntil((async () => {
    const [shell, fonts] = await Promise.all([caches.open(CACHE), caches.open(FONT_CACHE)]);
    await shell.addAll(SHELL.map(reload));
    // ฟอนต์/ไอคอนโหลดไม่ครบก็ยังติดตั้งได้ (จะเก็บเพิ่มเองตอนใช้งาน)
    await Promise.allSettled([
      ...FONTS.map(async (u) => (await fonts.match(u)) || fonts.add(u)),
      ...EXTRAS.map((u) => shell.add(u))
    ]);
    await self.skipWaiting();
  })());
});

self.addEventListener('activate', (event) => {
  event.waitUntil(
    caches.keys()
      .then((keys) => Promise.all(keys.filter((k) => k !== CACHE && k !== FONT_CACHE).map((k) => caches.delete(k))))
      .then(() => self.clients.claim())
  );
});

// เก็บเฉพาะคำตอบที่สมบูรณ์จากเว็บเราเอง (กันหน้าล็อกอิน Wi-Fi / หน้า error มาทับแอป)
const good = (res) => !!res && res.ok && res.type === 'basic' && !res.redirected;
async function save(name, key, res) {
  try { await (await caches.open(name)).put(key, res); } catch { /* พื้นที่เต็ม → ใช้งานต่อได้ตามปกติ */ }
}

async function openPage(event, wantFresh) {
  const cached = await caches.match('./index.html');
  const fresh = fetch(wantFresh ? event.request : new Request('./index.html', { cache: 'no-cache' })).then((res) => {
    if (good(res)) event.waitUntil(save(CACHE, './index.html', res.clone()));
    return res;
  });
  if (cached && !wantFresh) { event.waitUntil(fresh.catch(() => {})); return cached; }
  try {
    const res = await fresh;
    return res.ok || !cached ? res : cached;
  } catch (err) {
    if (cached) return cached;
    throw err;
  }
}

async function asset(event, url) {
  const req = event.request;
  const font = url.pathname.includes('/fonts/');
  const cached = await caches.match(req);
  // ฟอนต์และไฟล์ที่มี ?v= ไม่มีวันเปลี่ยนเนื้อหา → ใช้แคชได้เลย ไม่ต้องต่อเน็ตซ้ำ
  if (cached && (font || url.searchParams.has('v'))) return cached;
  const network = fetch(req).then((res) => {
    if (good(res)) event.waitUntil(save(font ? FONT_CACHE : CACHE, req, res.clone()));
    return res;
  });
  if (cached) { event.waitUntil(network.catch(() => {})); return cached; }
  return network;
}

self.addEventListener('fetch', (event) => {
  const req = event.request;
  if (req.method !== 'GET') return;
  const url = new URL(req.url);
  if (url.origin !== self.location.origin) return;

  // ไฟล์ตรวจเวอร์ชัน: ดึงจากเน็ตเสมอ ไม่ใช้แคช
  if (url.pathname.endsWith('/version.json')) return;

  // หน้าเว็บ: เปิดจากแคชทันที (เร็ว ไม่ต้องรอเน็ต) แล้วอัปเดตแคชเบื้องหลัง
  // แอปตรวจ version.json เอง ถ้ามีเวอร์ชันใหม่จะรีโหลดด้วย ?v=… → กรณีนั้นดึงจากเน็ตก่อนเสมอ
  if (req.mode === 'navigate') { event.respondWith(openPage(event, url.searchParams.has('v'))); return; }

  event.respondWith(asset(event, url));
});
