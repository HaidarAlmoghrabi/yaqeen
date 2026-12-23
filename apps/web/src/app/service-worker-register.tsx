"use client";

import { useEffect } from "react";

export function ServiceWorkerRegister() {
  useEffect(() => {
    if (!("serviceWorker" in navigator)) return;

    // Register cleanly without forcing window.location.reload() mid-session,
    // which caused hanging/reloading loops on slow networks and Android WebViews.
    void navigator.serviceWorker
      .register("/sw.js", { updateViaCache: "none" })
      .then((registration) => {
        if (registration.waiting && navigator.serviceWorker.controller) {
          registration.waiting.postMessage({ type: "SKIP_WAITING" });
        }
        // Soft background check once per session after initial render settles
        window.setTimeout(() => {
          void registration.update().catch(() => {});
        }, 5_000);
      })
      .catch((error: unknown) => console.error("Service worker registration failed:", error));
  }, []);

  return null;
}
