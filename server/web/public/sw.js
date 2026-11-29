// Service worker: caches ONLY the app shell (HTML, JS, CSS, icons).
// Never caches /api (media, thumbnails, tokens) or the WebSocket.
const CACHE = "pms-shell-__BUILD_ID__";
const PRECACHE = ["/", "/manifest.webmanifest", "/theme-init.js", "/icons/icon-192.png", "/icons/icon-512.png", "/icons/apple-touch-icon.png", ...[/*__ASSETS__*/]];

self.addEventListener("install", (e) => {
  e.waitUntil(caches.open(CACHE).then((c) => c.addAll(PRECACHE)).then(() => self.skipWaiting()));
});

self.addEventListener("activate", (e) => {
  e.waitUntil(caches.keys().then((keys) => Promise.all(keys.filter((k) => k !== CACHE).map((k) => caches.delete(k)))).then(() => self.clients.claim()));
});

self.addEventListener("fetch", (e) => {
  const req = e.request;
  const url = new URL(req.url);
  if (req.method !== "GET" || url.origin !== self.location.origin) return;
  if (url.pathname.startsWith("/api/") || url.pathname === "/ws" || url.pathname === "/ca.crt") return; // private data: network only
  if (req.mode === "navigate") {
    // Network first so the shell is always fresh; cached shell when the server is unreachable.
    e.respondWith(fetch(req).then((res) => {
      if (res.ok) { const copy = res.clone(); caches.open(CACHE).then((c) => c.put("/", copy)); }
      return res;
    }).catch(() => caches.match("/")));
    return;
  }
  e.respondWith(caches.match(req).then((hit) => hit || fetch(req).then((res) => {
    if (res.ok && (url.pathname.startsWith("/assets/") || url.pathname.startsWith("/icons/"))) {
      const copy = res.clone(); caches.open(CACHE).then((c) => c.put(req, copy));
    }
    return res;
  })));
});
