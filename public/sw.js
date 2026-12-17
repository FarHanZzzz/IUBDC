// Safe Service Worker for PWA installability & Real-Time Web Push Notifications.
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

self.addEventListener("push", (event) => {
  let data = {
    title: "IUBDC Notification",
    body: "You have a new club update.",
    url: "/",
    tag: "iubdc",
  };
  if (event.data) {
    try {
      const parsed = event.data.json();
      if (parsed && typeof parsed === "object") {
        data = {
          title: String(parsed.title || data.title),
          body: String(parsed.body || ""),
          url: String(parsed.url || "/"),
          tag: String(parsed.tag || "iubdc"),
        };
      }
    } catch {
      try {
        data.body = event.data.text();
      } catch {}
    }
  }
  event.waitUntil(
    self.registration.showNotification(data.title, {
      body: data.body,
      icon: "/icons/icon-192.png",
      badge: "/icons/icon-192.png",
      vibrate: [140, 60, 140],
      tag: data.tag,
      renotify: true,
      data: { url: data.url },
    }),
  );
});

self.addEventListener("notificationclick", (event) => {
  event.notification.close();
  const targetUrl =
    (event.notification.data && event.notification.data.url) || "/";
  event.waitUntil(
    self.clients
      .matchAll({ type: "window", includeUncontrolled: true })
      .then((clientList) => {
        for (const client of clientList) {
          if ("focus" in client) {
            client.focus();
            if ("navigate" in client && targetUrl) {
              return client.navigate(targetUrl).catch(() => {});
            }
            return;
          }
        }
        if (self.clients.openWindow) {
          return self.clients.openWindow(targetUrl);
        }
      }),
  );
});
