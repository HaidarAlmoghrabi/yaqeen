"use client";

import { useCallback, useEffect, useState } from "react";

export type ThemeMode = "dark" | "light";

export const THEME_STORAGE_KEY = "yaqeen:theme";
const LEGACY_THEME_KEY = "al-maher:theme";
const THEME_EVENT = "yaqeen-theme-change";

const THEME_META: Record<ThemeMode, { colorScheme: string; themeColor: string }> = {
  light: { colorScheme: "only light", themeColor: "#F6F3EB" },
  dark: { colorScheme: "only dark", themeColor: "#081C17" },
};

export function normalizeThemeMode(value: string | null | undefined): ThemeMode {
  return value === "dark" ? "dark" : "light";
}

export function applyThemeToDocument(mode: ThemeMode): void {
  if (typeof document === "undefined") return;
  const root = document.documentElement;
  const meta = THEME_META[mode];

  root.dataset.theme = mode;
  root.classList.toggle("dark", mode === "dark");
  root.classList.toggle("light", mode === "light");
  root.style.colorScheme = meta.colorScheme;

  const updateMeta = (name: string, content: string) => {
    let tag = document.querySelector<HTMLMetaElement>(`meta[name="${name}"]`);
    if (!tag) {
      tag = document.createElement("meta");
      tag.name = name;
      document.head.appendChild(tag);
    }
    tag.content = content;
  };

  updateMeta("color-scheme", meta.colorScheme);
  updateMeta("theme-color", meta.themeColor);
}

/**
 * Explicit Light / Dark theme controller.
 * Completely independent of the device OS light/dark appearance.
 */
export function useThemeMode() {
  const [themeMode, setThemeModeState] = useState<ThemeMode>(() => {
    if (typeof document !== "undefined") {
      const fromDom = document.documentElement.dataset.theme;
      if (fromDom === "dark" || fromDom === "light") return fromDom;
    }
    return "light";
  });

  useEffect(() => {
    try {
      const saved =
        window.localStorage.getItem(THEME_STORAGE_KEY) ??
        window.localStorage.getItem(LEGACY_THEME_KEY);
      const normalized = normalizeThemeMode(saved);
      setThemeModeState(normalized);
      applyThemeToDocument(normalized);
    } catch {
      applyThemeToDocument("light");
    }

    const onCustomEvent = (event: Event) => {
      const detail = (event as CustomEvent<ThemeMode>).detail;
      const next = normalizeThemeMode(detail);
      setThemeModeState(next);
      applyThemeToDocument(next);
    };

    const onStorage = (event: StorageEvent) => {
      if (event.key !== THEME_STORAGE_KEY) return;
      const next = normalizeThemeMode(event.newValue);
      setThemeModeState(next);
      applyThemeToDocument(next);
    };

    window.addEventListener(THEME_EVENT, onCustomEvent);
    window.addEventListener("storage", onStorage);
    return () => {
      window.removeEventListener(THEME_EVENT, onCustomEvent);
      window.removeEventListener("storage", onStorage);
    };
  }, []);

  const setThemeMode = useCallback((mode: ThemeMode) => {
    const next = normalizeThemeMode(mode);
    setThemeModeState(next);
    applyThemeToDocument(next);
    try {
      window.localStorage.setItem(THEME_STORAGE_KEY, next);
    } catch {
      // Ignore private-browsing storage errors.
    }
    if (typeof window !== "undefined") {
      window.dispatchEvent(new CustomEvent<ThemeMode>(THEME_EVENT, { detail: next }));
    }
  }, []);

  const toggleTheme = useCallback(() => {
    setThemeMode(themeMode === "dark" ? "light" : "dark");
  }, [setThemeMode, themeMode]);

  return {
    themeMode,
    dark: themeMode === "dark",
    setThemeMode,
    toggleTheme,
    cycleThemeMode: toggleTheme,
  };
}
