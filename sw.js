/* App shell 快取（只快取外殼；行程資料的離線由 Firestore 自己的 IndexedDB 快取負責）
   更新行程頁時把 VERSION 加 1，舊快取會在 activate 時清掉。 */
const VERSION = "v1";
const CACHE = "tokyo-shell-" + VERSION;
const SHELL = ["./", "index.html", "manifest.webmanifest", "icons/icon-192.png", "icons/icon-512.png", "icons/apple-touch-icon.png"];

self.addEventListener("install", e => {
  e.waitUntil(caches.open(CACHE).then(c => c.addAll(SHELL).catch(() => {})).then(() => self.skipWaiting()));
});
self.addEventListener("activate", e => {
  e.waitUntil(caches.keys().then(ks => Promise.all(ks.filter(k => k.startsWith("tokyo-shell-") && k !== CACHE).map(k => caches.delete(k)))).then(() => self.clients.claim()));
});

const cacheable = u =>
  u.origin === location.origin ||
  (u.hostname === "www.gstatic.com" && u.pathname.startsWith("/firebasejs/")) ||
  u.hostname === "fonts.googleapis.com" || u.hostname === "fonts.gstatic.com";

self.addEventListener("fetch", e => {
  const req = e.request, u = new URL(req.url);
  if (req.method !== "GET" || !cacheable(u)) return;       // Firestore / Auth / Worker 請求不經過 SW
  const sameOrigin = u.origin === location.origin;
  if (sameOrigin) {
    // 自家檔案：網路優先（避免卡在舊版），離線才用快取
    e.respondWith(fetch(req).then(r => { if (r.ok) { const cp = r.clone(); caches.open(CACHE).then(c => c.put(req, cp)); } return r; })
      .catch(() => caches.match(req, { ignoreSearch: true }).then(r => r || caches.match("index.html"))));
  } else {
    // SDK 與字型：快取優先，背景更新
    e.respondWith(caches.match(req).then(hit => {
      const net = fetch(req).then(r => { if (r.ok || r.type === "opaque") { const cp = r.clone(); caches.open(CACHE).then(c => c.put(req, cp)); } return r; }).catch(() => hit);
      return hit || net;
    }));
  }
});
