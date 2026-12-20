"use client";

import { useEffect, useRef } from "react";

const GUARD_STATE = { yaqeenGuard: true } as const;

/**
 * Reliable Android Chrome / PWA back-button handler:
 * - Defeats Chromium's History Manipulation Intervention by pushing the guard entry
 *   inside real user gestures (pointerdown / touchstart / click / keydown) AND on
 *   in-app navigation changes (`depthKey`).
 * - First press outside Home (or inside any modal) returns cleanly to the previous
 *   view / Home without exiting.
 * - On Home, the first back press shows `hint()`; only a second consecutive press
 *   within 2.5 seconds exits the app.
 */
export function useBackNavigation(
  handle: () => boolean,
  hint: () => void,
  depthKey = "home",
) {
  const handleRef = useRef(handle);
  const hintRef = useRef(hint);
  const exitingRef = useRef(false);

  useEffect(() => {
    handleRef.current = handle;
    hintRef.current = hint;
  });

  useEffect(() => {
    let armedUntil = 0;

    const ensureGuard = () => {
      if (exitingRef.current) return;
      try {
        if (!window.history.state?.yaqeenGuard) {
          window.history.pushState(GUARD_STATE, "", window.location.href);
        }
      } catch {
        // Ignore SecurityError in restricted frames.
      }
    };

    // Initial best-effort guard + guaranteed user-gesture arming for Android Chrome
    ensureGuard();
    const onUserGesture = () => {
      ensureGuard();
    };

    const onPopState = () => {
      if (exitingRef.current) return;

      // 1. If a modal is open or user is not on Home, go back inside the app first
      if (handleRef.current()) {
        armedUntil = 0;
        try {
          window.history.pushState(GUARD_STATE, "", window.location.href);
        } catch {}
        return;
      }

      // 2. Already on Home: require two consecutive back presses within 2.5s to exit
      if (Date.now() < armedUntil) {
        exitingRef.current = true;
        window.removeEventListener("popstate", onPopState);
        window.history.back();
        return;
      }

      armedUntil = Date.now() + 2500;
      hintRef.current();
      try {
        window.history.pushState(GUARD_STATE, "", window.location.href);
      } catch {}
    };

    window.addEventListener("popstate", onPopState);
    window.addEventListener("pointerdown", onUserGesture, { passive: true, capture: true });
    window.addEventListener("touchstart", onUserGesture, { passive: true, capture: true });
    window.addEventListener("click", onUserGesture, { passive: true, capture: true });
    window.addEventListener("keydown", onUserGesture, { passive: true, capture: true });

    return () => {
      window.removeEventListener("popstate", onPopState);
      window.removeEventListener("pointerdown", onUserGesture, true);
      window.removeEventListener("touchstart", onUserGesture, true);
      window.removeEventListener("click", onUserGesture, true);
      window.removeEventListener("keydown", onUserGesture, true);
    };
  }, []);

  // Whenever the user switches tabs or opens a modal, make sure a guard entry sits on top
  useEffect(() => {
    if (exitingRef.current) return;
    try {
      if (!window.history.state?.yaqeenGuard) {
        window.history.pushState(GUARD_STATE, "", window.location.href);
      }
    } catch {}
  }, [depthKey]);
}
