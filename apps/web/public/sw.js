const CACHE_NAME = "yaqeen-shell-v11";
const SHELL_URLS = [
  "/", "/download", "/manifest.json", "/yaqeen-emblem-512.png", "/yaqeen-emblem-192.png", "/yaqeen-apple-180.png",
  "/audio/adhan.mp3", "/audio/adhan_haram.mp3", "/audio/adhan_nabawi.mp3",
  "/audio/adhan_aqsa.mp3", "/audio/adhan_basit.mp3", "/audio/tone.mp3",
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

async function networkWithFastCacheFallback(request) {
  const cache = await caches.open(CACHE_NAME);
  const cached = (await cache.match(request)) ?? (await cache.match("/"));

  const networkPromise = fetch(request, { cache: "no-store" }).then(async (response) => {
    if (response.status === 404) {
      return cached ?? response;
    }
    if (response.ok) {
      await cache.put(request, response.clone());
    }
    return response;
  });

  if (cached) {
    let timeoutId;
    const timeoutPromise = new Promise((resolve) => {
      timeoutId = setTimeout(() => resolve(cached), 1200);
    });
    try {
      const winner = await Promise.race([
        networkPromise.catch(() => cached),
        timeoutPromise,
      ]);
      clearTimeout(timeoutId);
      return winner;
    } catch {
      clearTimeout(timeoutId);
      return cached;
    }
  }

  return networkPromise.catch(() => new Response("Offline", { status: 503 }));
}

self.addEventListener("fetch", (event) => {
  const request = event.request;
  const url = new URL(request.url);
  if (request.method !== "GET") return;
  if (/^server\d+\.mp3quran\.net$/.test(url.hostname)) {
    event.respondWith(caches.open("yaqeen-quran-audio-v1").then(async (cache) => {
      const cached = await cache.match(request);
      return cached ?? fetch(request);
    }));
    return;
  }
  if (url.origin !== self.location.origin) return;
  if (url.pathname.startsWith("/api/")) return;
  if (request.mode === "navigate") {
    event.respondWith(networkWithFastCacheFallback(request));
    return;
  }
  if (url.pathname.startsWith("/_next/static/") || SHELL_URLS.includes(url.pathname)) {
    event.respondWith(caches.match(request).then((cached) => cached ?? fetch(request).then((response) => {
      if (response.ok) {
        const copy = response.clone();
        void caches.open(CACHE_NAME).then((cache) => cache.put(request, copy));
      }
      return response;
    })));
  }
});
