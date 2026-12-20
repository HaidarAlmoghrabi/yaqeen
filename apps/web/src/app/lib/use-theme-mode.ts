"use client";

import { useCallback, useEffect, useState } from "react";

export type ThemeMode = "dark" | "light";

export const THEME_STORAGE_KEY = "yaqeen:theme:v2";
const THEME_EVENT = "yaqeen-theme-change";

const THEME_META: Record<ThemeMode, { themeColor: string; bg: string }> = {
  dark: { themeColor: "#061A15", bg: "#061A15" },
  light: { themeColor: "#F4F1E8", bg: "#F4F1E8" },
};

export function normalizeThemeMode(value: string | null | undefined): ThemeMode {
  return value === "light" ? "light" : "dark";
}

export function applyThemeToDocument(mode: ThemeMode): void {
  if (typeof document === "undefined") return;
  const root = document.documentElement;
  const meta = THEME_META[mode];

  root.dataset.theme = mode;
  root.classList.toggle("dark", mode === "dark");
  root.classList.toggle("light", mode === "light");
  // Declaring `dark light` universally signals Android WebView, Chrome, Samsung Internet,
  // and Xiaomi HyperOS/MIUI that this app natively manages dark mode so OS Force Dark stays OFF.
  // Actual colors are driven strictly by `data-theme` and never by OS appearance.
  root.style.colorScheme = "dark light";
  root.style.backgroundColor = meta.bg;

  if (document.body) {
    document.body.dataset.theme = mode;
    document.body.style.colorScheme = "dark light";
    document.body.style.backgroundColor = meta.bg;
  }

  const updateMeta = (name: string, content: string) => {
    let tag = document.querySelector<HTMLMetaElement>(`meta[name="${name}"]`);
    if (!tag) {
      tag = document.createElement("meta");
      tag.name = name;
      document.head.appendChild(tag);
    }
    tag.content = content;
  };

  updateMeta("color-scheme", "dark light");
  updateMeta("supported-color-schemes", "dark light");
  updateMeta("theme-color", meta.themeColor);
}

/**
 * Explicit Light / Dark theme controller locked against OS auto-dark / MIUI forced darkening.
 * Defaults to Yaqeen's signature Royal Emerald Dark theme and never queries OS appearance.
 */
export function useThemeMode() {
  const [themeMode, setThemeModeState] = useState<ThemeMode>("dark");

  useEffect(() => {
    try {
      const saved = window.localStorage.getItem(THEME_STORAGE_KEY);
      const normalized = normalizeThemeMode(saved);
      setThemeModeState(normalized);
      applyThemeToDocument(normalized);
    } catch {
      applyThemeToDocument("dark");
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
