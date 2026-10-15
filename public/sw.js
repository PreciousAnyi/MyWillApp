/* MyWillApp service worker (hand-rolled, no build step).
 *
 * Caches ONLY public, non-personal things:
 *   - Next.js static assets (/_next/static/*: hashed, immutable) and icons: cache-first
 *   - the landing page and /offline: network-first with cache fallback
 * NEVER caches: /api/*, /app/*, /admin/*, /release/*, /checkin/*, /auth/*, or any non-GET.
 * Signed-in pages contain private data, so offline they fall back to /offline.
 */
const VERSION = "mywillapp-v1";
const STATIC_CACHE = `${VERSION}-static`;
const PAGES_CACHE = `${VERSION}-pages`;
const OFFLINE_URL = "/offline";
const PRECACHE = [OFFLINE_URL, "/", "/manifest.webmanifest", "/icons/icon-192.png", "/icons/icon-512.png"];

const NEVER_CACHE = [/^\/api\//, /^\/app(\/|$)/, /^\/admin(\/|$)/, /^\/release\//, /^\/checkin\//, /^\/auth\//];
const PUBLIC_PAGES = new Set(["/", OFFLINE_URL]);

self.addEventListener("install", (event) => {
  event.waitUntil(
    caches
      .open(PAGES_CACHE)
      .then((cache) => cache.addAll(PRECACHE))
      .then(() => self.skipWaiting()),
  );
});

self.addEventListener("activate", (event) => {
  event.waitUntil(
    caches
      .keys()
      .then((keys) => Promise.all(keys.filter((k) => !k.startsWith(VERSION)).map((k) => caches.delete(k))))
      .then(() => self.clients.claim()),
  );
});

self.addEventListener("fetch", (event) => {
  const req = event.request;
  if (req.method !== "GET") return;
  const url = new URL(req.url);
  if (url.origin !== self.location.origin) return;

  if (NEVER_CACHE.some((re) => re.test(url.pathname))) {
    // Network only. Navigations fall back to the offline page when there is no connection.
    if (req.mode === "navigate") {
      event.respondWith(fetch(req).catch(() => caches.match(OFFLINE_URL)));
    }
    return;
  }

  if (url.pathname.startsWith("/_next/static/") || url.pathname.startsWith("/icons/")) {
    event.respondWith(
      caches.match(req).then(
        (hit) =>
          hit ||
          fetch(req).then((res) => {
            if (res.ok) {
              const copy = res.clone();
              caches.open(STATIC_CACHE).then((c) => c.put(req, copy));
            }
            return res;
          }),
      ),
    );
    return;
  }

  if (req.mode === "navigate") {
    event.respondWith(
      fetch(req)
        .then((res) => {
          if (res.ok && PUBLIC_PAGES.has(url.pathname)) {
            const copy = res.clone();
            caches.open(PAGES_CACHE).then((c) => c.put(req, copy));
          }
          return res;
        })
        .catch(() => caches.match(req).then((hit) => hit || caches.match(OFFLINE_URL))),
    );
  }
});
