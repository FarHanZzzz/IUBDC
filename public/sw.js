// Minimal safe Service Worker for PWA installability.
// Intentionally does NOT intercept fetch/navigate requests, preventing
// Chrome/Edge ERR_FAILED errors on redirects and transient network blips.
self.addEventListener("install", () => {
  self.skipWaiting();
});

self.addEventListener("activate", (event) => {
  event.waitUntil(
    caches
      .keys()
      .then((keys) => Promise.all(keys.map((k) => caches.delete(k))))
      .catch(() => {})
      .then(() => self.clients.claim()),
  );
});
