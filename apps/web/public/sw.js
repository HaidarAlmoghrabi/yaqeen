const CACHE_NAME = "yaqeen-shell-v21";
const SHELL_URLS = [
  "/", "/download", "/manifest.json",
  "/yaqeen-emblem-512.png", "/yaqeen-emblem-192.png", "/yaqeen-apple-180.png",
  "/icon-192.png", "/icon-512.png", "/logo.png",
  "/audio/adhan_haram.mp3", "/audio/adhan_nabawi.mp3", "/audio/adhan_aqsa.mp3", "/audio/adhan_basit.mp3",
  "/audio/adhan.mp3", "/audio/tone.mp3", "/audio/pre_prayer_chime.wav",
];

self.addEventListener("install", (event) => {
  event.waitUntil(
    caches.open(CACHE_NAME)
      .then((cache) => cache.addAll(SHELL_URLS))
      .then(() => self.skipWaiting()),
  );
});

self.addEventListener("activate", (event) => {
  event.waitUntil(
    caches.keys()
      .then((keys) => Promise.all(
        keys
          .filter((key) => (key.startsWith("yaqeen-shell-") || key.startsWith("al-maher-shell-")) && key !== CACHE_NAME)
          .map((key) => caches.delete(key)),
      ))
      .then(() => self.clients.claim()),
  );
});

self.addEventListener("message", (event) => {
  if (event.data?.type === "SKIP_WAITING") void self.skipWaiting();
});

async function staleWhileRevalidateNavigation(request, event) {
  const cache = await caches.open(CACHE_NAME);
  const url = new URL(request.url);
  const cached =
    (await cache.match(request)) ??
    (await cache.match(url.pathname)) ??
    (await cache.match("/"));

  const networkPromise = fetch(request, { cache: "no-store" })
    .then(async (response) => {
      if (response.ok) {
        await cache.put(request, response.clone());
        if (url.pathname === "/" && url.search) {
          await cache.put("/", response.clone());
        }
      }
      return response;
    })
    .catch(() => null);

  if (cached) {
    if (event && typeof event.waitUntil === "function") {
      event.waitUntil(networkPromise);
    }
    return cached;
  }

  const networkResponse = await networkPromise;
  return networkResponse ?? new Response("Offline", { status: 503 });
}

self.addEventListener("fetch", (event) => {
  const request = event.request;
  const url = new URL(request.url);
  if (request.method !== "GET") return;
  if (/^(?:server\d+|cdn)\.mp3quran\.net$/.test(url.hostname)) {
    event.respondWith(caches.open("yaqeen-quran-audio-v1").then(async (cache) => {
      const cached = await cache.match(request);
      return cached ?? fetch(request);
    }));
    return;
  }
  if (url.origin !== self.location.origin) return;
  if (url.pathname.startsWith("/api/")) return;
  if (request.mode === "navigate") {
    event.respondWith(staleWhileRevalidateNavigation(request, event));
    return;
  }
  // Cache-first for static assets, audio, icons, and Next.js bundles; network-first with cache fallback for RSC/other GETs
  if (
    url.pathname.startsWith("/_next/static/") ||
    url.pathname.startsWith("/audio/") ||
    SHELL_URLS.includes(url.pathname) ||
    /\.(?:png|jpg|jpeg|webp|svg|ico|woff2?|ttf|css|js|json)$/i.test(url.pathname)
  ) {
    event.respondWith(caches.open(CACHE_NAME).then(async (cache) => {
      const cached = (await cache.match(request)) ?? (await cache.match(url.pathname));
      if (cached) return cached;
      try {
        const response = await fetch(request);
        if (response.ok) {
          void cache.put(request, response.clone());
        }
        return response;
      } catch {
        return new Response("", { status: 504 });
      }
    }));
    return;
  }
  event.respondWith(caches.open(CACHE_NAME).then(async (cache) => {
    try {
      const response = await fetch(request);
      if (response.ok) {
        void cache.put(request, response.clone());
      }
      return response;
    } catch {
      const cached = (await cache.match(request)) ?? (await cache.match(url.pathname));
      return cached ?? new Response("", { status: 504 });
    }
  }));
});
