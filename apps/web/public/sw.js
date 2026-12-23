const CACHE_NAME = "yaqeen-shell-v24";
const SHELL_URLS = [
  "/",
  "/manifest.json",
  "/yaqeen-emblem-512.png",
  "/yaqeen-emblem-192.png",
  "/yaqeen-apple-180.png",
  "/icon-192.png",
  "/icon-512.png",
  "/logo.png",
  "/audio/pre_prayer_chime.wav",
];

self.addEventListener("install", (event) => {
  event.waitUntil(
    caches.open(CACHE_NAME)
      .then((cache) =>
        Promise.allSettled(
          SHELL_URLS.map((url) =>
            fetch(url, { cache: "no-store" })
              .then((res) => (res.ok ? cache.put(url, res) : undefined))
              .catch(() => undefined),
          ),
        ),
      )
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

async function networkFirstNavigation(request) {
  const cache = await caches.open(CACHE_NAME);
  const url = new URL(request.url);
  const cached =
    (await cache.match(request)) ??
    (await cache.match(url.pathname)) ??
    (url.pathname === "/" ? await cache.match("/") : undefined);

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

  if (!cached) {
    const res = await networkPromise;
    return res ?? new Response("Offline", { status: 503 });
  }

  // On slow networks (>1.8s), return cached HTML immediately while refreshing in background
  const timeoutPromise = new Promise((resolve) => setTimeout(() => resolve(null), 1800));
  const fastResponse = await Promise.race([networkPromise, timeoutPromise]);
  return fastResponse ?? cached;
}

self.addEventListener("fetch", (event) => {
  const request = event.request;
  const url = new URL(request.url);
  if (request.method !== "GET") return;

  // Cache Quran recitations from mp3quran.net
  if (/^(?:server\d+|cdn)\.mp3quran\.net$/.test(url.hostname)) {
    event.respondWith(caches.open("yaqeen-quran-audio-v1").then(async (cache) => {
      const cached = await cache.match(request);
      return cached ?? fetch(request);
    }));
    return;
  }

  if (url.origin !== self.location.origin) return;

  // Never cache API routes or Next.js RSC data requests
  if (url.pathname.startsWith("/api/")) return;
  if (request.headers.get("RSC") === "1" || url.searchParams.has("_rsc")) return;

  // Admin ads page should always go straight to network
  if (url.pathname.startsWith("/admin-ads")) return;

  // HTML navigations: network-first so updates always apply cleanly; falls back to cache offline
  if (request.mode === "navigate") {
    event.respondWith(networkFirstNavigation(request));
    return;
  }

  // Immutable Next.js static bundles, audio, and image/font assets: cache-first with network fallback
  if (
    url.pathname.startsWith("/_next/static/") ||
    url.pathname.startsWith("/audio/") ||
    /\.(?:png|jpg|jpeg|webp|svg|ico|woff2?|ttf|css|js|json)$/i.test(url.pathname)
  ) {
    event.respondWith(caches.open(CACHE_NAME).then(async (cache) => {
      const cached = await cache.match(request);
      if (cached) return cached;
      try {
        const response = await fetch(request);
        if (response.ok) {
          void cache.put(request, response.clone());
        }
        return response;
      } catch {
        const fallback = await cache.match(url.pathname);
        return fallback ?? new Response("", { status: 504 });
      }
    }));
  }
});
