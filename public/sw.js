// KhataVaani service worker: the ledger lives in the browser, so the app shell just has to load offline.
// Navigations: network first, cached copy when offline. Static assets: cache first.
const CACHE = "khatavaani-v3";
const ROUTES = ["./", "insights", "customers", "customer", "settings", "verify", "manifest.webmanifest", "icon.svg", "icon-512.png"];

self.addEventListener("install", (event) => {
  event.waitUntil(
    caches.open(CACHE).then((c) =>
      Promise.all(ROUTES.map((r) => c.add(new Request(new URL(r, self.registration.scope), { cache: "reload" })).catch(() => {}))),
    ).then(() => self.skipWaiting()),
  );
});

self.addEventListener("activate", (event) => {
  event.waitUntil(
    caches.keys().then((keys) => Promise.all(keys.filter((k) => k !== CACHE).map((k) => caches.delete(k)))).then(() => self.clients.claim()),
  );
});

self.addEventListener("message", (event) => {
  if (event.data && event.data.type === "CACHE_URLS") {
    event.waitUntil(
      caches.open(CACHE).then((c) =>
        Promise.all(
          event.data.urls
            .filter((u) => u.startsWith(self.location.origin) && !u.includes("_rsc="))
            .map((u) => c.add(u).catch(() => {})),
        ),
      ),
    );
  }
});

self.addEventListener("fetch", (event) => {
  const req = event.request;
  if (req.method !== "GET" || new URL(req.url).origin !== self.location.origin) return;
  const url = new URL(req.url);
  if (url.pathname.endsWith("/sw.js")) return;

  if (req.mode === "navigate") {
    event.respondWith(
      fetch(req)
        .then((res) => {
          const copy = res.clone();
          caches.open(CACHE).then((c) => c.put(req, copy));
          return res;
        })
        .catch(async () => (await caches.match(req, { ignoreSearch: true })) || (await caches.match(new URL("./", self.registration.scope))) || Response.error()),
    );
    return;
  }

  event.respondWith(
    caches.match(req).then(
      (hit) =>
        hit ||
        fetch(req)
          .then((res) => {
            if (res.ok && !url.search.includes("_rsc=")) {
              const copy = res.clone();
              caches.open(CACHE).then((c) => c.put(req, copy));
            }
            return res;
          })
          .catch(() => hit || Response.error()),
    ),
  );
});
