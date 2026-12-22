"use client";

import { memo } from "react";
import type { PrayerKey } from "./lib/prayer";

/**
 * Custom crisp SVG icon for each of the 6 daily prayer times.
 */
export const PrayerTimeIcon = memo(function PrayerTimeIcon({ prayer, size = 22 }: { prayer: PrayerKey; size?: number }) {
  switch (prayer) {
    case "fajr":
      return (
        <svg viewBox="0 0 24 24" width={size} height={size} fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
          <path d="M3 17h18" />
          <path d="M6.5 17a5.5 5.5 0 0 1 11 0" />
          <path d="M12 5v2.5M6.2 8.2l1.6 1.6M17.8 8.2l-1.6 1.6" />
          <path d="M8.5 20h7" opacity="0.6" />
        </svg>
      );
    case "sunrise":
      return (
        <svg viewBox="0 0 24 24" width={size} height={size} fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
          <path d="M3 18h18" />
          <path d="M7 18a5 5 0 0 1 10 0" />
          <path d="M12 3v5M9.5 5.5 12 3l2.5 2.5" />
          <path d="M5 12l1.5 1.5M19 12l-1.5 1.5" />
        </svg>
      );
    case "dhuhr":
      return (
        <svg viewBox="0 0 24 24" width={size} height={size} fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
          <circle cx="12" cy="12" r="4.5" />
          <path d="M12 2.5v2.5M12 19v2.5M2.5 12H5M19 12h2.5M5.3 5.3l1.8 1.8M16.9 16.9l1.8 1.8M18.7 5.3l-1.8 1.8M7.1 16.9l-1.8 1.8" />
        </svg>
      );
    case "asr":
      return (
        <svg viewBox="0 0 24 24" width={size} height={size} fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
          <circle cx="12" cy="11" r="4" />
          <path d="M12 3v2M4.5 11H6.5M17.5 11h2M6.7 5.7l1.4 1.4M17.3 5.7l-1.4 1.4" />
          <path d="M4 18h16" />
          <path d="M7 21h10" opacity="0.6" />
        </svg>
      );
    case "maghrib":
      return (
        <svg viewBox="0 0 24 24" width={size} height={size} fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
          <path d="M3 16.5h18" />
          <path d="M7 16.5a5 5 0 0 1 10 0" />
          <path d="M12 8.5V4M9.5 6.5 12 9l2.5-2.5" />
          <path d="M5.5 20h13" opacity="0.6" />
        </svg>
      );
    case "isha":
      return (
        <svg viewBox="0 0 24 24" width={size} height={size} fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
          <path d="M18.8 14.8A7.2 7.2 0 1 1 9.2 5.2a5.8 5.8 0 0 0 9.6 9.6Z" />
          <path d="M16.5 5.5v3M15 7h3" opacity="0.7" />
        </svg>
      );
  }
});

/**
 * Animated celestial medallion SVG matching the currently upcoming prayer.
 */
export const CelestialPrayerArt = memo(function CelestialPrayerArt({ prayer }: { prayer: PrayerKey }) {
  const isNight = prayer === "fajr" || prayer === "isha";
  const isSunset = prayer === "maghrib" || prayer === "sunrise";

  return (
    <div className={`celestial-orb celestial-${prayer}`} aria-hidden="true">
      <svg viewBox="0 0 64 64" width="54" height="54" fill="none">
        <defs>
          <radialGradient id={`orb-glow-${prayer}`} cx="50%" cy="50%" r="50%">
            <stop offset="0%" stopColor="var(--gold)" stopOpacity="0.42" />
            <stop offset="100%" stopColor="var(--gold)" stopOpacity="0" />
          </radialGradient>
        </defs>
        <circle cx="32" cy="32" r="29" fill={`url(#orb-glow-${prayer})`} />
        <circle cx="32" cy="32" r="22" stroke="var(--gold)" strokeWidth="1.2" strokeDasharray="3 4" opacity="0.5" className="celestial-ring-spin" />

        {isNight ? (
          <g className="celestial-float">
            <path
              d="M39.5 36.8A11.8 11.8 0 1 1 26.8 20.5a9.4 9.4 0 0 0 12.7 16.3Z"
              fill="var(--gold)"
              fillOpacity="0.22"
              stroke="var(--gold)"
              strokeWidth="2.1"
              strokeLinejoin="round"
            />
            {prayer === "fajr" && (
              <path d="M16 44h32" stroke="var(--gold)" strokeWidth="1.8" strokeLinecap="round" opacity="0.75" />
            )}
          </g>
        ) : isSunset ? (
          <g className="celestial-float">
            <path d="M14 40h36" stroke="var(--gold)" strokeWidth="2" strokeLinecap="round" />
            <path d="M20 40a12 12 0 0 1 24 0" fill="var(--gold)" fillOpacity="0.24" stroke="var(--gold)" strokeWidth="2" />
            <path d="M32 16v6M21 21l3.5 3.5M43 21l-3.5 3.5" stroke="var(--gold)" strokeWidth="1.9" strokeLinecap="round" />
            <path d="M21 46h22" stroke="var(--gold)" strokeWidth="1.5" strokeLinecap="round" opacity="0.55" />
          </g>
        ) : (
          <g className="celestial-float">
            <circle cx="32" cy="32" r="9.5" fill="var(--gold)" fillOpacity="0.24" stroke="var(--gold)" strokeWidth="2.1" />
            <path
              d="M32 14v4M32 46v4M14 32h4M46 32h4M19.3 19.3l2.8 2.8M41.9 41.9l2.8 2.8M44.7 19.3l-2.8 2.8M22.1 41.9l-2.8 2.8"
              stroke="var(--gold)"
              strokeWidth="1.9"
              strokeLinecap="round"
            />
          </g>
        )}
      </svg>
    </div>
  );
});

/**
 * Reusable sacred Islamic geometric rosette ornament (zero stars) for inside cards & pages.
 */
export const CardRosetteOrnament = memo(function CardRosetteOrnament({
  position = "corner-end",
  size = 156,
  className = "",
}: {
  position?: "corner-start" | "corner-end" | "center";
  size?: number;
  className?: string;
}) {
  return (
    <svg
      className={`card-ornament card-ornament-${position} ${className}`}
      viewBox="0 0 240 240"
      width={size}
      height={size}
      fill="none"
      aria-hidden="true"
    >
      <circle cx="120" cy="120" r="108" stroke="var(--gold)" strokeWidth="1" strokeDasharray="4 6" />
      <circle cx="120" cy="120" r="88" stroke="var(--gold)" strokeWidth="0.9" />
      <circle cx="120" cy="120" r="62" stroke="var(--gold)" strokeWidth="0.8" strokeDasharray="2 5" />
      {[0, 30, 60, 90, 120, 150, 180, 210, 240, 270, 300, 330].map((deg) => (
        <path
          key={deg}
          d="M120 32 C136 58, 136 88, 120 112 C104 88, 104 58, 120 32 Z"
          stroke="var(--gold)"
          strokeWidth="0.85"
          transform={`rotate(${deg} 120 120)`}
        />
      ))}
    </svg>
  );
});

/**
 * Decorative Damascene golden mosaic lattice, illuminated corner spandrels,
 * swaying golden lanterns, and signature geometric rosettes inside the
 * Roznama & Prayer Times hero card (zero stars).
 */
export const IslamicHeroAtmosphere = memo(function IslamicHeroAtmosphere() {
  return (
    <div className="roznama-atmosphere" aria-hidden="true">
      {/* Full-card fine Damascene Golden Mosaic (Interlocking Arabesque Arches) */}
      <svg className="roznama-mosaic-grid" width="100%" height="100%" preserveAspectRatio="none">
        <defs>
          <pattern id="yaqeen-damascene-mosaic" width="56" height="56" patternUnits="userSpaceOnUse">
            {/* Interlocking scalloped Damascene arches & gilded diamond-petal mosaic (no stars) */}
            <path
              d="M0 28 Q14 14 28 0 Q42 14 56 28 Q42 42 28 56 Q14 42 0 28 Z"
              fill="none"
              stroke="var(--gold)"
              strokeWidth="0.95"
            />
            <path
              d="M28 8 C36 16 36 40 28 48 C20 40 20 16 28 8 Z"
              fill="none"
              stroke="var(--gold)"
              strokeWidth="0.7"
              opacity="0.75"
            />
            <path
              d="M8 28 C16 20 40 20 48 28 C40 36 16 36 8 28 Z"
              fill="none"
              stroke="var(--gold)"
              strokeWidth="0.7"
              opacity="0.75"
            />
            <circle cx="28" cy="28" r="3.2" fill="none" stroke="var(--gold)" strokeWidth="0.8" />
            <circle cx="0" cy="0" r="4" fill="none" stroke="var(--gold)" strokeWidth="0.7" />
            <circle cx="56" cy="0" r="4" fill="none" stroke="var(--gold)" strokeWidth="0.7" />
            <circle cx="0" cy="56" r="4" fill="none" stroke="var(--gold)" strokeWidth="0.7" />
            <circle cx="56" cy="56" r="4" fill="none" stroke="var(--gold)" strokeWidth="0.7" />
          </pattern>
        </defs>
        <rect width="100%" height="100%" fill="url(#yaqeen-damascene-mosaic)" />
      </svg>

      {/* Top Illuminated Golden Mosaic Cornice Strip */}
      <div className="roznama-mosaic-ribbon roznama-mosaic-top" />
      <div className="roznama-mosaic-ribbon roznama-mosaic-bottom" />

      {/* Ornate Golden Corner Spandrels (Top-Start & Top-End) */}
      <svg className="hero-spandrel hero-spandrel-start" viewBox="0 0 88 88" width="74" height="74" fill="none">
        <path d="M2 2 H78 C52 10 26 30 14 78 V2 Z" stroke="var(--gold)" strokeWidth="1.2" fill="var(--gold)" fillOpacity="0.08" />
        <path d="M10 10 H58 C38 18 22 34 14 58 V10 Z" stroke="var(--gold)" strokeWidth="0.9" />
        <circle cx="24" cy="24" r="5" stroke="var(--gold)" strokeWidth="1" />
        <circle cx="24" cy="24" r="2" fill="var(--gold)" opacity="0.6" />
      </svg>
      <svg className="hero-spandrel hero-spandrel-end" viewBox="0 0 88 88" width="74" height="74" fill="none">
        <path d="M2 2 H78 C52 10 26 30 14 78 V2 Z" stroke="var(--gold)" strokeWidth="1.2" fill="var(--gold)" fillOpacity="0.08" />
        <path d="M10 10 H58 C38 18 22 34 14 58 V10 Z" stroke="var(--gold)" strokeWidth="0.9" />
        <circle cx="24" cy="24" r="5" stroke="var(--gold)" strokeWidth="1" />
        <circle cx="24" cy="24" r="2" fill="var(--gold)" opacity="0.6" />
      </svg>

      {/* Central rotating sacred geometric rosette watermark behind the day & date */}
      <CardRosetteOrnament position="center" size={244} className="roznama-center-rosette" />

      {/* Mirrored corner geometric rosettes framing the 3x2 prayer grid */}
      <CardRosetteOrnament position="corner-start" size={178} className="roznama-grid-rosette-start" />
      <CardRosetteOrnament position="corner-end" size={178} className="roznama-grid-rosette-end" />

      {/* Subtle Left & Right Hanging Islamic Lanterns */}
      <svg className="hero-lantern hero-lantern-start" viewBox="0 0 44 96" width="38" height="82" fill="none">
        <line x1="22" y1="0" x2="22" y2="26" stroke="var(--gold)" strokeWidth="1.3" opacity="0.55" />
        <path d="M17 26h10l2 5H15l2-5Z" fill="var(--gold)" fillOpacity="0.35" stroke="var(--gold)" strokeWidth="1.2" />
        <path d="M13 31c0-1 3-1 9-1s9 0 9 1l2 14-4 17H15l-4-17 2-14Z" fill="var(--gold)" fillOpacity="0.14" stroke="var(--gold)" strokeWidth="1.3" />
        <ellipse cx="22" cy="45" rx="4.5" ry="7.5" fill="var(--gold)" className="lantern-flame" />
        <path d="M18 62h8l-4 7-4-7Z" fill="var(--gold)" fillOpacity="0.45" />
      </svg>

      <svg className="hero-lantern hero-lantern-end" viewBox="0 0 44 82" width="32" height="66" fill="none">
        <line x1="22" y1="0" x2="22" y2="18" stroke="var(--gold)" strokeWidth="1.3" opacity="0.5" />
        <path d="M17 18h10l2 5H15l2-5Z" fill="var(--gold)" fillOpacity="0.32" stroke="var(--gold)" strokeWidth="1.2" />
        <path d="M13 23c0-1 3-1 9-1s9 0 9 1l2 13-4 15H15l-4-15 2-13Z" fill="var(--gold)" fillOpacity="0.12" stroke="var(--gold)" strokeWidth="1.3" />
        <ellipse cx="22" cy="36" rx="4" ry="6.5" fill="var(--gold)" className="lantern-flame" />
        <path d="M18 51h8l-4 6-4-6Z" fill="var(--gold)" fillOpacity="0.4" />
      </svg>

      {/* Delicate Islamic Mosque Skyline Silhouette */}
      <svg className="hero-mosque-silhouette" viewBox="0 0 420 74" preserveAspectRatio="none" fill="none">
        <path
          d="M0 74V62h24v-8l4-10 4 10v8h18c4-12 16-20 30-20s26 8 30 20h18V32l5-16 5 16v30h26c8-22 25-36 46-36s38 14 46 36h26V32l5-16 5 16v30h18c4-12 16-20 30-20s26 8 30 20h18v-8l4-10 4 10v8h24v12H0Z"
          fill="var(--gold)"
        />
      </svg>
    </div>
  );
});

/**
 * Custom cohesive SVG icons for the home shortcuts and quick spiritual chips.
 */
export function SpiritualIcon({
  kind,
  size = 22,
}: {
  kind: "quran" | "bookmark" | "qibla" | "tasbih" | "names";
  size?: number;
}) {
  switch (kind) {
    case "quran":
      return (
        <svg viewBox="0 0 24 24" width={size} height={size} fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
          <path d="M2.5 5.5c3-.8 6.5-.2 9.5 2 3-2.2 6.5-2.8 9.5-2v12.5c-3-.8-6.5-.2-9.5 2-3-2.2-6.5-2.8-9.5-2V5.5Z" />
          <path d="M12 7.5V20" />
          <path d="M6 10.5h3M15 10.5h3M6 14h3M15 14h3" opacity="0.65" />
        </svg>
      );
    case "bookmark":
      return (
        <svg viewBox="0 0 24 24" width={size} height={size} fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
          <path d="M6.5 4h11a1.5 1.5 0 0 1 1.5 1.5V21l-7-4-7 4V5.5A1.5 1.5 0 0 1 6.5 4Z" />
          <path d="M9.5 9.5h5" opacity="0.7" />
        </svg>
      );
    case "qibla":
      return (
        <svg viewBox="0 0 24 24" width={size} height={size} fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
          <circle cx="12" cy="12" r="9" />
          <polygon points="15.8 8.2 13.7 13.7 8.2 15.8 10.3 10.3" fill="currentColor" fillOpacity="0.22" />
          <circle cx="12" cy="12" r="1.2" fill="currentColor" />
        </svg>
      );
    case "tasbih":
      return (
        <svg viewBox="0 0 24 24" width={size} height={size} fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
          <circle cx="12" cy="4.5" r="1.7" />
          <circle cx="17.5" cy="7.5" r="1.7" />
          <circle cx="18.8" cy="13.5" r="1.7" />
          <circle cx="15" cy="18.2" r="1.7" />
          <circle cx="9" cy="18.2" r="1.7" />
          <circle cx="5.2" cy="13.5" r="1.7" />
          <circle cx="6.5" cy="7.5" r="1.7" />
          <path d="M12 19.5v2.5" />
        </svg>
      );
    case "names":
      return (
        <svg viewBox="0 0 24 24" width={size} height={size} fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
          <path d="M12 3a9 9 0 1 0 9 9 7.2 7.2 0 0 1-9-9Z" />
          <path d="M12 8.5v7M9.5 11.5h5" opacity="0.7" />
        </svg>
      );
  }
}
