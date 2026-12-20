"use client";

import type { ThemeMode } from "./lib/use-theme-mode";

type ThemeToggleProps = {
  dark: boolean;
  label: string;
  compact?: boolean;
  onToggle: () => void;
};

export function SunIcon() {
  return (
    <svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" strokeWidth="1.9" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      <circle cx="12" cy="12" r="4" />
      <path d="M12 2v2.2M12 19.8V22M4.93 4.93l1.56 1.56M17.51 17.51l1.56 1.56M2 12h2.2M19.8 12H22M4.93 19.07l1.56-1.56M17.51 6.49l1.56-1.56" />
    </svg>
  );
}

export function MoonIcon() {
  return (
    <svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" strokeWidth="1.9" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      <path d="M21 12.8A8.5 8.5 0 1 1 11.2 3a6.8 6.8 0 0 0 9.8 9.8Z" />
    </svg>
  );
}

export function ThemeToggleButton({ dark, label, compact = false, onToggle }: ThemeToggleProps) {
  return (
    <button
      type="button"
      className={compact ? "icon-button theme-toggle-btn compact" : "theme-toggle-btn"}
      aria-label={label}
      aria-pressed={dark}
      title={label}
      onClick={onToggle}
    >
      <span className="theme-toggle-icon">{dark ? <SunIcon /> : <MoonIcon />}</span>
      {!compact && <span className="theme-toggle-label">{label}</span>}
    </button>
  );
}

type ThemeSegmentedProps = {
  themeMode: ThemeMode;
  lightLabel: string;
  darkLabel: string;
  onChange: (mode: ThemeMode) => void;
};

export function ThemeSegmentedControl({ themeMode, lightLabel, darkLabel, onChange }: ThemeSegmentedProps) {
  return (
    <div className="theme-segmented" role="radiogroup" aria-label={`${lightLabel} / ${darkLabel}`}>
      <button
        type="button"
        role="radio"
        aria-checked={themeMode === "light"}
        className={themeMode === "light" ? "active" : ""}
        onClick={() => onChange("light")}
      >
        <SunIcon />
        <span>{lightLabel}</span>
      </button>
      <button
        type="button"
        role="radio"
        aria-checked={themeMode === "dark"}
        className={themeMode === "dark" ? "active" : ""}
        onClick={() => onChange("dark")}
      >
        <MoonIcon />
        <span>{darkLabel}</span>
      </button>
    </div>
  );
}
