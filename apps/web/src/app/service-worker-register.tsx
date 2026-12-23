"use client";

import { useEffect, useState } from "react";

export function ServiceWorkerRegister() {
  const [waitingWorker, setWaitingWorker] = useState<ServiceWorker | null>(null);

  useEffect(() => {
    if (!("serviceWorker" in navigator)) return;

    void navigator.serviceWorker
      .register("/sw.js", { updateViaCache: "none" })
      .then((registration) => {
        if (registration.waiting && navigator.serviceWorker.controller) {
          setWaitingWorker(registration.waiting);
        }

        registration.addEventListener("updatefound", () => {
          const installing = registration.installing;
          if (!installing) return;
          installing.addEventListener("statechange", () => {
            if (installing.state === "installed" && navigator.serviceWorker.controller) {
              setWaitingWorker(installing);
            }
          });
        });

        // Soft background check once per session after initial render settles
        window.setTimeout(() => {
          void registration.update().catch(() => {});
        }, 5_000);
      })
      .catch((error: unknown) => console.error("Service worker registration failed:", error));
  }, []);

  if (!waitingWorker) return null;

  return (
    <button
      type="button"
      onClick={() => {
        try {
          waitingWorker.postMessage({ type: "SKIP_WAITING" });
        } catch {}
        window.setTimeout(() => {
          window.location.reload();
        }, 250);
      }}
      style={{
        position: "fixed",
        top: "calc(10px + env(safe-area-inset-top))",
        left: "50%",
        transform: "translateX(-50%)",
        zIndex: 9999,
        padding: "8px 16px",
        borderRadius: 999,
        border: "1px solid rgba(255, 240, 195, 0.7)",
        background: "linear-gradient(135deg, #f1d896, #c99d3b)",
        color: "#121008",
        fontSize: 12.5,
        fontWeight: 800,
        boxShadow: "0 10px 26px rgba(0, 0, 0, 0.35)",
        whiteSpace: "nowrap",
        cursor: "pointer",
      }}
    >
      ✨ يتوفر تحديث جديد — اضغط للتحديث ↻
    </button>
  );
}
