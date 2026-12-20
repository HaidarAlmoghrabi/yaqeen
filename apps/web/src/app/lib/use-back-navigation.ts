"use client";

import { useCallback, useEffect, useRef } from "react";

const GUARD_STATE = { yaqeenGuard: true } as const;

/**
 * Reliable Android Chrome / PWA back-button handler with exit confirmation modal support:
 * - Arms history inside real user gestures to defeat Chromium History Manipulation Intervention.
 * - First press outside Home (or inside any modal) returns cleanly to the previous layer / Home.
 * - On Home, calls `onRequestExit()` so the app can display a smooth confirmation dialog.
 * - Returns `confirmExit()` which cleanly leaves the app when the user confirms.
 */
export function useBackNavigation(
  handle: () => boolean,
  onRequestExit: () => void,
  depthKey = "home",
) {
  const handleRef = useRef(handle);
  const onRequestExitRef = useRef(onRequestExit);
  const exitingRef = useRef(false);
  const popListenerRef = useRef<(() => void) | null>(null);

  useEffect(() => {
    handleRef.current = handle;
    onRequestExitRef.current = onRequestExit;
  });

  const confirmExit = useCallback(() => {
    exitingRef.current = true;
    if (popListenerRef.current) {
      window.removeEventListener("popstate", popListenerRef.current);
      popListenerRef.current = null;
    }
    try {
      const nativeBridge = (window as Window & { YaqeenNative?: { exitApp?: () => void } }).YaqeenNative;
      if (nativeBridge?.exitApp) {
        nativeBridge.exitApp();
        return;
      }
    } catch {}
    try {
      window.close();
    } catch {}
    // Step back past our guard entry to leave the PWA / browser session cleanly
    window.history.go(window.history.state?.yaqeenGuard ? -2 : -1);
  }, []);

  useEffect(() => {
    const ensureGuard = () => {
      if (exitingRef.current) return;
      try {
        if (!window.history.state?.yaqeenGuard) {
          window.history.pushState(GUARD_STATE, "", window.location.href);
        }
      } catch {
        // Ignore restricted frames.
      }
    };

    ensureGuard();
    const onUserGesture = () => {
      ensureGuard();
    };

    const onPopState = () => {
      if (exitingRef.current) return;

      if (handleRef.current()) {
        try {
          window.history.pushState(GUARD_STATE, "", window.location.href);
        } catch {}
        return;
      }

      // Already on Home: open smooth "Are you sure you want to exit?" modal
      onRequestExitRef.current();
      try {
        window.history.pushState(GUARD_STATE, "", window.location.href);
      } catch {}
    };

    popListenerRef.current = onPopState;
    (window as Window & { __yaqeenHandleNativeBack?: () => boolean }).__yaqeenHandleNativeBack = () => {
      if (exitingRef.current) return false;
      if (handleRef.current()) return true;
      onRequestExitRef.current();
      return true;
    };
    window.addEventListener("popstate", onPopState);
    window.addEventListener("pointerdown", onUserGesture, { passive: true, capture: true });
    window.addEventListener("touchstart", onUserGesture, { passive: true, capture: true });
    window.addEventListener("click", onUserGesture, { passive: true, capture: true });
    window.addEventListener("keydown", onUserGesture, { passive: true, capture: true });

    return () => {
      popListenerRef.current = null;
      delete (window as Window & { __yaqeenHandleNativeBack?: () => boolean }).__yaqeenHandleNativeBack;
      window.removeEventListener("popstate", onPopState);
      window.removeEventListener("pointerdown", onUserGesture, true);
      window.removeEventListener("touchstart", onUserGesture, true);
      window.removeEventListener("click", onUserGesture, true);
      window.removeEventListener("keydown", onUserGesture, true);
    };
  }, []);

  useEffect(() => {
    if (exitingRef.current) return;
    try {
      if (!window.history.state?.yaqeenGuard) {
        window.history.pushState(GUARD_STATE, "", window.location.href);
      }
    } catch {}
  }, [depthKey]);

  return { confirmExit };
}
