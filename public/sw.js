/* Service worker: fast repeat loads, photos that open instantly and offline, push notifications, app badge. */
const VERSION = "nest-v5";
const MEDIA = "nest-media-v1"; // photos survive app updates; cleared on sign-out
const PAGES = "nest-pages-v1"; // the last copy of each screen, for when there's no connection
const OFFLINE = "/offline";
const MEDIA_LIMIT = 600;
const look = (h) => (h >= 6 && h < 12 ? "morning" : h >= 12 && h < 18 ? "day" : "night");

self.addEventListener("install", (event) => {
  event.waitUntil(caches.open(VERSION).then((c) => c.addAll([OFFLINE])).then(() => self.skipWaiting()));
});

self.addEventListener("activate", (event) => {
  event.waitUntil(
    (async () => {
      // Saved screens point at this build's files, so they go with it; photos stay.
      const keep = [VERSION, MEDIA];
      const keys = await caches.keys();
      await Promise.all(keys.filter((k) => !keep.includes(k)).map((k) => caches.delete(k)));
      // Start the network request for a page while this worker is still waking up.
      if (self.registration.navigationPreload) await self.registration.navigationPreload.enable();
      await self.clients.claim();
    })(),
  );
});

/** Photos live in R2 (or the local S3 stand-in) under permanent, unique keys. */
function isMedia(url) {
  return url.hostname.endsWith(".r2.cloudflarestorage.com") || url.pathname.includes("/storage/v1/s3/");
}

/** A photo's cache key is its object path: the hourly signature in the query string changes, the photo never does. */
function mediaKey(url) {
  return url.origin + url.pathname;
}

async function trim(cache, limit) {
  if (known.size <= limit) return;
  const keys = await cache.keys();
  // Oldest first (insertion order); drop a tenth at a time so this doesn't run on every photo.
  const drop = keys.slice(0, keys.length - limit + Math.ceil(limit / 10));
  await Promise.all(drop.map((k) => (known.delete(k.url), cache.delete(k))));
}

/*
 * Which photos are on the device, known synchronously so a request is only taken over when the answer is
 * already here. Anything else goes to the network exactly as it would without this worker, and a copy is
 * saved in the background. If the worker can't reach the network, photos still load: they just aren't kept.
 */
const known = new Set();
const loading = new Set();
const ready = caches
  .open(MEDIA)
  .then((c) => c.keys())
  .then((keys) => keys.forEach((r) => known.add(r.url)))
  .catch(() => {});

async function keep(url, key) {
  if (loading.has(key)) return;
  loading.add(key);
  try {
    // A CORS copy (R2 allows the app's origin) is stored without the browser's padding for opaque responses.
    const res = await fetch(url, { mode: "cors", credentials: "omit" });
    if (res.ok && res.status === 200) {
      const cache = await caches.open(MEDIA);
      await cache.put(key, res);
      known.add(key);
      await trim(cache, MEDIA_LIMIT);
    }
  } catch {
    // Offline or blocked: nothing to keep this time.
  } finally {
    loading.delete(key);
  }
}

function media(event, url) {
  const key = mediaKey(url);
  if (known.has(key)) {
    event.respondWith(
      caches
        .open(MEDIA)
        .then((c) => c.match(key))
        .then((hit) => hit || fetch(event.request)),
    );
    return;
  }
  event.waitUntil(ready.then(() => (known.has(key) ? undefined : keep(event.request.url, key))));
}

async function page(event) {
  const req = event.request;
  const url = new URL(req.url);
  try {
    const res = (await event.preloadResponse) || (await fetch(req));
    // Keep the latest copy of the main screens for offline use (only real pages, not redirects to sign-in).
    if (res.ok && !res.redirected && ["/", "/activity", "/people", "/me"].includes(url.pathname)) {
      const copy = res.clone();
      event.waitUntil(caches.open(PAGES).then((c) => c.put(url.pathname, copy)));
    }
    return res;
  } catch {
    return (await caches.match(url.pathname, { cacheName: PAGES })) || (await caches.match(OFFLINE));
  }
}

self.addEventListener("fetch", (event) => {
  const req = event.request;
  if (req.method !== "GET") return;
  const url = new URL(req.url);

  // Photos and posters: from the device once seen. Videos stream with range requests, so leave those alone.
  if (isMedia(url)) {
    if (req.destination === "image" && !req.headers.has("range")) media(event, url);
    return;
  }
  if (url.origin !== self.location.origin) return;

  // Build assets are content-hashed: cache forever.
  if (url.pathname.startsWith("/_next/static/") || url.pathname.startsWith("/icons/")) {
    event.respondWith(
      caches.match(req).then(
        (hit) =>
          hit ||
          fetch(req).then((res) => {
            if (res.ok) {
              const copy = res.clone();
              event.waitUntil(caches.open(VERSION).then((c) => c.put(req, copy)));
            }
            return res;
          }),
      ),
    );
    return;
  }

  // Pages are private and always fresh when online; offline, the last copy (or the offline screen).
  if (req.mode === "navigate") event.respondWith(page(event));
});

self.addEventListener("message", (event) => {
  // Signing out wipes everything this device kept: photos and saved screens.
  if (event.data?.type === "nest:sign-out") {
    known.clear();
    event.waitUntil(Promise.all([caches.delete(MEDIA), caches.delete(PAGES)]));
  }
});

self.addEventListener("push", (event) => {
  let data = {};
  try {
    data = event.data ? event.data.json() : {};
  } catch {
    data = { title: "", body: event.data ? event.data.text() : "" };
  }
  event.waitUntil(
    (async () => {
      await self.registration.showNotification(data.title || self.registration.scope.replace(/^https?:\/\//, "").replace(/\/$/, ""), {
        body: data.body || "",
        tag: data.tag,
        // The portrait that fits the hour: awake in the morning, the ducks by day, asleep at night.
        icon: `/icons/app/${look(new Date().getHours())}-192.png`,
        badge: "/icons/96",
        data: { url: data.url || "/" },
      });
      // An open copy of the app refreshes its lists and badge.
      const open = await self.clients.matchAll({ type: "window", includeUncontrolled: true });
      open.forEach((c) => c.postMessage({ type: "nest:refresh" }));
      if (self.navigator.setAppBadge) {
        const shown = await self.registration.getNotifications();
        self.navigator.setAppBadge(shown.length).catch(() => {});
      }
    })(),
  );
});

self.addEventListener("notificationclick", (event) => {
  event.notification.close();
  const target = new URL(event.notification.data?.url || "/", self.location.origin).href;
  event.waitUntil(
    (async () => {
      const wins = await self.clients.matchAll({ type: "window", includeUncontrolled: true });
      const win = wins.find((w) => new URL(w.url).origin === self.location.origin);
      if (win) {
        await win.focus();
        return win.navigate(target);
      }
      return self.clients.openWindow(target);
    })(),
  );
});
