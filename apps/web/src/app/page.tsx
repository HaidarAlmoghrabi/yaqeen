"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import Image from "next/image";
import Link from "next/link";
import arabicMessages from "../../messages/ar.json";
import englishMessages from "../../messages/en.json";
import {
  DEFAULT_CITY,
  getCachedFormatter,
  getCityById,
  getCityDateParts,
  getNextPrayer,
  getPrayerDay,
  PRAYER_CITIES,
  type PrayerKey,
} from "./lib/prayer";
import { DEFAULT_ANNOUNCEMENTS, type AnnouncementItem } from "./lib/announcements";
import { QURAN_SURAHS } from "./lib/quran";
import { useBackNavigation } from "./lib/use-back-navigation";
import { OFFLINE_WISDOM } from "./lib/wisdom-fallback";
import { useThemeMode } from "./lib/use-theme-mode";
import "./lib/native-bridge";
import type { InstallPrompt } from "./lib/install-prompt";
import type { QuranBookmark } from "./quran-section";
import { PermissionsModal } from "./permissions-modal";
import { AmbientBackdrop } from "./ambient-backdrop";
import { InstallGate } from "./install-gate";
import { CardRosetteOrnament, CelestialPrayerArt, IslamicHeroAtmosphere, PrayerTimeIcon, SpiritualIcon } from "./prayer-art";
import { ThemeSegmentedControl, ThemeToggleButton } from "./theme-toggle";
import { QiblaView } from "./qibla-view";
import { QuranSection } from "./quran-section";
import { AdhkarModal } from "./adhkar-modal";
import { ShareCardModal } from "./share-card-modal";
import { renderPrayerTimesCardDataUrl } from "./lib/share-card";
import { AyatKursiModal } from "./ayat-kursi-modal";
import { IslamicOccasionsModal } from "./islamic-occasions-modal";
import { PrivacyModal } from "./privacy-modal";
import { WeatherForecastCard } from "./weather-forecast-card";
import { ProfileModal, type UserProfile } from "./profile-modal";
import {
  IstighfarChallengeCard,
  type ActiveChallenge,
} from "./istighfar-challenge-card";
import { RadialTasbihNav } from "./radial-tasbih-nav";

type Locale = "ar" | "en";
type Section = "home" | "quran" | "qibla" | "settings";
type PrayerAlertMode = "sound" | "vibrate" | "none";

type AlertPreferences = {
  notifications: boolean;
  prePrayerReminder: boolean;
  voice: string;
  modes: Record<string, PrayerAlertMode>;
};

const translations = {
  ar: arabicMessages,
  en: englishMessages,
} satisfies Record<Locale, Record<string, string>>;

const ALERT_PRAYERS: PrayerKey[] = ["fajr", "dhuhr", "asr", "maghrib", "isha"];
const ALL_PRAYERS: PrayerKey[] = ["fajr", "sunrise", "dhuhr", "asr", "maghrib", "isha"];
const DEFAULT_ALERTS: AlertPreferences = {
  notifications: false,
  prePrayerReminder: true,
  voice: "haram",
  modes: { fajr: "sound", dhuhr: "sound", asr: "sound", maghrib: "sound", isha: "sound" },
};

const CITY_STORAGE_KEY = "yaqeen:city";
const ALERTS_STORAGE_KEY = "yaqeen:prayer-alerts:v2";
const BOOKMARK_STORAGE_KEY = "yaqeen:quran:bookmark";
const LEGACY_BOOKMARK_KEY = "al-maher:quran:bookmark";
const PERMISSIONS_SEEN_KEY = "yaqeen:permissions:seen:v1";

const VOLUME_SILENCE_KEYS = new Set([
  "AudioVolumeUp",
  "AudioVolumeDown",
  "AudioVolumeMute",
  "VolumeUp",
  "VolumeDown",
  "VolumeMute",
]);
const VOLUME_SILENCE_KEYCODES = new Set([24, 25, 173, 174, 175]);

function findNearestCityId(latitude: number, longitude: number): string {
  let best = DEFAULT_CITY;
  let bestDist = Number.POSITIVE_INFINITY;
  for (const candidate of PRAYER_CITIES) {
    const dist = (candidate.latitude - latitude) ** 2 + (candidate.longitude - longitude) ** 2;
    if (dist < bestDist) {
      bestDist = dist;
      best = candidate;
    }
  }
  return best.id;
}

async function dispatchSystemNotification(
  title: string,
  body: string,
  withVibrate: boolean,
  options?: { tag?: string; vibratePattern?: number[] },
): Promise<void> {
  if (typeof window === "undefined") return;
  // Use native Android high-priority heads-up notification when inside Yaqeen APK
  if (window.YaqeenNative?.notify) {
    try {
      const strong = (options?.tag ?? "yaqeen-prayer-alert") === "yaqeen-prayer-alert";
      window.YaqeenNative.notify(title, body, strong && withVibrate);
      return;
    } catch {
      // Fall through to Web Notification API.
    }
  }
  if (!("Notification" in window) || Notification.permission !== "granted") {
    return;
  }
  const vibratePattern = options?.vibratePattern ?? [300, 150, 300, 150, 300];
  try {
    if ("serviceWorker" in navigator) {
      const reg = await navigator.serviceWorker.ready;
      const notifOptions: NotificationOptions & { vibrate?: number[]; renotify?: boolean } = {
        body,
        icon: "/yaqeen-emblem-192.png",
        badge: "/yaqeen-emblem-192.png",
        tag: options?.tag ?? "yaqeen-prayer-alert",
        renotify: true,
        ...(withVibrate ? { vibrate: vibratePattern } : {}),
      };
      await reg.showNotification(title, notifOptions);
      return;
    }
  } catch {
    // Fall through to desktop Notification constructor.
  }
  try {
    new Notification(title, { body, icon: "/yaqeen-emblem-192.png" });
  } catch {
    // Ignore on browsers that require ServiceWorkerRegistration.showNotification.
  }
}

type NativeAudioState = {
  ringerMode: "normal" | "vibrate" | "silent";
  canPlaySound: boolean;
  canVibrate: boolean;
  volumeRatio: number;
};

function readNativeAudioState(): NativeAudioState | null {
  try {
    const raw = window.YaqeenNative?.getAudioStateJson?.();
    if (!raw) return null;
    const parsed = JSON.parse(raw) as Partial<NativeAudioState>;
    if (typeof parsed.canPlaySound === "boolean" && typeof parsed.volumeRatio === "number") {
      return {
        ringerMode:
          parsed.ringerMode === "silent" || parsed.ringerMode === "vibrate"
            ? parsed.ringerMode
            : "normal",
        canPlaySound: parsed.canPlaySound,
        canVibrate: typeof parsed.canVibrate === "boolean" ? parsed.canVibrate : parsed.canPlaySound,
        volumeRatio: Math.max(0, Math.min(1, parsed.volumeRatio)),
      };
    }
  } catch {}
  return null;
}

/**
 * Plays a soft, crystal-clear 3-repeat harmonic bell chime ("3 طنّات خفيفة")
 * using Web Audio API (or /audio/pre_prayer_chime.wav fallback).
 * Strictly respects device silent/vibrate/DND mode and scales with device volume.
 */
async function playGentleChime(): Promise<void> {
  const audioState = readNativeAudioState();
  if (audioState && !audioState.canPlaySound) {
    return;
  }
  const volScale = audioState ? audioState.volumeRatio : 1;
  if (volScale <= 0) return;

  try {
    const AudioCtx =
      window.AudioContext ??
      (window as Window & { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
    if (AudioCtx) {
      const ctx = new AudioCtx();
      if (ctx.state === "suspended") {
        await ctx.resume().catch(() => {});
      }
      const now = ctx.currentTime;
      // Repeat the gentle two-note chime 3 times (0s, 1.45s, 2.90s)
      const offsets = [0, 1.45, 2.9];
      for (const offset of offsets) {
        const notes = [
          { freq: 587.33, start: offset, duration: 0.75, gain: 0.19 * volScale }, // D5 warm fundamental
          { freq: 1174.66, start: offset, duration: 0.45, gain: 0.05 * volScale }, // D6 delicate overtone
          { freq: 880.0, start: offset + 0.19, duration: 0.95, gain: 0.17 * volScale }, // A5 gentle bell lift
          { freq: 1760.0, start: offset + 0.19, duration: 0.5, gain: 0.035 * volScale }, // A6 airy shimmer
        ];
        for (const n of notes) {
          const osc = ctx.createOscillator();
          const amp = ctx.createGain();
          osc.type = "sine";
          osc.frequency.setValueAtTime(n.freq, now + n.start);
          amp.gain.setValueAtTime(0.0001, now + n.start);
          amp.gain.linearRampToValueAtTime(Math.max(0.0002, n.gain), now + n.start + 0.025);
          amp.gain.exponentialRampToValueAtTime(0.0001, now + n.start + n.duration);
          osc.connect(amp);
          amp.connect(ctx.destination);
          osc.start(now + n.start);
          osc.stop(now + n.start + n.duration + 0.04);
        }
      }
      window.setTimeout(() => {
        void ctx.close().catch(() => {});
      }, 4500);
      return;
    }
  } catch {
    // Fall back to pre-bundled 3-repeat chime WAV.
  }
  try {
    const tone = new Audio("/audio/pre_prayer_chime.wav");
    tone.volume = Math.max(0.05, Math.min(1, 0.65 * volScale));
    await tone.play();
  } catch {
    // Ignore autoplay restriction.
  }
}

function formatPrayerTime24Or12(date: Date, locale: Locale, timeZone: string) {
  return getCachedFormatter(locale === "ar" ? "ar-SY" : "en-US", {
    hour: "2-digit",
    minute: "2-digit",
    hour12: true,
    numberingSystem: "latn",
    timeZone,
  }).format(date);
}

function PrayerIcon({ prayer }: { prayer: PrayerKey }) {
  if (prayer === "fajr") {
    return (
      <svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
        <path d="M12 10V6M5.2 12.2l1.4 1.4M18.8 12.2l-1.4 1.4M4 18h16M8 18a4 4 0 0 1 8 0" />
      </svg>
    );
  }
  if (prayer === "sunrise") {
    return (
      <svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
        <path d="M12 4v4M12 4l-2 2M12 4l2 2M4 18h16M7 18a5 5 0 0 1 10 0" />
      </svg>
    );
  }
  if (prayer === "dhuhr") {
    return (
      <svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
        <circle cx="12" cy="12" r="4" />
        <path d="M12 2v2.5M12 19.5V22M4.9 4.9l1.8 1.8M17.3 17.3l1.8 1.8M2 12h2.5M19.5 12H22M4.9 19.1l1.8-1.8M17.3 6.7l1.8-1.8" />
      </svg>
    );
  }
  if (prayer === "asr") {
    return (
      <svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
        <circle cx="12" cy="12" r="3.6" fill="currentColor" />
        <path d="M12 3v2M12 19v2M5.6 5.6l1.4 1.4M17 17l1.4 1.4M3 12h2M19 12h2M5.6 18.4L7 17M17 7l1.4-1.4" />
      </svg>
    );
  }
  if (prayer === "maghrib") {
    return (
      <svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
        <path d="M12 11V7M12 11l-2-2M12 11l2-2M4 18h16M7 18a5 5 0 0 1 10 0" />
      </svg>
    );
  }
  return (
    <svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      <path d="M20 14.5A7.5 7.5 0 1 1 9.5 4a6 6 0 0 0 10.5 10.5Z" />
      <path d="M18 5v2M17 6h2" />
    </svg>
  );
}

function NavIcon({ id }: { id: Section }) {
  if (id === "home") {
    return (
      <svg viewBox="0 0 24 24" width="20" height="20" fill="none" stroke="currentColor" strokeWidth="1.85" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
        <path d="M3 10.5 12 3l9 7.5" />
        <path d="M5 9.5V20a1 1 0 0 0 1 1h4.5v-6h3v6H18a1 1 0 0 0 1-1V9.5" />
      </svg>
    );
  }
  if (id === "quran") {
    return (
      <svg viewBox="0 0 24 24" width="20" height="20" fill="none" stroke="currentColor" strokeWidth="1.85" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
        <path d="M2 5.5A2.5 2.5 0 0 1 4.5 3H11a3 3 0 0 1 3 3v14a2 2 0 0 0-2-2H4.5A2.5 2.5 0 0 1 2 15.5v-10Z" />
        <path d="M22 5.5A2.5 2.5 0 0 0 19.5 3H13a3 3 0 0 0-3 3v14a2 2 0 0 1 2-2h7.5a2.5 2.5 0 0 0 2.5-2.5v-10Z" />
      </svg>
    );
  }
  if (id === "qibla") {
    return (
      <svg viewBox="0 0 24 24" width="20" height="20" fill="none" stroke="currentColor" strokeWidth="1.85" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
        <circle cx="12" cy="12" r="9" />
        <polygon points="15.8 8.2 13.6 13.6 8.2 15.8 10.4 10.4" fill="currentColor" />
      </svg>
    );
  }
  return (
    <svg viewBox="0 0 24 24" width="20" height="20" fill="none" stroke="currentColor" strokeWidth="1.85" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      <circle cx="12" cy="12" r="3" />
      <path d="M19.4 15a1.65 1.65 0 0 0 .33 1.82l.06.06a2 2 0 1 1-2.83 2.83l-.06-.06a1.65 1.65 0 0 0-1.82-.33 1.65 1.65 0 0 0-1 1.51V21a2 2 0 1 1-4 0v-.09a1.65 1.65 0 0 0-1-1.51 1.65 1.65 0 0 0-1.82.33l-.06.06a2 2 0 1 1-2.83-2.83l.06-.06a1.65 1.65 0 0 0 .33-1.82 1.65 1.65 0 0 0-1.51-1H3a2 2 0 1 1 0-4h.09a1.65 1.65 0 0 0 1.51-1 1.65 1.65 0 0 0-.33-1.82l-.06-.06a2 2 0 1 1 2.83-2.83l.06.06a1.65 1.65 0 0 0 1.82.33h.08a1.65 1.65 0 0 0 1-1.51V3a2 2 0 1 1 4 0v.09a1.65 1.65 0 0 0 1 1.51h.08a1.65 1.65 0 0 0 1.82-.33l.06-.06a2 2 0 1 1 2.83 2.83l-.06.06a1.65 1.65 0 0 0-.33 1.82v.08a1.65 1.65 0 0 0 1.51 1H21a2 2 0 1 1 0 4h-.09a1.65 1.65 0 0 0-1.51 1Z" />
    </svg>
  );
}

export default function YaqeenHome() {
  const [hasHydrated, setHasHydrated] = useState(false);
  const [isInstalled, setIsInstalled] = useState(false);
  const [locale, setLocale] = useState<Locale>("ar");
  const { themeMode, dark, setThemeMode, toggleTheme } = useThemeMode();
  const [section, setSection] = useState<Section>("home");
  const [cityId, setCityId] = useState(DEFAULT_CITY.id);
  const [now, setNow] = useState(() => new Date());
  const [selectedDate, setSelectedDate] = useState(() => new Date());
  const [showDatePicker, setShowDatePicker] = useState(false);
  const [dateInput, setDateInput] = useState("");
  const [bookmark, setBookmark] = useState<QuranBookmark | null>(null);
  const [openSurahDirect, setOpenSurahDirect] = useState<number | null>(null);
  const [openAyahDirect, setOpenAyahDirect] = useState<number | null>(null);
  const [alerts, setAlerts] = useState<AlertPreferences>(DEFAULT_ALERTS);
  const [installPrompt, setInstallPrompt] = useState<InstallPrompt | null>(null);
  const [message, setMessage] = useState("");

  // Adhkar, Tasbih & 99 Names modal + Ayat al-Kursi modal
  const [adhkarOpen, setAdhkarOpen] = useState(false);
  const [adhkarMode, setAdhkarMode] = useState<"adhkar" | "tasbih" | "names">("adhkar");
  const [kursiOpen, setKursiOpen] = useState(false);
  const [occasionsOpen, setOccasionsOpen] = useState(false);
  const [privacyOpen, setPrivacyOpen] = useState(false);
  const [isOffline, setIsOffline] = useState(false);

  // Shareable Image Card Studio modal
  const [shareCard, setShareCard] = useState<{ eyebrow: string; text: string; subtitle: string } | null>(null);

  // First-launch permissions onboarding & live Adhan alert banner
  const [showPermissionsModal, setShowPermissionsModal] = useState(false);
  const [activePrayerAlert, setActivePrayerAlert] = useState<string | null>(null);
  const activePrayerAlertRef = useRef<string | null>(null);
  useEffect(() => {
    activePrayerAlertRef.current = activePrayerAlert;
  }, [activePrayerAlert]);
  const [prePrayerNotice, setPrePrayerNotice] = useState<{
    prayer: PrayerKey;
    label: string;
    timeText: string;
  } | null>(null);
  const prePrayerTimerRef = useRef<number | null>(null);
  const nativeFallbackTimerRef = useRef<number | null>(null);
  const adhanDurationTimerRef = useRef<number | null>(null);
  const adhanAudioRef = useRef<HTMLAudioElement>(null);
  const audioUnlockedRef = useRef(false);

  // Announcements state
  const [announcements, setAnnouncements] = useState<AnnouncementItem[]>(DEFAULT_ANNOUNCEMENTS);
  const [showAllAds, setShowAllAds] = useState(false);
  const [activeAd, setActiveAd] = useState<AnnouncementItem | null>(null);
  const [showExitConfirm, setShowExitConfirm] = useState(false);
  const [userProfile, setUserProfile] = useState<UserProfile | null>(null);
  const [showProfileModal, setShowProfileModal] = useState(false);
  const [appUpdate, setAppUpdate] = useState<{
    versionCode?: number;
    versionName: string;
    apkUrl: string;
    notes: string;
    requiresCleanReinstall?: boolean;
  } | null>(null);
  const [updatingApp, setUpdatingApp] = useState(false);
  const [userPoints, setUserPoints] = useState(0);
  const [activeChallenge, setActiveChallenge] = useState<ActiveChallenge | null>(null);
  const [challengeClaimed, setChallengeClaimed] = useState(false);

  // Load saved v2 user profile — prompt new users for name + draw info,
  // and prompt existing users missing draw info ONCE (with their name locked)
  useEffect(() => {
    try {
      const raw = localStorage.getItem("yaqeen:user-profile:v2");
      if (raw) {
        const parsed = JSON.parse(raw) as UserProfile;
        if (parsed && parsed.id && parsed.firstName?.trim()) {
          setUserProfile(parsed);
          const cleanPhoneDigits = (parsed.phone ?? "")
            .replace(/[٠-٩]/g, (d) => String("٠١٢٣٤٥٦٧٨٩".indexOf(d)))
            .replace(/[^\d]/g, "");
          const missingDrawInfo =
            !parsed.gender || !parsed.ageGroup || cleanPhoneDigits.length !== 10;
          if (missingDrawInfo) {
            setShowProfileModal(true);
          }
          return;
        }
      }
      setShowProfileModal(true);
    } catch {
      setShowProfileModal(true);
    }
  }, []);

  // Send live presence heartbeat to Syria map every 60s with accurate native + browser GPS (persisted locally)
  useEffect(() => {
    if (!userProfile) return;
    type SavedCoords = { lat: number; lon: number; accuracy?: number; ts?: number };
    let cachedCoords: SavedCoords | null = null;
    let lastSentAtMs = 0;
    let lastSentCoords: { lat: number; lon: number } | null = null;
    let disposed = false;

    try {
      const savedCoordsRaw = localStorage.getItem("yaqeen:last-coords");
      if (savedCoordsRaw) {
        const parsed = JSON.parse(savedCoordsRaw) as Partial<SavedCoords>;
        if (
          typeof parsed.lat === "number" &&
          typeof parsed.lon === "number" &&
          Number.isFinite(parsed.lat) &&
          Number.isFinite(parsed.lon)
        ) {
          cachedCoords = {
            lat: parsed.lat,
            lon: parsed.lon,
            ...(typeof parsed.accuracy === "number" && Number.isFinite(parsed.accuracy)
              ? { accuracy: parsed.accuracy }
              : {}),
            ...(typeof parsed.ts === "number" && Number.isFinite(parsed.ts) ? { ts: parsed.ts } : {}),
          };
        }
      }
    } catch {}

    const approxDistanceMeters = (aLat: number, aLon: number, bLat: number, bLon: number) => {
      const dLat = (bLat - aLat) * 111_320;
      const dLon = (bLon - aLon) * 111_320 * Math.cos((aLat * Math.PI) / 180);
      return Math.hypot(dLat, dLon);
    };

    const saveCoords = (lat: number, lon: number, accuracy?: number, ts?: number): boolean => {
      if (!Number.isFinite(lat) || !Number.isFinite(lon)) return false;
      if (Math.abs(lat) < 0.001 && Math.abs(lon) < 0.001) return false;
      const nextAcc =
        typeof accuracy === "number" && Number.isFinite(accuracy) && accuracy > 0
          ? accuracy
          : undefined;
      const nextTs = typeof ts === "number" && Number.isFinite(ts) ? ts : Date.now();

      // Reject coarse readings (>1000m) if we already have a much more accurate reading
      if (cachedCoords) {
        const prevAcc = cachedCoords.accuracy ?? 150;
        const prevAgeMs = Math.max(0, Date.now() - (cachedCoords.ts ?? 0));
        if (nextAcc !== undefined && nextAcc > 1000 && prevAcc <= 300 && prevAgeMs < 60 * 60_000) {
          return false;
        }
      }

      cachedCoords = { lat, lon, ...(nextAcc !== undefined ? { accuracy: nextAcc } : {}), ts: nextTs };
      try {
        localStorage.setItem("yaqeen:last-coords", JSON.stringify(cachedCoords));
      } catch {}
      return true;
    };

    const readNativeCoords = () => {
      try {
        const raw = window.YaqeenNative?.getLastKnownLocationJson?.();
        if (raw) {
          const parsed = JSON.parse(raw) as Partial<SavedCoords>;
          if (typeof parsed.lat === "number" && typeof parsed.lon === "number") {
            saveCoords(parsed.lat, parsed.lon, parsed.accuracy, parsed.ts);
          }
        }
      } catch {}
    };

    const sendHeartbeat = (force = false) => {
      if (disposed) return;
      readNativeCoords();
      const now = Date.now();
      const movedSignificantly =
        cachedCoords && lastSentCoords
          ? approxDistanceMeters(
              lastSentCoords.lat,
              lastSentCoords.lon,
              cachedCoords.lat,
              cachedCoords.lon,
            ) >= 25
          : Boolean(cachedCoords && !lastSentCoords);
      if (!force && now - lastSentAtMs < 20_000 && !movedSignificantly) return;
      lastSentAtMs = now;
      if (cachedCoords) {
        lastSentCoords = { lat: cachedCoords.lat, lon: cachedCoords.lon };
      }

      void fetch("/api/presence", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          id: userProfile.id,
          firstName: userProfile.firstName,
          lastName: userProfile.lastName,
          zoneId: userProfile.zoneId,
          ...(userProfile.phone ? { phone: userProfile.phone } : {}),
          ...(userProfile.gender ? { gender: userProfile.gender } : {}),
          ...(typeof userProfile.age === "number" ? { age: userProfile.age } : {}),
          ...(userProfile.ageGroup ? { ageGroup: userProfile.ageGroup } : {}),
          ...(userProfile.address ? { address: userProfile.address } : {}),
          ...(cachedCoords
            ? {
                lat: cachedCoords.lat,
                lon: cachedCoords.lon,
                ...(cachedCoords.accuracy !== undefined ? { accuracy: cachedCoords.accuracy } : {}),
              }
            : {}),
        }),
      })
        .then((res) => (res.ok ? res.json() : null))
        .then((data: { ok?: boolean; profile?: { firstName?: string; lastName?: string } } | null) => {
          const srvFirst = data?.profile?.firstName?.trim();
          const srvLast = typeof data?.profile?.lastName === "string" ? data.profile.lastName.trim() : "";
          if (srvFirst && (srvFirst !== userProfile.firstName || srvLast !== userProfile.lastName)) {
            const synced: UserProfile = {
              ...userProfile,
              firstName: srvFirst,
              lastName: srvLast,
            };
            setUserProfile(synced);
            try {
              localStorage.setItem("yaqeen:user-profile:v2", JSON.stringify(synced));
              localStorage.setItem("yaqeen:user-profile", JSON.stringify(synced));
            } catch {}
          }
        })
        .catch(() => {});
    };

    readNativeCoords();
    sendHeartbeat(true);

    // Battery-smart one-shot GPS fix: turns GPS radio OFF immediately after lock
    // instead of draining the battery with a continuous watchPosition listener.
    let lastGpsFixMs = 0;
    const requestOneShotGps = (force = false) => {
      if (disposed || !("geolocation" in navigator)) return;
      if (document.visibilityState === "hidden") return;
      const now = Date.now();
      if (!force && now - lastGpsFixMs < 5 * 60_000) return;
      lastGpsFixMs = now;

      navigator.geolocation.getCurrentPosition(
        (pos) => {
          if (saveCoords(pos.coords.latitude, pos.coords.longitude, pos.coords.accuracy, pos.timestamp)) {
            sendHeartbeat(true);
          }
        },
        () => {
          // Fast low-power network fallback indoors if high-accuracy GPS times out
          if (!cachedCoords) {
            navigator.geolocation.getCurrentPosition(
              (pos) => {
                if (saveCoords(pos.coords.latitude, pos.coords.longitude, pos.coords.accuracy, pos.timestamp)) {
                  sendHeartbeat(true);
                }
              },
              () => {},
              { enableHighAccuracy: false, maximumAge: 180_000, timeout: 8_000 },
            );
          }
        },
        { enableHighAccuracy: true, maximumAge: 60_000, timeout: 12_000 },
      );
    };

    requestOneShotGps(true);

    // Only send lightweight cached-coord heartbeat while app is visible (every 90s)
    const timer = window.setInterval(() => {
      if (document.visibilityState !== "visible") return;
      sendHeartbeat(true);
    }, 90_000);

    const onVisibility = () => {
      if (document.visibilityState === "visible") {
        readNativeCoords();
        sendHeartbeat(true);
        requestOneShotGps(false);
      }
    };
    document.addEventListener("visibilitychange", onVisibility);

    return () => {
      disposed = true;
      window.clearInterval(timer);
      document.removeEventListener("visibilitychange", onVisibility);
    };
  }, [userProfile]);

  // Record push notification open/read receipt (from ?pr=..., SW message, or Android intent)
  useEffect(() => {
    const reportOpened = (receiptId: string) => {
      const id = receiptId.trim();
      if (!id) return;
      void fetch("/api/push", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ action: "opened", receiptId: id }),
        keepalive: true,
      }).catch(() => {});
    };

    try {
      const params = new URLSearchParams(window.location.search);
      const receiptId = params.get("pr")?.trim();
      if (receiptId) {
        reportOpened(receiptId);
        params.delete("pr");
        const nextSearch = params.toString();
        const nextUrl = `${window.location.pathname}${nextSearch ? `?${nextSearch}` : ""}${window.location.hash}`;
        window.history.replaceState({}, "", nextUrl);
      }
    } catch {}

    const onSwMessage = (event: MessageEvent) => {
      const data = event.data as { type?: string; receiptId?: string } | null;
      if (data?.type === "PUSH_OPENED" && typeof data.receiptId === "string") {
        reportOpened(data.receiptId);
      }
    };

    if ("serviceWorker" in navigator) {
      navigator.serviceWorker.addEventListener("message", onSwMessage);
    }

    const win = window as Window & { __yaqeenPushOpened?: (id: string) => void };
    win.__yaqeenPushOpened = reportOpened;

    return () => {
      if ("serviceWorker" in navigator) {
        navigator.serviceWorker.removeEventListener("message", onSwMessage);
      }
      delete win.__yaqeenPushOpened;
    };
  }, []);

  // Auto-register Web Push (iOS/browser) and Android FCM token for closed-app notifications
  useEffect(() => {
    if (!userProfile) return;

    window.__yaqeenRegisterFcmToken = (token: string) => {
      if (!token || token.length < 16) return;
      void fetch("/api/push", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          action: "subscribe",
          channel: "fcm",
          userId: userProfile.id,
          zoneId: userProfile.zoneId,
          fcmToken: token,
        }),
      }).catch(() => {});
    };

    const registerWebPush = async () => {
      if (
        typeof window === "undefined" ||
        !("serviceWorker" in navigator) ||
        !("PushManager" in window) ||
        !("Notification" in window) ||
        Notification.permission !== "granted"
      ) {
        return;
      }
      try {
        const cfgRes = await fetch("/api/push", { cache: "no-store" });
        if (!cfgRes.ok) return;
        const cfg = (await cfgRes.json()) as {
          webPushConfigured?: boolean;
          publicKey?: string;
        };
        if (!cfg.webPushConfigured || !cfg.publicKey) return;

        const reg = await navigator.serviceWorker.ready;
        const padding = "=".repeat((4 - (cfg.publicKey.length % 4)) % 4);
        const base64 = (cfg.publicKey + padding).replace(/-/g, "+").replace(/_/g, "/");
        const raw = window.atob(base64);
        const keyBytes = new Uint8Array(raw.length);
        for (let i = 0; i < raw.length; i += 1) keyBytes[i] = raw.charCodeAt(i);

        let sub = await reg.pushManager.getSubscription();
        if (!sub) {
          sub = await reg.pushManager.subscribe({
            userVisibleOnly: true,
            applicationServerKey: keyBytes,
          });
        }
        await fetch("/api/push", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            action: "subscribe",
            channel: "web",
            userId: userProfile.id,
            zoneId: userProfile.zoneId,
            subscription: sub.toJSON(),
          }),
        });
      } catch {
        // Ignore push registration errors silently
      }
    };

    void registerWebPush();

    return () => {
      delete window.__yaqeenRegisterFcmToken;
    };
  }, [userProfile]);

  // Fetch user points & active timed Istighfar challenge window (only exists when admin sends it)
  useEffect(() => {
    if (!userProfile) return;
    let disposed = false;
    const loadChallenge = () => {
      void fetch(`/api/challenge?userId=${encodeURIComponent(userProfile.id)}`, {
        cache: "no-store",
      })
        .then((res) => (res.ok ? res.json() : null))
        .then(
          (
            data: {
              activeChallenge?: ActiveChallenge | null;
              alreadyClaimed?: boolean;
              points?: number;
            } | null,
          ) => {
            if (disposed || !data) return;
            setUserPoints(typeof data.points === "number" ? data.points : 0);
            setActiveChallenge(data.activeChallenge ?? null);
            setChallengeClaimed(Boolean(data.alreadyClaimed));
          },
        )
        .catch(() => {});
    };
    loadChallenge();
    const onVisible = () => {
      if (document.visibilityState === "visible") loadChallenge();
    };
    document.addEventListener("visibilitychange", onVisible);
    return () => {
      disposed = true;
      document.removeEventListener("visibilitychange", onVisible);
    };
  }, [userProfile]);

  const handleSaveProfile = useCallback((profile: UserProfile) => {
    setUserProfile((existing) => {
      // Preserve original ID & zoneId so the user's map location stays intact without duplicates
      const next: UserProfile =
        existing && existing.id
          ? {
              id: existing.id,
              firstName: profile.firstName.trim() || existing.firstName,
              lastName: profile.lastName,
              zoneId: existing.zoneId,
              ...(profile.phone || existing.phone ? { phone: profile.phone || existing.phone } : {}),
              ...(profile.gender || existing.gender ? { gender: profile.gender || existing.gender } : {}),
              ...(typeof profile.age === "number"
                ? { age: profile.age }
                : typeof existing.age === "number"
                  ? { age: existing.age }
                  : {}),
              ...(profile.ageGroup || existing.ageGroup
                ? { ageGroup: profile.ageGroup || existing.ageGroup }
                : {}),
              ...(profile.address || existing.address
                ? { address: profile.address || existing.address }
                : {}),
            }
          : profile;
      try {
        localStorage.setItem("yaqeen:user-profile:v2", JSON.stringify(next));
        localStorage.setItem("yaqeen:user-profile", JSON.stringify(next));
        localStorage.setItem("yaqeen:draw-prompt-done-v1", "1");
      } catch {}
      return next;
    });
    setShowProfileModal(false);
    setMessage(
      locale === "ar"
        ? `🎉 مبارك ${profile.firstName}! تم دخول اسمك في السحب بنجاح، نتمنى لك التوفيق`
        : `🎉 Congratulations ${profile.firstName}! Your name has been entered into the draw`,
    );
  }, [locale]);

  const isArabic = locale === "ar";
  const t = useMemo(() => translations[locale], [locale]);
  const tRef = useRef(t);
  useEffect(() => {
    tRef.current = t;
  }, [t]);

  const backDepthKey = `${section}:${showExitConfirm}:${Boolean(shareCard)}:${showPermissionsModal}:${Boolean(activeAd)}:${showAllAds}:${adhkarOpen}:${kursiOpen}:${occasionsOpen}:${privacyOpen}:${showDatePicker}`;

  useEffect(() => {
    const syncOnline = () => setIsOffline(!navigator.onLine);
    syncOnline();
    window.addEventListener("online", syncOnline);
    window.addEventListener("offline", syncOnline);
    return () => {
      window.removeEventListener("online", syncOnline);
      window.removeEventListener("offline", syncOnline);
    };
  }, []);

  const { confirmExit } = useBackNavigation(
    () => {
      if (showExitConfirm) { setShowExitConfirm(false); return true; }
      if (shareCard) { setShareCard(null); return true; }
      if (kursiOpen) { setKursiOpen(false); return true; }
      if (occasionsOpen) { setOccasionsOpen(false); return true; }
      if (privacyOpen) { setPrivacyOpen(false); return true; }
      if (showPermissionsModal) { return true; }
      if (activeAd) { setActiveAd(null); return true; }
      if (showAllAds) { setShowAllAds(false); return true; }
      if (adhkarOpen) { setAdhkarOpen(false); return true; }
      if (showDatePicker) { setShowDatePicker(false); return true; }
      if (section !== "home") { setSection("home"); return true; }
      return false;
    },
    () => setShowExitConfirm(true),
    backDepthKey,
  );

  const city = useMemo(() => getCityById(cityId), [cityId]);
  const themeToggleLabel = dark ? t.switchToLight : t.switchToDark;

  const labels = useMemo<Record<PrayerKey, string>>(
    () => ({
      fajr: t.prayerFajr,
      sunrise: t.prayerSunrise,
      dhuhr: t.prayerDhuhr,
      asr: t.prayerAsr,
      maghrib: t.prayerMaghrib,
      isha: t.prayerIsha,
    }),
    [t],
  );

  useEffect(() => {
    setHasHydrated(true);

    const checkStandalone = () => {
      const params = new URLSearchParams(window.location.search);
      const standalone =
        window.matchMedia("(display-mode: standalone)").matches ||
        window.matchMedia("(display-mode: fullscreen)").matches ||
        window.matchMedia("(display-mode: minimal-ui)").matches ||
        Boolean((navigator as Navigator & { standalone?: boolean }).standalone) ||
        Boolean(window.YaqeenNative) ||
        params.get("source") === "pwa" ||
        params.get("preview") === "1";
      setIsInstalled(standalone);

      // Deep-link from notifications (e.g. Ayat al-Kursi or Daily Quran Wird)
      const openTarget = params.get("open");
      if (openTarget === "kursi") {
        setKursiOpen(true);
      } else if (openTarget === "quran") {
        setSection("quran");
      }
    };
    checkStandalone();

    // Allow Android onNewIntent to deep-link directly into Ayat al-Kursi or Quran while app is already open
    window.__yaqeenOpenTarget = (target: string) => {
      if (target === "kursi") {
        setKursiOpen(true);
      } else if (target === "quran") {
        setSection("quran");
      } else if (target === "home") {
        setSection("home");
      }
    };

    try {
      if (!localStorage.getItem(PERMISSIONS_SEEN_KEY)) {
        setShowPermissionsModal(true);
      }

      const savedCity = localStorage.getItem(CITY_STORAGE_KEY);
      if (savedCity) setCityId(getCityById(savedCity).id);

      const savedAlerts = localStorage.getItem(ALERTS_STORAGE_KEY);
      if (savedAlerts) {
        const parsed = JSON.parse(savedAlerts) as Partial<AlertPreferences>;
        if (parsed.modes && typeof parsed.modes === "object") {
          setAlerts({
            notifications: Boolean(parsed.notifications),
            prePrayerReminder: parsed.prePrayerReminder !== false,
            voice: typeof parsed.voice === "string" ? parsed.voice : "haram",
            modes: { ...DEFAULT_ALERTS.modes, ...parsed.modes },
          });
        }
      }

      const savedBookmark =
        localStorage.getItem(BOOKMARK_STORAGE_KEY) ??
        localStorage.getItem(LEGACY_BOOKMARK_KEY);
      if (savedBookmark) {
        const parsed = JSON.parse(savedBookmark) as { surah?: number; ayah?: number };
        if (Number.isInteger(parsed.surah) && parsed.surah! >= 1 && parsed.surah! <= 114) {
          setBookmark({
            surah: parsed.surah!,
            ayah: Number.isInteger(parsed.ayah) && parsed.ayah! >= 1 ? parsed.ayah! : 1,
          });
        }
      }
    } catch {
      // Ignore storage errors.
    }

    // Fetch live announcements
    void fetch("/api/announcements", { cache: "no-store" })
      .then((res) => (res.ok ? res.json() : null))
      .then((data: { items?: AnnouncementItem[] } | null) => {
        if (data?.items && Array.isArray(data.items) && data.items.length > 0) {
          setAnnouncements(data.items);
        }
      })
      .catch(() => {});

    // Check for newer Android APK release when running inside the Yaqeen Android app
    if (window.YaqeenNative) {
      const currentCode =
        typeof window.YaqeenNative.getAppVersionCode === "function"
          ? window.YaqeenNative.getAppVersionCode()
          : 1;
      void fetch("/api/app-version", { cache: "no-store" })
        .then((res) => (res.ok ? res.json() : null))
        .then(
          (
            info: {
              latestVersionCode?: number;
              latestVersionName?: string;
              apkUrl?: string;
              notesAr?: string;
              notesEn?: string;
            } | null,
          ) => {
            if (
              info &&
              typeof info.latestVersionCode === "number" &&
              info.latestVersionCode > currentCode &&
              info.apkUrl
            ) {
              try {
                const dismissRaw = localStorage.getItem("yaqeen:update-dismissed");
                if (dismissRaw) {
                  const d = JSON.parse(dismissRaw) as { versionCode?: number; until?: number };
                  if (d.versionCode === info.latestVersionCode && typeof d.until === "number" && Date.now() < d.until) {
                    return;
                  }
                }
              } catch {}
              setAppUpdate({
                versionCode: info.latestVersionCode,
                versionName: info.latestVersionName ?? "2.0.0",
                apkUrl: info.apkUrl,
                notes: info.notesAr ?? "",
                requiresCleanReinstall: currentCode <= 10,
              });
            }
          },
        )
        .catch(() => {});
    }

    const onBeforeInstallPrompt = (event: Event) => {
      event.preventDefault();
      const prompt = event as InstallPrompt;
      window.__deferredPrompt = prompt;
      setInstallPrompt(prompt);
    };
    const onPromptAvailable = () => {
      if (window.__deferredPrompt) setInstallPrompt(window.__deferredPrompt);
    };
    const onAppInstalled = () => {
      setIsInstalled(true);
      setInstallPrompt(null);
    };

    window.addEventListener("beforeinstallprompt", onBeforeInstallPrompt);
    window.addEventListener("yaqeen-install-prompt", onPromptAvailable);
    window.addEventListener("appinstalled", onAppInstalled);
    if (window.__deferredPrompt) setInstallPrompt(window.__deferredPrompt);

    return () => {
      delete window.__yaqeenOpenTarget;
      window.removeEventListener("beforeinstallprompt", onBeforeInstallPrompt);
      window.removeEventListener("yaqeen-install-prompt", onPromptAvailable);
      window.removeEventListener("appinstalled", onAppInstalled);
    };
  }, []);

  // Only tick the 1-second live countdown clock when on the Home section and page is visible,
  // avoiding full-tree re-renders while reading Quran, rotating Qibla, or editing Settings.
  useEffect(() => {
    if (section !== "home") return;
    setNow(new Date());
    const timer = window.setInterval(() => {
      if (!document.hidden) {
        setNow(new Date());
      }
    }, 1000);
    const onVisibility = () => {
      if (!document.hidden) {
        setNow(new Date());
      }
    };
    document.addEventListener("visibilitychange", onVisibility);
    return () => {
      window.clearInterval(timer);
      document.removeEventListener("visibilitychange", onVisibility);
    };
  }, [section]);

  const persistAlerts = useCallback((value: AlertPreferences) => {
    setAlerts(value);
    try {
      localStorage.setItem(ALERTS_STORAGE_KEY, JSON.stringify(value));
    } catch {
      // Ignore storage errors.
    }
  }, []);

  const changeCity = useCallback((nextId: string) => {
    const chosen = getCityById(nextId);
    setCityId(chosen.id);
    try {
      localStorage.setItem(CITY_STORAGE_KEY, chosen.id);
    } catch {
      // Ignore storage errors.
    }
  }, []);

  const saveBookmark = useCallback((nextSurah: number, nextAyah: number) => {
    const value: QuranBookmark = { surah: nextSurah, ayah: nextAyah };
    setBookmark(value);
    try {
      localStorage.setItem(BOOKMARK_STORAGE_KEY, JSON.stringify(value));
    } catch {
      // Ignore storage errors.
    }
  }, []);

  const unlockAdhanAudio = useCallback(async () => {
    if (audioUnlockedRef.current) return true;
    // 1. Synchronous Web Audio silent unlock (instant on iOS Safari & Android Chrome)
    try {
      const AudioCtx =
        window.AudioContext ??
        (window as Window & { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
      if (AudioCtx) {
        const ctx = new AudioCtx();
        const buf = ctx.createBuffer(1, 1, 22050);
        const src = ctx.createBufferSource();
        src.buffer = buf;
        src.connect(ctx.destination);
        src.start(0);
        void ctx.resume().catch(() => {});
        audioUnlockedRef.current = true;
      }
    } catch {
      // Ignore WebAudio errors.
    }

    // 2. Non-blocking <audio> prime (bounded to 500ms so slow network never stalls UI)
    const audio = adhanAudioRef.current;
    if (!audio) return audioUnlockedRef.current;
    try {
      audio.src = `/audio/adhan_${alerts.voice}.mp3`;
      audio.muted = true;
      const playPromise = audio.play();
      if (playPromise && typeof playPromise.then === "function") {
        await Promise.race([
          playPromise.then(() => {
            audio.pause();
            audio.currentTime = 0;
            audio.muted = false;
            audioUnlockedRef.current = true;
          }),
          new Promise<void>((resolve) => window.setTimeout(resolve, 500)),
        ]);
      }
      audio.muted = false;
      return true;
    } catch {
      audio.muted = false;
      return audioUnlockedRef.current;
    }
  }, [alerts.voice]);

  // Silently unlock audio on the user's first tap anywhere in the app
  useEffect(() => {
    const onFirstTap = () => {
      void unlockAdhanAudio();
    };
    window.addEventListener("pointerdown", onFirstTap, { once: true, passive: true });
    return () => window.removeEventListener("pointerdown", onFirstTap);
  }, [unlockAdhanAudio]);

  const dismissPrePrayerNotice = useCallback(() => {
    if (prePrayerTimerRef.current !== null) {
      window.clearTimeout(prePrayerTimerRef.current);
      prePrayerTimerRef.current = null;
    }
    setPrePrayerNotice(null);
  }, []);

  const stopAdhanAudio = useCallback(() => {
    if (nativeFallbackTimerRef.current !== null) {
      window.clearTimeout(nativeFallbackTimerRef.current);
      nativeFallbackTimerRef.current = null;
    }
    if (adhanDurationTimerRef.current !== null) {
      window.clearTimeout(adhanDurationTimerRef.current);
      adhanDurationTimerRef.current = null;
    }
    const audio = adhanAudioRef.current;
    if (audio) {
      audio.pause();
      audio.currentTime = 0;
    }
    try {
      if ("vibrate" in navigator) {
        navigator.vibrate(0);
      }
    } catch {}
    try {
      window.YaqeenNative?.setWebAdhanActive?.(false);
      window.YaqeenNative?.stopAdhan?.();
    } catch {}
    setActivePrayerAlert(null);
  }, []);

  // Bidirectional sync with Android native AdhanPlaybackService (including alarms started while phone was locked)
  useEffect(() => {
    window.__yaqeenStopAdhan = () => {
      if (nativeFallbackTimerRef.current !== null) {
        window.clearTimeout(nativeFallbackTimerRef.current);
        nativeFallbackTimerRef.current = null;
      }
      if (adhanDurationTimerRef.current !== null) {
        window.clearTimeout(adhanDurationTimerRef.current);
        adhanDurationTimerRef.current = null;
      }
      const audio = adhanAudioRef.current;
      if (audio) {
        audio.pause();
        audio.currentTime = 0;
      }
      try {
        if ("vibrate" in navigator) navigator.vibrate(0);
      } catch {}
      setActivePrayerAlert(null);
    };

    window.__yaqeenSyncNativeAdhan = (active: boolean, prayerLabel: string) => {
      if (active) {
        if (nativeFallbackTimerRef.current !== null) {
          window.clearTimeout(nativeFallbackTimerRef.current);
          nativeFallbackTimerRef.current = null;
        }
        const audio = adhanAudioRef.current;
        if (audio && !audio.paused) {
          audio.pause();
          audio.currentTime = 0;
        }
        dismissPrePrayerNotice();
        setActivePrayerAlert(prayerLabel || (isArabic ? "الصلاة" : "Prayer"));
      } else {
        const audio = adhanAudioRef.current;
        if (!audio || audio.paused) {
          setActivePrayerAlert(null);
        }
      }
    };

    try {
      if (window.YaqeenNative?.isAdhanPlaying?.()) {
        const nativeLabel = window.YaqeenNative.getActiveAdhanLabel?.() || (isArabic ? "الصلاة" : "Prayer");
        setActivePrayerAlert(nativeLabel);
      }
    } catch {}

    return () => {
      delete window.__yaqeenStopAdhan;
      delete window.__yaqeenSyncNativeAdhan;
    };
  }, [dismissPrePrayerNotice, isArabic]);

  // Allow stopping Adhan immediately via Volume Up / Volume Down / Mute keys & MediaSession controls
  useEffect(() => {
    if (!activePrayerAlert) return;

    const onKeyDown = (event: KeyboardEvent) => {
      if (
        VOLUME_SILENCE_KEYS.has(event.key) ||
        VOLUME_SILENCE_KEYS.has(event.code) ||
        VOLUME_SILENCE_KEYCODES.has(event.keyCode)
      ) {
        event.preventDefault();
        stopAdhanAudio();
      }
    };

    window.addEventListener("keydown", onKeyDown, { capture: true });

    const mediaSession = typeof navigator !== "undefined" ? navigator.mediaSession : undefined;
    if (mediaSession) {
      try {
        mediaSession.setActionHandler("stop", stopAdhanAudio);
        mediaSession.setActionHandler("pause", stopAdhanAudio);
      } catch {}
    }

    return () => {
      window.removeEventListener("keydown", onKeyDown, { capture: true });
      if (mediaSession) {
        try {
          mediaSession.setActionHandler("stop", null);
          mediaSession.setActionHandler("pause", null);
        } catch {}
      }
    };
  }, [activePrayerAlert, stopAdhanAudio]);

  const playWebAdhanElement = useCallback(async (voice: string) => {
    try {
      if (window.YaqeenNative?.isAdhanPlaying?.()) {
        return;
      }
    } catch {}
    const audioState = readNativeAudioState();
    if (audioState && !audioState.canPlaySound) {
      return;
    }
    const audio = adhanAudioRef.current;
    try {
      window.YaqeenNative?.setWebAdhanActive?.(true);
    } catch {}
    try {
      if (audio) {
        audio.pause();
        audio.muted = false;
        audio.volume = audioState ? Math.max(0.05, Math.min(1, audioState.volumeRatio)) : 1;
        audio.src = `/audio/adhan_${voice}.mp3`;
        audio.currentTime = 0;
        await audio.play();
        if (adhanDurationTimerRef.current !== null) {
          window.clearTimeout(adhanDurationTimerRef.current);
        }
        adhanDurationTimerRef.current = window.setTimeout(() => {
          adhanDurationTimerRef.current = null;
          stopAdhanAudio();
        }, 30_000);
      }
    } catch {
      try {
        window.YaqeenNative?.setWebAdhanActive?.(false);
      } catch {}
      setMessage(tRef.current.browserAudioNotice);
    }
  }, [stopAdhanAudio]);

  const triggerPrayerAlert = useCallback(
    async (
      prayerLabel: string,
      mode: PrayerAlertMode,
      voice: string,
      notify: boolean,
      options?: { preferNativeAlarm?: boolean },
    ) => {
      dismissPrePrayerNotice();
      setActivePrayerAlert(prayerLabel);

      const hasNativeAlarmScheduler =
        Boolean(options?.preferNativeAlarm) &&
        typeof window !== "undefined" &&
        Boolean(window.YaqeenNative?.schedulePrayerAlarms);

      const audioState = readNativeAudioState();
      const canVibrate = audioState ? audioState.canVibrate : true;

      if (!hasNativeAlarmScheduler && canVibrate && (mode === "vibrate" || mode === "sound")) {
        try {
          if ("vibrate" in navigator) {
            navigator.vibrate([320, 160, 320, 160, 320]);
          }
        } catch {
          // Ignore vibration errors on unsupported devices.
        }
      }

      if (notify && !hasNativeAlarmScheduler) {
        await dispatchSystemNotification(
          `${tRef.current.prayerAlertNotice}: ${prayerLabel}`,
          `${tRef.current.title} — ${prayerLabel}`,
          mode !== "none",
        );
      }

      if (mode === "sound") {
        if (hasNativeAlarmScheduler) {
          // Native AlarmScheduler -> AdhanPlaybackService handles background & foreground audio;
          // only fall back to WebView <audio> if native service has not started within 2.5s.
          if (nativeFallbackTimerRef.current !== null) {
            window.clearTimeout(nativeFallbackTimerRef.current);
          }
          nativeFallbackTimerRef.current = window.setTimeout(() => {
            nativeFallbackTimerRef.current = null;
            try {
              if (!window.YaqeenNative?.isAdhanPlaying?.()) {
                void playWebAdhanElement(voice);
              }
            } catch {
              void playWebAdhanElement(voice);
            }
          }, 2_500);
        } else {
          await playWebAdhanElement(voice);
        }
      }
    },
    [dismissPrePrayerNotice, playWebAdhanElement],
  );

  const triggerPrePrayerReminder = useCallback(
    async (prayer: PrayerKey, prayerLabel: string, timeText: string, notify: boolean) => {
      if (prePrayerTimerRef.current !== null) {
        window.clearTimeout(prePrayerTimerRef.current);
      }
      setPrePrayerNotice({ prayer, label: prayerLabel, timeText });
      prePrayerTimerRef.current = window.setTimeout(() => {
        setPrePrayerNotice(null);
        prePrayerTimerRef.current = null;
      }, 14_000);

      const audioState = readNativeAudioState();
      const canVibrate = audioState ? audioState.canVibrate : true;

      // Gentle single soft vibration pulse (skipped in silent/DND mode)
      if (canVibrate) {
        try {
          if ("vibrate" in navigator) {
            navigator.vibrate([110]);
          }
        } catch {
          // Ignore on unsupported devices.
        }
      }

      // Soft gentle harmonic bell chime ("طنة خفيفة") — respects silent mode & volume level
      void playGentleChime();

      // OS top status-bar notification
      if (notify) {
        const title = isArabic
          ? `اقترب موعد صلاة ${prayerLabel}`
          : `${prayerLabel} prayer in 15 minutes`;
        const body = isArabic
          ? `بقي 15 دقيقة على أذان ${prayerLabel} (${timeText}) — استعد للصلاة`
          : `15 minutes remaining until ${prayerLabel} (${timeText})`;
        await dispatchSystemNotification(title, body, true, {
          tag: "yaqeen-pre-prayer",
          vibratePattern: [110],
        });
      }
    },
    [isArabic],
  );

  useEffect(() => {
    return () => {
      if (prePrayerTimerRef.current !== null) {
        window.clearTimeout(prePrayerTimerRef.current);
      }
      if (nativeFallbackTimerRef.current !== null) {
        window.clearTimeout(nativeFallbackTimerRef.current);
      }
    };
  }, []);

  useEffect(() => {
    window.scrollTo(0, 0);
    document.documentElement.scrollTop = 0;
    document.body.scrollTop = 0;
  }, [section]);

  useEffect(() => {
    const checkPrayerTime = () => {
      const date = new Date();
      const day = getPrayerDay(date, city);
      const nowMs = date.getTime();
      const dateStamp = date.toLocaleDateString("en-CA", { timeZone: city.timeZone });

      for (const prayer of ALERT_PRAYERS) {
        const mode = alerts.modes[prayer] ?? "none";
        if (mode === "none") continue;
        const prayerMs = day[prayer].getTime();

        // 1. 15-minute pre-prayer gentle chime & top notification
        if (alerts.prePrayerReminder !== false) {
          const remainingMs = prayerMs - nowMs;
          if (remainingMs <= 15 * 60_000 && remainingMs > 14 * 60_000) {
            const preMarker = `${dateStamp}:${city.id}:${prayer}`;
            if (localStorage.getItem("yaqeen:last-pre-prayer-alert") !== preMarker) {
              localStorage.setItem("yaqeen:last-pre-prayer-alert", preMarker);
              const timeText = formatPrayerTime24Or12(day[prayer], locale, city.timeZone);
              void triggerPrePrayerReminder(prayer, labels[prayer], timeText, alerts.notifications);
            }
          }
        }

        // 2. Exact prayer-time Adhan alert
        const elapsed = nowMs - prayerMs;
        if (elapsed < 0 || elapsed >= 60_000) continue;
        const marker = `${dateStamp}:${city.id}:${prayer}`;
        if (localStorage.getItem("yaqeen:last-prayer-alert") === marker) continue;
        localStorage.setItem("yaqeen:last-prayer-alert", marker);

        // If native Android AdhanPlaybackService is already ringing (e.g. user tapped notification),
        // never start a second Adhan — just ensure the top tab is synced.
        try {
          if (window.YaqeenNative?.isAdhanPlaying?.()) {
            const nativeLabel = window.YaqeenNative.getActiveAdhanLabel?.() || labels[prayer];
            setActivePrayerAlert(nativeLabel);
            continue;
          }
        } catch {}
        if (activePrayerAlertRef.current) continue;

        void triggerPrayerAlert(labels[prayer], mode, alerts.voice, alerts.notifications, {
          preferNativeAlarm: true,
        });
      }
    };
    const timer = window.setInterval(checkPrayerTime, 1_000);
    checkPrayerTime();
    return () => window.clearInterval(timer);
  }, [alerts, city, labels, locale, triggerPrayerAlert, triggerPrePrayerReminder]);

  // Sync the next 48 hours of exact Adhan, 15-min pre-prayer, Daily Wird, and Morning/Evening
  // Ayat al-Kursi notifications to native Android AlarmManager so they fire even when app is closed.
  useEffect(() => {
    if (typeof window === "undefined" || !window.YaqeenNative?.schedulePrayerAlarms) return;
    try {
      const nowMs = Date.now();
      const events: {
        id: number;
        triggerAtMs: number;
        kind: "adhan" | "pre" | "wird" | "kursi";
        prayerLabel: string;
        timeText: string;
        mode: PrayerAlertMode;
        voice: string;
        customTitle?: string;
        customBody?: string;
        openTarget?: string;
      }[] = [];

      const baseParts = getCityDateParts(new Date(nowMs), city.timeZone);
      for (let dayOffset = 0; dayOffset < 2; dayOffset++) {
        const d = new Date(Date.UTC(baseParts.year, baseParts.month - 1, baseParts.day + dayOffset, 12));
        const day = getPrayerDay(d, city);
        ALERT_PRAYERS.forEach((prayer, idx) => {
          const mode = alerts.modes[prayer] ?? "none";
          if (mode === "none") return;
          const prayerMs = day[prayer].getTime();
          const timeText = formatPrayerTime24Or12(day[prayer], locale, city.timeZone);
          if (prayerMs > nowMs + 10_000) {
            events.push({
              id: 2000 + dayOffset * 40 + idx * 2,
              triggerAtMs: prayerMs,
              kind: "adhan",
              prayerLabel: labels[prayer],
              timeText,
              mode,
              voice: alerts.voice,
              openTarget: "home",
            });
          }
          const preMs = prayerMs - 15 * 60_000;
          if (alerts.prePrayerReminder !== false && preMs > nowMs + 10_000) {
            events.push({
              id: 2000 + dayOffset * 40 + idx * 2 + 1,
              triggerAtMs: preMs,
              kind: "pre",
              prayerLabel: labels[prayer],
              timeText,
              mode,
              voice: alerts.voice,
              openTarget: "home",
            });
          }
        });

        // Daily Background Spiritual Reminders (even when app is closed):
        // 1. Morning Ayat al-Kursi (07:30 local) -> taps straight to Surah 2, Ayah 255
        const kursiMorning = new Date(d.getFullYear(), d.getMonth(), d.getDate(), 7, 30, 0).getTime();
        if (kursiMorning > nowMs + 10_000) {
          events.push({
            id: 2500 + dayOffset * 10 + 1,
            triggerAtMs: kursiMorning,
            kind: "kursi",
            prayerLabel: "آية الكرسي",
            timeText: "07:30",
            mode: "sound",
            voice: alerts.voice,
            customTitle: "☀️ حصّن صباحك بآية الكرسي",
            customBody: "اقرأ آية الكرسي الآن للحفظ والبركة في يومك — اضغط للقراءة فوراً",
            openTarget: "kursi",
          });
        }

        // 2. Daily Quran Wird (10:00 local) -> opens Quran reading
        const dailyWird = new Date(d.getFullYear(), d.getMonth(), d.getDate(), 10, 0, 0).getTime();
        if (dailyWird > nowMs + 10_000) {
          events.push({
            id: 2500 + dayOffset * 10 + 2,
            triggerAtMs: dailyWird,
            kind: "wird",
            prayerLabel: "الورد اليومي",
            timeText: "10:00",
            mode: "sound",
            voice: alerts.voice,
            customTitle: "📖 وردك اليومي من القرآن",
            customBody: "افتح يقين وقم بقراءة وردك اليومي — ولو صفحة واحدة تنوّر يومك",
            openTarget: "quran",
          });
        }

        // 3. Evening Ayat al-Kursi (19:30 local) -> taps straight to Surah 2, Ayah 255
        const kursiEvening = new Date(d.getFullYear(), d.getMonth(), d.getDate(), 19, 30, 0).getTime();
        if (kursiEvening > nowMs + 10_000) {
          events.push({
            id: 2500 + dayOffset * 10 + 3,
            triggerAtMs: kursiEvening,
            kind: "kursi",
            prayerLabel: "آية الكرسي",
            timeText: "19:30",
            mode: "sound",
            voice: alerts.voice,
            customTitle: "🌙 حصّن مساءك بآية الكرسي",
            customBody: "اقرأ آية الكرسي قبل المساء والنوم — اضغط للقراءة فوراً",
            openTarget: "kursi",
          });
        }
      }
      window.YaqeenNative.schedulePrayerAlarms(JSON.stringify(events));
    } catch {
      // Ignore bridge serialization errors.
    }
  }, [alerts, city, labels, locale]);

  async function activatePermissionsFromModal() {
    // 1. Fire synchronous gesture-bound actions FIRST (no await before them so iOS & Android allow them)
    void unlockAdhanAudio();
    try {
      window.YaqeenNative?.requestPermissions?.();
    } catch {}

    // iOS 13+ compass sensor permission (must be called directly inside tap gesture)
    try {
      const orientationCtor =
        typeof DeviceOrientationEvent !== "undefined"
          ? (DeviceOrientationEvent as typeof DeviceOrientationEvent & {
              requestPermission?: () => Promise<"granted" | "denied">;
            })
          : null;
      if (orientationCtor && typeof orientationCtor.requestPermission === "function") {
        void orientationCtor.requestPermission().catch(() => {});
      }
    } catch {
      // Ignore on non-iOS browsers.
    }

    // 2. Request GPS in the background — never block the modal waiting for satellite lock
    let locationOk = false;
    if ("geolocation" in navigator) {
      try {
        navigator.geolocation.getCurrentPosition(
          (pos) => {
            locationOk = true;
            changeCity(findNearestCityId(pos.coords.latitude, pos.coords.longitude));
          },
          () => {},
          { enableHighAccuracy: false, timeout: 6_000, maximumAge: 300_000 },
        );
      } catch {
        // Ignore geolocation errors.
      }
    }

    // 3. Request Notification permission only if supported & still "default" (bounded by 2s timeout)
    let notifOk = false;
    if (typeof window !== "undefined" && "Notification" in window) {
      if (Notification.permission === "granted") {
        notifOk = true;
        persistAlerts({ ...alerts, notifications: true });
      } else if (Notification.permission === "default") {
        try {
          const perm = await Promise.race([
            Notification.requestPermission(),
            new Promise<NotificationPermission>((resolve) =>
              window.setTimeout(() => resolve("default"), 2000),
            ),
          ]);
          notifOk = perm === "granted";
          if (notifOk) persistAlerts({ ...alerts, notifications: true });
        } catch {
          notifOk = false;
        }
      }
    }

    try {
      if ("vibrate" in navigator) navigator.vibrate(35);
    } catch {
      // Ignore vibration errors (e.g. iOS Safari).
    }

    setMessage(
      isArabic
        ? "تم تفعيل إعدادات الأذان والموقع بنجاح ✓"
        : "Adhan & location permissions configured ✓",
    );
    return { locationOk, notifOk, audioOk: true };
  }

  function dismissPermissionsModal() {
    setShowPermissionsModal(false);
    try {
      localStorage.setItem(PERMISSIONS_SEEN_KEY, "1");
    } catch {
      // Ignore storage errors.
    }
  }

  async function installPwa() {
    if (!installPrompt) return;
    try {
      await installPrompt.prompt();
      const choice = await installPrompt.userChoice;
      window.__deferredPrompt = undefined;
      setInstallPrompt(null);
      if (choice.outcome === "accepted") setIsInstalled(true);
    } catch {
      setMessage(t.installError);
    }
  }

  async function enableNotifications() {
    if (!("Notification" in window)) {
      setMessage(t.notificationPermissionDenied);
      return;
    }
    const permission = await Notification.requestPermission();
    const allowed = permission === "granted";
    persistAlerts({ ...alerts, notifications: allowed });
    if (!allowed) setMessage(t.notificationPermissionDenied);
  }

  async function previewAlertSound() {
    if (activePrayerAlert) {
      stopAdhanAudio();
      return;
    }
    dismissPrePrayerNotice();
    setActivePrayerAlert(isArabic ? "معاينة الأذان" : "Adhan Preview");
    await playWebAdhanElement(alerts.voice);
  }

  // Unique daily wisdom keyed by absolute day index (changes automatically every single day, 90 unique entries)
  const absoluteDayIndex = Math.floor(
    Date.UTC(selectedDate.getFullYear(), selectedDate.getMonth(), selectedDate.getDate()) / 86_400_000,
  );
  const wisdom = OFFLINE_WISDOM[((absoluteDayIndex % OFFLINE_WISDOM.length) + OFFLINE_WISDOM.length) % OFFLINE_WISDOM.length];

  async function sharePrayerTimes() {
    const cityLabel = isArabic ? `${city.nameAr}، ${city.countryAr}` : `${city.nameEn}, ${city.countryEn}`;
    const gregorianDate = `${gregDayNum} ${gregMonthName} ${gregYearNum}`;
    const caption = `${t.title} — ${cityLabel} (${selectedHijriDate})`;

    try {
      const dataUrl = await renderPrayerTimesCardDataUrl({
        cityLabel,
        weekday: selectedWeekday,
        hijriDate: selectedHijriDate,
        gregorianDate,
        isArabic,
        style: dark ? "emerald" : "ivory",
        prayers: ALL_PRAYERS.map((p) => ({
          label: labels[p],
          time: formatPrayerTime24Or12(selectedPrayers[p], locale, city.timeZone),
          active: selectedIsToday && nextPrayer?.key === p,
        })),
      });

      if (window.YaqeenNative?.shareImageToWhatsApp) {
        window.YaqeenNative.shareImageToWhatsApp(dataUrl, t.title, caption);
        return;
      }

      const res = await fetch(dataUrl);
      const blob = await res.blob();
      const file = new File([blob], "yaqeen-prayer-times.png", { type: "image/png" });

      if (navigator.share && navigator.canShare?.({ files: [file] })) {
        await navigator.share({ title: t.title, text: caption, files: [file] });
        return;
      }

      // Clean fallback: download the generated PNG image directly
      const link = document.createElement("a");
      link.href = dataUrl;
      link.download = "yaqeen-prayer-times.png";
      document.body.appendChild(link);
      link.click();
      document.body.removeChild(link);
      setMessage(isArabic ? "تم حفظ صورة مواقيت الصلاة على جهازك ✓" : "Prayer times image saved ✓");
      return;
    } catch {
      // Fallback to text share only if canvas rendering fails
    }

    const summary = ALL_PRAYERS.map(
      (p) => `${labels[p]}: ${formatPrayerTime24Or12(selectedPrayers[p], locale, city.timeZone)}`,
    ).join(" • ");
    const text = `${caption}\n${summary}`;
    if (window.YaqeenNative?.shareText) {
      window.YaqeenNative.shareText(t.title, text);
      return;
    }
    try {
      await navigator.clipboard.writeText(text);
      setMessage(t.copied);
    } catch {
      setMessage(t.error);
    }
  }

  function moveSelectedDate(days: number) {
    setSelectedDate((date) => new Date(date.getFullYear(), date.getMonth(), date.getDate() + days, 12));
  }

  function openDatePicker() {
    const d = selectedDate;
    setDateInput(
      `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`,
    );
    setShowDatePicker(true);
  }

  const handleCloseAdhkar = useCallback(() => setAdhkarOpen(false), []);
  const handleCreateShareCard = useCallback(
    (card: { eyebrow: string; text: string; subtitle: string }) => setShareCard(card),
    [],
  );
  const trackSocialClick = useCallback(
    (platform: "instagram" | "whatsapp" | "telegram", source: "settings" | "footer") => {
      try {
        const userId = userProfile?.id || "anonymous";
        const userName = userProfile
          ? `${userProfile.firstName} ${userProfile.lastName}`.trim()
          : "";
        void fetch("/api/social-clicks", {
          method: "POST",
          keepalive: true,
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            action: "track",
            userId,
            userName,
            platform,
            source,
          }),
        }).catch(() => {});
      } catch {}
    },
    [userProfile],
  );

  const handleCloseShareCard = useCallback(() => setShareCard(null), []);

  const todayCityParts = getCityDateParts(now, city.timeZone);
  const todayCityKey = `${city.id}:${todayCityParts.year}-${todayCityParts.month}-${todayCityParts.day}`;
  // eslint-disable-next-line react-hooks/exhaustive-deps
  const prayerToday = useMemo(() => getPrayerDay(now, city), [todayCityKey, city]);
  const nextPrayer = getNextPrayer(now, prayerToday, city);
  const selectedPrayers = getPrayerDay(selectedDate, city);
  const selectedIsToday = selectedDate.toDateString() === now.toDateString();

  const remainingSeconds = Math.max(0, Math.floor((nextPrayer.time.getTime() - now.getTime()) / 1000));
  const countdown = `${String(Math.floor(remainingSeconds / 3600)).padStart(2, "0")}:${String(Math.floor((remainingSeconds % 3600) / 60)).padStart(2, "0")}:${String(remainingSeconds % 60).padStart(2, "0")}`;

  const nextIdx = ALL_PRAYERS.indexOf(nextPrayer.key);
  let prevPrayerMs: number;
  if (nextIdx > 0) {
    prevPrayerMs = prayerToday[ALL_PRAYERS[nextIdx - 1]].getTime();
    if (prevPrayerMs > now.getTime()) {
      const yesterday = new Date(now.getFullYear(), now.getMonth(), now.getDate() - 1, 12);
      prevPrayerMs = getPrayerDay(yesterday, city).isha.getTime();
    }
  } else {
    const yesterday = new Date(now.getFullYear(), now.getMonth(), now.getDate() - 1, 12);
    prevPrayerMs = getPrayerDay(yesterday, city).isha.getTime();
  }
  const prayerProgressPct = Math.min(
    100,
    Math.max(4, Math.round(((now.getTime() - prevPrayerMs) / Math.max(1, nextPrayer.time.getTime() - prevPrayerMs)) * 100)),
  );

  const {
    selectedWeekday,
    hijriDayNum,
    hijriMonthName,
    hijriYearNum,
    gregDayNum,
    gregMonthName,
    gregYearNum,
    selectedHijriDate,
  } = useMemo(() => {
    const weekday = getCachedFormatter(isArabic ? "ar-SY" : "en-US", {
      weekday: "long",
      timeZone: city.timeZone,
    }).format(selectedDate);

    const hParts = getCachedFormatter(
      isArabic ? "ar-SY-u-ca-islamic" : "en-US-u-ca-islamic",
      { day: "numeric", month: "long", year: "numeric", numberingSystem: "latn", timeZone: city.timeZone },
    ).formatToParts(selectedDate);
    const hDay = hParts.find((p) => p.type === "day")?.value ?? "";
    const hMonth = hParts.find((p) => p.type === "month")?.value ?? "";
    const hYear = hParts.find((p) => p.type === "year")?.value ?? "";

    const gParts = getCachedFormatter(
      isArabic ? "ar-SY" : "en-US",
      { day: "numeric", month: "long", year: "numeric", numberingSystem: "latn", timeZone: city.timeZone },
    ).formatToParts(selectedDate);
    const gDay = gParts.find((p) => p.type === "day")?.value ?? "";
    const gMonth = gParts.find((p) => p.type === "month")?.value ?? "";
    const gYear = gParts.find((p) => p.type === "year")?.value ?? "";

    return {
      selectedWeekday: weekday,
      hijriDayNum: hDay,
      hijriMonthName: hMonth,
      hijriYearNum: hYear,
      gregDayNum: gDay,
      gregMonthName: gMonth,
      gregYearNum: gYear,
      selectedHijriDate: `${hDay} ${hMonth} ${hYear}`,
    };
  }, [selectedDate, isArabic, city.timeZone]);

  const currentHour = now.getHours();
  const adhkarPromptText =
    currentHour < 15
      ? isArabic
        ? "اقرأ أذكار الصباح للحفظ والبركة في يومك."
        : "Read Morning Adhkar for protection and blessing."
      : isArabic
        ? "اقرأ أذكار المساء للسكينة والطمأنينة."
        : "Read Evening Adhkar for peace and serenity.";

  if (!hasHydrated) {
    return (
      <main className="shell auth-shell splash-shell" aria-busy="true">
        <div className="boot-minimal-ring" aria-label="يقين" />
      </main>
    );
  }

  // Exclusively require installed PWA mode when opened in a regular browser
  if (!isInstalled) {
    return (
      <InstallGate
        dark={dark}
        isArabic={isArabic}
        installPrompt={installPrompt}
        onInstall={installPwa}
        onContinueInBrowser={() => setIsInstalled(true)}
        onToggleTheme={toggleTheme}
        onToggleLocale={() => setLocale(isArabic ? "en" : "ar")}
      />
    );
  }

  const navItems: { id: Section; label: string }[] = [
    { id: "home", label: isArabic ? "الرئيسية" : "Home" },
    { id: "quran", label: isArabic ? "القرآن" : "Quran" },
    { id: "qibla", label: isArabic ? "القبلة" : "Qibla" },
    { id: "settings", label: isArabic ? "الإعدادات" : "Settings" },
  ];

  const bookmarkedSurah = bookmark ? QURAN_SURAHS[bookmark.surah - 1] : null;

  return (
    <main className={dark ? "shell dark public-shell" : "shell light public-shell"} dir={isArabic ? "rtl" : "ltr"}>
      <AmbientBackdrop />

      {/* Sleek Floating Compact Top Adhan Tab (visible across all pages & scroll positions) */}
      {activePrayerAlert && (
        <aside
          className="adhan-top-tab"
          role="alert"
          aria-live="assertive"
          data-testid="adhan-top-tab"
        >
          <div className="adhan-top-tab-inner">
            <span className="adhan-top-wave-badge" aria-hidden="true">
              <span className="adhan-wave-bar bar-1" />
              <span className="adhan-wave-bar bar-2" />
              <span className="adhan-wave-bar bar-3" />
              <span className="adhan-wave-bar bar-4" />
            </span>
            <div className="adhan-top-copy">
              <div className="adhan-top-title-row">
                <span className="adhan-top-dot" aria-hidden="true" />
                <strong>
                  {activePrayerAlert === "معاينة الأذان" || activePrayerAlert === "Adhan Preview"
                    ? activePrayerAlert
                    : isArabic
                      ? `يؤذن الآن • صلاة ${activePrayerAlert}`
                      : `Adhan • ${activePrayerAlert} Prayer`}
                </strong>
              </div>
              <small>
                {isArabic
                  ? `${city.nameAr} • اضغط إيقاف أو زر الصوت للإنهاء`
                  : `${city.nameEn} • Tap Stop or press Volume key`}
              </small>
            </div>
            <button
              type="button"
              className="adhan-top-stop-btn"
              onClick={stopAdhanAudio}
              aria-label={isArabic ? "إيقاف الأذان" : "Stop Adhan"}
            >
              <svg viewBox="0 0 24 24" width="12" height="12" fill="currentColor" aria-hidden="true">
                <rect x="5" y="5" width="14" height="14" rx="3" />
              </svg>
              <span>{isArabic ? "إيقاف" : "Stop"}</span>
            </button>
          </div>
        </aside>
      )}

      {/* Floating Luxury Top Pre-Prayer Reminder Notification (15 min before Adhan) */}
      {prePrayerNotice && !activePrayerAlert && (
        <aside className="pre-prayer-toast" role="status" aria-live="polite">
          <div className="pre-prayer-toast-body">
            <span className="pre-prayer-toast-orb" aria-hidden="true">
              <PrayerTimeIcon prayer={prePrayerNotice.prayer} size={22} />
            </span>
            <div className="pre-prayer-toast-copy">
              <span className="pre-prayer-toast-badge">
                <span className="live-pulse-dot" aria-hidden="true" />
                {isArabic ? "تنبيه قبل الأذان • ربع ساعة" : "Pre-Adhan Reminder • 15 min"}
              </span>
              <strong>
                {isArabic
                  ? `اقترب موعد صلاة ${prePrayerNotice.label}`
                  : `${prePrayerNotice.label} prayer is approaching`}
              </strong>
              <small>
                {isArabic
                  ? `بقي 15 دقيقة على الأذان (${prePrayerNotice.timeText}) — استعد للصلاة`
                  : `15 minutes left (${prePrayerNotice.timeText}) — prepare for prayer`}
              </small>
            </div>
            <button
              type="button"
              className="pre-prayer-toast-close"
              aria-label={t.close}
              onClick={dismissPrePrayerNotice}
            >
              {isArabic ? "حسناً" : "OK"}
            </button>
          </div>
          <div className="pre-prayer-toast-bar" aria-hidden="true" />
        </aside>
      )}

      <header className="public-header">
        <button
          type="button"
          className="brand brand-button"
          onClick={() => setSection("home")}
        >
          <Image src="/yaqeen-emblem-512.png" width={42} height={42} alt={t.title} className="logo app-icon-rounded" priority />
          <div>
            <strong>{t.title}</strong>
            <span>{isArabic ? "القرآن والقبلة والصلاة" : "Quran · Qibla · Prayer"}</span>
          </div>
        </button>

        <div className="public-actions">
          {appUpdate && (
            appUpdate.requiresCleanReinstall ? (
              <Link
                href="/download"
                className="update-chip-pill"
                style={{ textDecoration: "none" }}
              >
                <span className="update-chip-dot" aria-hidden="true" />
                {isArabic ? `تحديث v${appUpdate.versionName}` : `Update v${appUpdate.versionName}`}
              </Link>
            ) : (
              <button
                type="button"
                className="update-chip-pill"
                disabled={updatingApp}
                onClick={() => {
                  if (updatingApp) return;
                  setUpdatingApp(true);
                  window.setTimeout(() => setUpdatingApp(false), 12_000);
                  if (window.YaqeenNative?.downloadAndInstallApk) {
                    setMessage(
                      isArabic
                        ? "جارٍ تنزيل التحديث الجديد وفتح التثبيت تلقائياً…"
                        : "Downloading update and launching installer…",
                    );
                    window.YaqeenNative.downloadAndInstallApk(appUpdate.apkUrl);
                  } else {
                    window.location.href = appUpdate.apkUrl;
                  }
                }}
              >
                <span className="update-chip-dot" aria-hidden="true" />
                {updatingApp
                  ? isArabic ? "جارٍ التنزيل…" : "Downloading…"
                  : isArabic ? `تحديث v${appUpdate.versionName}` : `Update v${appUpdate.versionName}`}
              </button>
            )
          )}
          <ThemeToggleButton dark={dark} label={themeToggleLabel} compact onToggle={toggleTheme} />
          <button type="button" className="language-button" onClick={() => setLocale(isArabic ? "en" : "ar")}>
            {isArabic ? t.englishShort : t.arabicShort}
          </button>
          {!isInstalled && (
            installPrompt ? (
              <button type="button" className="primary-button public-install-button" onClick={() => void installPwa()}>
                {t.installPwa}
              </button>
            ) : (
              <Link className="secondary-button public-download-link" href="/download">
                {t.downloadApp}
              </Link>
            )
          )}
        </div>
      </header>

      <section className="public-content">
        <nav className="public-tabs desktop-only-tabs" aria-label={t.mainNavigation}>
          {navItems.map((item) => (
            <button
              type="button"
              key={item.id}
              className={section === item.id ? "active" : ""}
              onClick={() => {
                if (item.id === "quran") setOpenSurahDirect(null);
                setSection(item.id);
              }}
            >
              <NavIcon id={item.id} />
              <span>{item.label}</span>
            </button>
          ))}
        </nav>

        <RadialTasbihNav
          section={section}
          isArabic={isArabic}
          navItems={navItems}
          onSelectSection={(id) => {
            if (id === "quran") setOpenSurahDirect(null);
            setSection(id);
          }}
          onOpenAdhkar={() => {
            setAdhkarMode("adhkar");
            setAdhkarOpen(true);
          }}
          onOpenTasbih={() => {
            setAdhkarMode("tasbih");
            setAdhkarOpen(true);
          }}
          onOpenNames={() => {
            setAdhkarMode("names");
            setAdhkarOpen(true);
          }}
          onOpenKursi={() => setKursiOpen(true)}
          renderIcon={(id) => <NavIcon id={id} />}
        />

        {isOffline && (
          <div className="offline-banner" role="status">
            <span>📶</span>
            <span>
              {isArabic
                ? "لا يوجد اتصال بالإنترنت — السور والأذكار المحفوظة تعمل دون انقطاع"
                : "You are offline — saved Surahs & Adhkar continue to work"}
            </span>
          </div>
        )}

        {message && (
          <div className="notice" role="status">
            <span>{message}</span>
            <button type="button" aria-label={t.close} onClick={() => setMessage("")}>×</button>
          </div>
        )}

        {section === "home" && (
          <div className="section-enter home-stack">
            <WeatherForecastCard
              cityId={city.id}
              cityName={isArabic ? city.nameAr : city.nameEn}
              lat={city.latitude}
              lon={city.longitude}
              isArabic={isArabic}
            />
            {userProfile && activeChallenge && !challengeClaimed && (
              <IstighfarChallengeCard
                challenge={activeChallenge}
                isArabic={isArabic}
                userId={userProfile.id}
                userName={userProfile.firstName}
                onCompleted={(newTotal, awarded) => {
                  setUserPoints(newTotal);
                  setChallengeClaimed(true);
                  setMessage(
                    isArabic
                      ? `🎉 مبارك ${userProfile.firstName}! أتممت التحدي وحصلت على +${awarded} نقطة (مجموعك: ${newTotal} نقطة) ودخل اسمك في السحب!`
                      : `🎉 Congrats! Earned +${awarded} pts (total: ${newTotal} pts) and entered the draw!`,
                  );
                }}
              />
            )}
            {/* Flagship Animated Roznama & Prayer Hero Card (with integrated City + Calendar + Share bar) */}
            <section className="roznama-card" aria-label={`${selectedWeekday} ${selectedHijriDate}`}>
              <IslamicHeroAtmosphere />

              {/* Integrated Top Utility Row (City + Today + Calendar + Share) */}
              <div className="roznama-utility-bar">
                <label className="city-pill">
                  <span aria-hidden="true">◉</span>
                  <select
                    id="home-city-select"
                    name="homeCity"
                    aria-label={t.cityLabel}
                    value={city.id}
                    onChange={(event) => changeCity(event.target.value)}
                  >
                    {PRAYER_CITIES.map((option) => (
                      <option key={option.id} value={option.id}>
                        {isArabic ? `${option.nameAr}، ${option.countryAr}` : `${option.nameEn}, ${option.countryEn}`}
                      </option>
                    ))}
                  </select>
                </label>

                <div className="hero-top-actions">
                  {!selectedIsToday && (
                    <button type="button" className="today-button" onClick={() => setSelectedDate(new Date())}>
                      {t.today}
                    </button>
                  )}
                  <button
                    type="button"
                    className="hero-icon-btn"
                    aria-label={t.chooseDate}
                    title={t.chooseDate}
                    onClick={openDatePicker}
                  >
                    <svg viewBox="0 0 24 24" width="17" height="17" fill="none" stroke="currentColor" strokeWidth="1.9">
                      <rect x="3" y="4" width="18" height="18" rx="3" />
                      <path d="M16 2v4M8 2v4M3 10h18" />
                    </svg>
                  </button>
                  <button
                    type="button"
                    className="hero-icon-btn"
                    aria-label={isArabic ? "مشاركة المواقيت" : "Share prayer times"}
                    title={isArabic ? "مشاركة المواقيت" : "Share prayer times"}
                    onClick={() => void sharePrayerTimes()}
                  >
                    <svg viewBox="0 0 24 24" width="17" height="17" fill="none" stroke="currentColor" strokeWidth="1.9">
                      <circle cx="18" cy="5" r="3" />
                      <circle cx="6" cy="12" r="3" />
                      <circle cx="18" cy="19" r="3" />
                      <path d="M8.6 13.5 15.4 17.5M15.4 6.5 8.6 10.5" />
                    </svg>
                  </button>
                </div>
              </div>

              {/* Row 1: Hijri Year | Big Calligraphic Weekday | Gregorian Year */}
              <div className="roznama-header-row">
                <div className="roznama-year-cell" aria-label={isArabic ? "السنة الهجرية" : "Hijri year"}>
                  <span>{hijriYearNum}</span>
                </div>
                <button type="button" className="roznama-weekday-cell" onClick={openDatePicker}>
                  <h1>{selectedWeekday}</h1>
                </button>
                <div className="roznama-year-cell" aria-label={isArabic ? "السنة الميلادية" : "Gregorian year"}>
                  <span>{gregYearNum}</span>
                </div>
              </div>

              {/* Row 2: Hijri Month | Gregorian Month */}
              <div className="roznama-months-row">
                <div className="roznama-month-cell">{hijriMonthName}</div>
                <div className="roznama-month-cell">{gregMonthName}</div>
              </div>

              {/* Row 3: Big Hijri Day with Next Arrow | Big Gregorian Day with Prev Arrow */}
              <div className="roznama-days-row">
                <div className="roznama-day-cell">
                  <button
                    type="button"
                    className="roznama-arrow-btn"
                    aria-label={t.nextDay}
                    onClick={() => moveSelectedDate(1)}
                  >
                    {isArabic ? "›" : "‹"}
                  </button>
                  <button type="button" className="roznama-day-number" onClick={openDatePicker}>
                    {hijriDayNum}
                  </button>
                  <span className="roznama-arrow-spacer" aria-hidden="true" />
                </div>

                <div className="roznama-day-cell">
                  <span className="roznama-arrow-spacer" aria-hidden="true" />
                  <button type="button" className="roznama-day-number" onClick={openDatePicker}>
                    {gregDayNum}
                  </button>
                  <button
                    type="button"
                    className="roznama-arrow-btn"
                    aria-label={t.previousDay}
                    onClick={() => moveSelectedDate(-1)}
                  >
                    {isArabic ? "‹" : "›"}
                  </button>
                </div>
              </div>

              {/* Row 4: Animated Next-Prayer Spotlight + Live Solar Progress Bar */}
              <div className="roznama-spotlight">
                <div className="spotlight-main">
                  <CelestialPrayerArt prayer={nextPrayer.key} />
                  <div className="spotlight-copy">
                    <span className="spotlight-eyebrow">
                      <span className="live-pulse-dot" aria-hidden="true" />
                      {isArabic ? "الصلاة القادمة" : "Next Prayer"}
                    </span>
                    <div className="spotlight-title-row">
                      <strong>{labels[nextPrayer.key]}</strong>
                      <span className="spotlight-at-time">
                        {formatPrayerTime24Or12(nextPrayer.time, locale, city.timeZone)}
                      </span>
                    </div>
                  </div>
                  <div className="spotlight-timer-box">
                    <small>{isArabic ? "المتبقي للأذان" : "Time left"}</small>
                    <b>{countdown}</b>
                  </div>
                </div>
                <div className="spotlight-progress-track" aria-hidden="true">
                  <div className="spotlight-progress-fill" style={{ width: `${prayerProgressPct}%` }} />
                </div>
              </div>

              {/* Row 5: Large Flagship 3x2 Prayer Times Grid with Custom Icons */}
              <div className="roznama-prayers-grid">
                {ALL_PRAYERS.map((prayer) => {
                  const isNext = selectedIsToday && nextPrayer.key === prayer;
                  return (
                    <div
                      className={`prayer-tile ${isNext ? "active" : ""}`}
                      key={prayer}
                    >
                      {isNext && (
                        <span className="prayer-next-tag">{isArabic ? "القادمة" : "Next"}</span>
                      )}
                      <span className="prayer-tile-icon">
                        <PrayerTimeIcon prayer={prayer} size={22} />
                      </span>
                      <span className="prayer-tile-name">{labels[prayer]}</span>
                      <b className="prayer-tile-time">
                        {formatPrayerTime24Or12(selectedPrayers[prayer], locale, city.timeZone)}
                      </b>
                    </div>
                  );
                })}
              </div>
            </section>

            {/* Compact Adhkar & Tasbih Strip */}
            <div className="hero-adhkar-strip">
              <button
                type="button"
                className="hero-adhkar-btn"
                onClick={() => {
                  setAdhkarMode("adhkar");
                  setAdhkarOpen(true);
                }}
              >
                <span className="hero-adhkar-shield" aria-hidden="true">
                  <svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" strokeWidth="1.9">
                    <path d="M12 3 4 6.5v5.5c0 5 3.4 8.5 8 10 4.6-1.5 8-5 8-10V6.5L12 3Z" />
                  </svg>
                </span>
                <span className="hero-adhkar-text">{adhkarPromptText}</span>
                <span className="hero-adhkar-arrow" aria-hidden="true">{isArabic ? "←" : "→"}</span>
              </button>
              <button
                type="button"
                className="hero-tasbih-chip"
                onClick={() => {
                  setAdhkarMode("tasbih");
                  setAdhkarOpen(true);
                }}
              >
                <SpiritualIcon kind="tasbih" size={18} />
                <span>{isArabic ? "المسبحة" : "Tasbih"}</span>
              </button>
              <button
                type="button"
                className="hero-tasbih-chip"
                onClick={() => {
                  setAdhkarMode("names");
                  setAdhkarOpen(true);
                }}
              >
                <SpiritualIcon kind="names" size={18} />
                <span>{isArabic ? "الأسماء الحسنى" : "99 Names"}</span>
              </button>
            </div>

            {/* Announcements Section (إعلانات يقين) */}
            <section className="ads-section">
              <div className="ads-header">
                <h2>{isArabic ? "إعلانات يقين" : "Announcements"}</h2>
                <button type="button" className="ads-view-all" onClick={() => setShowAllAds(true)}>
                  {isArabic ? "عرض الكل" : "View all"}
                </button>
              </div>

              <div className="ads-carousel">
                {announcements.slice(0, 4).map((ad) => (
                  <button
                    type="button"
                    key={ad.id}
                    className="ad-banner-card"
                    onClick={() => setActiveAd(ad)}
                  >
                    {ad.imageUrl && (
                      <div className="ad-banner-media">
                        {/* eslint-disable-next-line @next/next/no-img-element */}
                        <img src={ad.imageUrl} alt={ad.title} />
                      </div>
                    )}
                    <div className="ad-banner-body">
                      {ad.badge && <span className="ad-badge">{ad.badge}</span>}
                      <strong>{ad.title}</strong>
                      {ad.body && <p>{ad.body}</p>}
                    </div>
                  </button>
                ))}
              </div>
            </section>

            {/* Quick Feature Shortcuts (2x2 Grid) */}
            <div className="home-shortcuts two-col">
              <button type="button" onClick={() => { setOpenSurahDirect(null); setSection("quran"); }}>
                <span className="shortcut-orb" aria-hidden="true">
                  <SpiritualIcon kind="quran" size={24} />
                </span>
                <strong>{t.quran}</strong>
                <small>{isArabic ? "فهرس السور والأجزاء والمصحف المزخرف" : "Surahs, Ajza & ornate Mushaf"}</small>
              </button>
              <button
                type="button"
                onClick={() => {
                  setOpenSurahDirect(bookmark?.surah ?? 1);
                  setSection("quran");
                }}
              >
                <span className="shortcut-orb" aria-hidden="true">
                  <SpiritualIcon kind="bookmark" size={24} />
                </span>
                <strong>{t.resumeReading}</strong>
                <small>
                  {bookmarkedSurah
                    ? `${isArabic ? bookmarkedSurah.arabicName : bookmarkedSurah.englishName} · ${bookmark?.ayah}`
                    : t.lastQuranBookmark}
                </small>
              </button>
              <button type="button" onClick={() => setSection("qibla")}>
                <span className="shortcut-orb" aria-hidden="true">
                  <SpiritualIcon kind="qibla" size={24} />
                </span>
                <strong>{isArabic ? "اتجاه القبلة" : "Qibla Compass"}</strong>
                <small>{isArabic ? "بوصلة دقيقة عبر الموقع الجغرافي" : "Live GPS Qibla direction"}</small>
              </button>
              <button type="button" onClick={() => setKursiOpen(true)}>
                <span className="shortcut-orb" aria-hidden="true">
                  <SpiritualIcon kind="names" size={24} />
                </span>
                <strong>{isArabic ? "آية الكرسي" : "Ayat al-Kursi"}</strong>
                <small>{isArabic ? "قراءة، استماع، وفضل الآية العظيمة" : "Read, listen & virtue"}</small>
              </button>
            </div>

            {/* Daily Wisdom Card */}
            <section className="wisdom-card ornament-surface">
              <CardRosetteOrnament position="corner-end" size={146} />
              <div>
                <p className="eyebrow">{t.dailyWisdom}</p>
                <blockquote>{isArabic ? wisdom.ar : wisdom.en}</blockquote>
              </div>
              <div className="wisdom-actions">
                <button
                  type="button"
                  className="primary-button"
                  onClick={() =>
                    setShareCard({
                      eyebrow: t.dailyWisdom,
                      text: isArabic ? wisdom.ar : wisdom.en,
                      subtitle: isArabic ? "من تطبيق يقين" : "From Yaqeen App",
                    })
                  }
                >
                  {isArabic ? "بطاقة الصور" : "Image Card"}
                </button>
              </div>
            </section>
          </div>
        )}

        {section === "quran" && (
          <QuranSection
            isArabic={isArabic}
            bookmark={bookmark}
            initialOpenSurah={openSurahDirect}
            initialOpenAyah={openAyahDirect}
            onSaveBookmark={saveBookmark}
            onNotify={setMessage}
            onOpenKursi={() => setKursiOpen(true)}
            onCreateShareCard={handleCreateShareCard}
          />
        )}

        {section === "qibla" && (
          <QiblaView city={city} isArabic={isArabic} />
        )}

        {section === "settings" && (
          <section className="settings-stack section-enter">
            {/* Profile Welcome Card */}
            <div className="settings-card">
              <div className="theme-settings-box inline">
                <div className="theme-settings-copy">
                  <h2 style={{ display: "flex", flexWrap: "wrap", alignItems: "center", gap: 8 }}>
                    <span>
                      {isArabic
                        ? `أهلاً وسهلاً${userProfile?.firstName ? `، ${userProfile.firstName}` : ""}`
                        : `Welcome${userProfile?.firstName ? `, ${userProfile.firstName}` : ""}`}
                    </span>
                    <span
                      style={{
                        display: "inline-flex",
                        alignItems: "center",
                        gap: 4,
                        padding: "3px 10px",
                        borderRadius: 99,
                        background: "var(--gold-bg)",
                        border: "1px solid var(--gold-soft)",
                        color: "var(--gold)",
                        fontSize: 13,
                        fontWeight: 800,
                      }}
                    >
                      ⭐ {userPoints} {isArabic ? "نقطة" : "pts"}
                    </span>
                  </h2>
                  <p className="muted">
                    {userProfile && (!userProfile.phone || !userProfile.gender || !userProfile.ageGroup)
                      ? isArabic
                        ? "🎁 أكمل بياناتك للمشاركة في سحوبات الهدايا الدورية"
                        : "🎁 Complete your details to join periodic gift draws"
                      : isArabic
                        ? "اسمك المسجّل في تطبيق يقين ✓"
                        : "Your registered name in Yaqeen ✓"}
                  </p>
                </div>
                {userProfile && (!userProfile.phone || !userProfile.gender || !userProfile.ageGroup) && (
                  <button
                    type="button"
                    className="primary-button"
                    onClick={() => setShowProfileModal(true)}
                  >
                    {isArabic ? "🎁 أكمل بيانات السحب" : "🎁 Join Gift Draw"}
                  </button>
                )}
              </div>
            </div>

            {/* Appearance Card */}
            <div className="settings-card">
              <div className="theme-settings-box inline">
                <div className="theme-settings-copy">
                  <h2>{t.themeMode}</h2>
                  <p className="muted">{t.themeIndependentNote}</p>
                </div>
                <ThemeSegmentedControl
                  themeMode={themeMode}
                  lightLabel={t.themeLight}
                  darkLabel={t.themeDark}
                  onChange={setThemeMode}
                />
              </div>
            </div>

            {/* City Card */}
            <div className="settings-card">
              <div className="theme-settings-box inline">
                <div className="theme-settings-copy">
                  <h2>{t.cityLabel}</h2>
                  <p className="muted">{t.citySubtitle}</p>
                </div>
                <select
                  id="settings-city-select"
                  name="settingsCity"
                  className="settings-city-select"
                  aria-label={t.cityLabel}
                  value={city.id}
                  onChange={(event) => changeCity(event.target.value)}
                >
                  {PRAYER_CITIES.map((option) => (
                    <option key={option.id} value={option.id}>
                      {isArabic ? `${option.nameAr} — ${option.countryAr}` : `${option.nameEn} — ${option.countryEn}`}
                    </option>
                  ))}
                </select>
              </div>
            </div>

            {/* Prayer Alerts Card (Sound | Vibrate | None matching reference UI) */}
            <div className="settings-card">
              <div className="settings-card-head">
                <h2>{isArabic ? "تنبيهات الصلاة" : "Prayer alerts"}</h2>
                <button type="button" className="secondary-button" onClick={() => void enableNotifications()}>
                  {alerts.notifications ? t.active : t.enableNotifications}
                </button>
              </div>

              <div className="prayer-alert-list">
                {ALERT_PRAYERS.map((prayer) => {
                  const currentMode = alerts.modes[prayer] ?? "none";
                  return (
                    <div className="prayer-alert-row" key={prayer}>
                      <div className="prayer-alert-name">
                        <span className="prayer-alert-icon">
                          <PrayerIcon prayer={prayer} />
                        </span>
                        <strong>{labels[prayer]}</strong>
                      </div>

                      <div className="alert-tri-toggle" role="radiogroup" aria-label={labels[prayer]}>
                        {(["sound", "vibrate", "none"] as PrayerAlertMode[]).map((modeOption) => (
                          <button
                            type="button"
                            key={modeOption}
                            role="radio"
                            aria-checked={currentMode === modeOption}
                            className={currentMode === modeOption ? "active" : ""}
                            onClick={() =>
                              persistAlerts({
                                ...alerts,
                                modes: { ...alerts.modes, [prayer]: modeOption },
                              })
                            }
                          >
                            {modeOption === "sound"
                              ? isArabic ? "صوت" : "Sound"
                              : modeOption === "vibrate"
                                ? isArabic ? "اهتزاز" : "Vibrate"
                                : isArabic ? "بدون" : "Off"}
                          </button>
                        ))}
                      </div>
                    </div>
                  );
                })}
              </div>

              <div className="pre-prayer-setting-row">
                <div>
                  <strong>{isArabic ? "تنبيه قبل الصلاة بربع ساعة (15 دقيقة)" : "15-Minute Pre-Prayer Reminder"}</strong>
                  <small>
                    {isArabic
                      ? "صوت طنّة خفيفة هادئة وإشعار احترافي بأعلى الجهاز عند اقتراب الصلاة"
                      : "Gentle bell chime and floating top alert 15 minutes before Adhan"}
                  </small>
                </div>
                <button
                  type="button"
                  role="switch"
                  aria-checked={alerts.prePrayerReminder !== false}
                  className={`pre-prayer-switch ${alerts.prePrayerReminder !== false ? "on" : ""}`}
                  onClick={() =>
                    persistAlerts({
                      ...alerts,
                      prePrayerReminder: alerts.prePrayerReminder === false,
                    })
                  }
                >
                  {alerts.prePrayerReminder !== false
                    ? isArabic ? "مفعّل ✓" : "Active ✓"
                    : isArabic ? "متوقف" : "Off"}
                </button>
              </div>

              <div className="muezzin-row">
                <span>{t.chooseMuezzin}</span>
                <div className="setting-row-group">
                  <select
                    id="settings-muezzin-select"
                    name="muezzin"
                    value={alerts.voice}
                    onChange={(event) => persistAlerts({ ...alerts, voice: event.target.value })}
                  >
                    <option value="haram">{t.voiceHaram}</option>
                    <option value="nabawi">{t.voiceNabawi}</option>
                    <option value="aqsa">{t.voiceAqsa}</option>
                    <option value="basit">{t.voiceBasit}</option>
                  </select>
                  <button type="button" className="secondary-button" onClick={() => void previewAlertSound()}>
                    {activePrayerAlert ? (isArabic ? "إيقاف" : "Stop") : t.previewSound}
                  </button>
                </div>
              </div>
              <div className="settings-test-row">
                <button
                  type="button"
                  className="secondary-button"
                  onClick={() => setShowPermissionsModal(true)}
                >
                  {isArabic ? "إعادة طلب أذونات الأذان والموقع" : "Re-open Permissions Prompt"}
                </button>
              </div>
              <p className="muted settings-footnote">{t.browserAudioNotice}</p>
            </div>

            {/* Ads Dashboard & Support Links */}
            <div className="settings-card settings-links-card">
              <a href="/admin-ads" className="settings-link-row">
                <div>
                  <strong>{isArabic ? "إدارة الإعلانات ولوحة التحكم" : "Admin Dashboard"}</strong>
                </div>
                <span aria-hidden="true">{isArabic ? "‹" : "›"}</span>
              </a>
              <button
                type="button"
                className="settings-link-row"
                style={{ width: "100%", textAlign: "start", background: "transparent", border: 0, cursor: "pointer" }}
                onClick={() => setOccasionsOpen(true)}
              >
                <div>
                  <strong>{isArabic ? "📅 التقويم الهجري والمناسبات الإسلامية" : "📅 Islamic Occasions & Hijri Calendar"}</strong>
                  <small>{isArabic ? "رمضان، العيدين، عاشوراء، ليلة القدر والأيام البيض" : "Ramadan, Eid, Ashura, White Days countdown"}</small>
                </div>
                <span aria-hidden="true">{isArabic ? "‹" : "›"}</span>
              </button>
              <button
                type="button"
                className="settings-link-row"
                style={{ width: "100%", textAlign: "start", background: "transparent", border: 0, cursor: "pointer" }}
                onClick={() => setPrivacyOpen(true)}
              >
                <div>
                  <strong>{isArabic ? "🛡️ سياسة الخصوصية وشروط الاستخدام" : "🛡️ Privacy Policy & Terms"}</strong>
                </div>
                <span aria-hidden="true">{isArabic ? "‹" : "›"}</span>
              </button>
              {!isInstalled && (
                <a href="/download" className="settings-link-row">
                  <div>
                    <strong>{t.downloadApp}</strong>
                    <small>{isArabic ? "رمز QR ودليل التثبيت على Android وiPhone" : "QR code & install guide for Android and iPhone"}</small>
                  </div>
                  <span aria-hidden="true">{isArabic ? "‹" : "›"}</span>
                </a>
              )}
              <div className="settings-support-grid">
                <a
                  href="https://www.instagram.com/yaqeen.apk?evlk=dmFuOGU1MjdrZzhx"
                  target="_blank"
                  rel="noopener noreferrer"
                  className="settings-support-btn instagram"
                  aria-label="Instagram"
                  onClick={() => trackSocialClick("instagram", "settings")}
                >
                  <svg viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
                    <rect x="3" y="3" width="18" height="18" rx="5" />
                    <circle cx="12" cy="12" r="4" />
                    <circle cx="17.5" cy="6.5" r="1" fill="currentColor" stroke="none" />
                  </svg>
                  <span>{isArabic ? "انستغرام" : "Instagram"}</span>
                </a>
                <a
                  href="https://wa.me/963940665690"
                  target="_blank"
                  rel="noopener noreferrer"
                  className="settings-support-btn whatsapp"
                  aria-label="WhatsApp"
                  onClick={() => trackSocialClick("whatsapp", "settings")}
                >
                  <svg viewBox="0 0 24 24" width="16" height="16" fill="currentColor" aria-hidden="true">
                    <path d="M20.52 3.48A11.86 11.86 0 0 0 12.06 0C5.46 0 .1 5.36.1 11.96c0 2.1.55 4.16 1.6 5.97L0 24l6.24-1.64a11.94 11.94 0 0 0 5.82 1.48h.01c6.6 0 11.96-5.36 11.96-11.96 0-3.2-1.24-6.2-3.51-8.4Zm-8.46 18.34h-.01a9.92 9.92 0 0 1-5.05-1.38l-.36-.22-3.7.97.99-3.6-.24-.37a9.9 9.9 0 0 1-1.52-5.26c0-5.47 4.45-9.92 9.93-9.92 2.65 0 5.14 1.03 7.01 2.9a9.86 9.86 0 0 1 2.9 7.02c0 5.47-4.45 9.86-9.95 9.86Zm5.44-7.43c-.3-.15-1.77-.87-2.04-.97-.27-.1-.47-.15-.67.15-.2.3-.77.97-.94 1.17-.17.2-.35.22-.65.07-.3-.15-1.26-.46-2.4-1.48-.89-.79-1.49-1.77-1.66-2.07-.17-.3-.02-.46.13-.61.13-.13.3-.35.45-.52.15-.17.2-.3.3-.5.1-.2.05-.37-.02-.52-.07-.15-.67-1.62-.92-2.22-.24-.58-.49-.5-.67-.51h-.57c-.2 0-.52.07-.8.37-.27.3-1.04 1.02-1.04 2.48s1.07 2.88 1.22 3.08c.15.2 2.1 3.2 5.08 4.49.71.3 1.26.49 1.69.62.71.23 1.36.2 1.87.12.57-.09 1.77-.72 2.02-1.42.25-.7.25-1.3.17-1.42-.07-.12-.27-.2-.57-.35Z" />
                  </svg>
                  <span>{isArabic ? "واتساب" : "WhatsApp"}</span>
                </a>
                <a
                  href="https://t.me/+963940665690"
                  target="_blank"
                  rel="noopener noreferrer"
                  className="settings-support-btn telegram"
                  aria-label="Telegram"
                  onClick={() => trackSocialClick("telegram", "settings")}
                >
                  <svg viewBox="0 0 24 24" width="16" height="16" fill="currentColor" aria-hidden="true">
                    <path d="M21.94 4.6a1.1 1.1 0 0 0-1.17-.2L2.6 11.42a1 1 0 0 0 .06 1.89l4.55 1.48 1.75 5.36a.9.9 0 0 0 1.48.38l2.58-2.46 4.74 3.49a1.1 1.1 0 0 0 1.73-.64l2.7-15.17a1.1 1.1 0 0 0-.25-1.15ZM9.23 14.3l8.67-5.43-6.93 6.72-.3 3.02-1.44-4.31Z" />
                  </svg>
                  <span>{isArabic ? "تليجرام" : "Telegram"}</span>
                </a>
              </div>
            </div>
          </section>
        )}
      </section>

      {/* Date Picker Modal */}
      {showDatePicker && (
        <div
          className="modal-backdrop"
          onMouseDown={(event) => {
            if (event.target === event.currentTarget) setShowDatePicker(false);
          }}
        >
          <section className="student-form date-picker-dialog" role="dialog" aria-modal="true" aria-labelledby="date-picker-title">
            <h2 id="date-picker-title">{t.chooseDate}</h2>
            <p className="muted">{selectedHijriDate}</p>
            <label>
              {t.calendarSelectedDay}
              <input id="calendar-date-input" name="calendarDate" type="date" value={dateInput} onChange={(event) => setDateInput(event.target.value)} />
            </label>
            <div className="form-actions">
              <button type="button" className="secondary-button" onClick={() => setShowDatePicker(false)}>
                {t.cancel}
              </button>
              <button
                type="button"
                className="primary-button"
                disabled={!dateInput}
                onClick={() => {
                  const [year, month, day] = dateInput.split("-").map(Number);
                  setSelectedDate(new Date(year, month - 1, day, 12));
                  setShowDatePicker(false);
                }}
              >
                {t.selectDate}
              </button>
            </div>
          </section>
        </div>
      )}

      {/* Single Announcement Detail Modal */}
      {activeAd && (
        <div
          className="modal-backdrop"
          onMouseDown={(event) => {
            if (event.target === event.currentTarget) setActiveAd(null);
          }}
        >
          <section className="student-form ad-detail-modal" role="dialog" aria-modal="true">
            {activeAd.badge && <span className="ad-badge">{activeAd.badge}</span>}
            <h2>{activeAd.title}</h2>
            {activeAd.imageUrl && (
              // eslint-disable-next-line @next/next/no-img-element
              <img src={activeAd.imageUrl} alt={activeAd.title} className="ad-detail-image" />
            )}
            {activeAd.body && <p className="ad-detail-text">{activeAd.body}</p>}
            <div className="form-actions">
              <button type="button" className="primary-button" onClick={() => setActiveAd(null)}>
                {t.close}
              </button>
            </div>
          </section>
        </div>
      )}

      {/* All Announcements Modal */}
      {showAllAds && (
        <div
          className="modal-backdrop"
          onMouseDown={(event) => {
            if (event.target === event.currentTarget) setShowAllAds(false);
          }}
        >
          <section className="student-form ads-all-modal" role="dialog" aria-modal="true">
            <div className="sheet-head">
              <h3>{isArabic ? "جميع الإعلانات" : "All announcements"}</h3>
              <button type="button" className="sheet-close" onClick={() => setShowAllAds(false)}>✕</button>
            </div>
            <div className="ads-all-list">
              {announcements.map((ad) => (
                <article key={ad.id} className="ad-list-card" onClick={() => { setShowAllAds(false); setActiveAd(ad); }}>
                  {ad.imageUrl && (
                    // eslint-disable-next-line @next/next/no-img-element
                    <img src={ad.imageUrl} alt={ad.title} />
                  )}
                  <div>
                    {ad.badge && <span className="ad-badge">{ad.badge}</span>}
                    <strong>{ad.title}</strong>
                    {ad.body && <p>{ad.body}</p>}
                  </div>
                </article>
              ))}
            </div>
          </section>
        </div>
      )}

      <AdhkarModal
        open={adhkarOpen}
        initialMode={adhkarMode}
        isArabic={isArabic}
        onClose={handleCloseAdhkar}
      />

      <AyatKursiModal
        open={kursiOpen}
        isArabic={isArabic}
        onClose={() => setKursiOpen(false)}
        onOpenInSurah={() => {
          setOpenSurahDirect(2);
          setOpenAyahDirect(255);
          setSection("quran");
        }}
        onCreateShareCard={handleCreateShareCard}
        onNotify={setMessage}
      />

      <IslamicOccasionsModal
        open={occasionsOpen}
        isArabic={isArabic}
        onClose={() => setOccasionsOpen(false)}
      />

      <PrivacyModal
        open={privacyOpen}
        isArabic={isArabic}
        onClose={() => setPrivacyOpen(false)}
      />

      <audio
        ref={adhanAudioRef}
        preload="none"
        hidden
        onEnded={() => {
          try {
            window.YaqeenNative?.setWebAdhanActive?.(false);
          } catch {}
          setActivePrayerAlert(null);
        }}
      />

      <PermissionsModal
        open={showPermissionsModal}
        isArabic={isArabic}
        onActivateAll={activatePermissionsFromModal}
        onDismiss={dismissPermissionsModal}
      />

      {/* Soft Exit Confirmation Modal */}
      {showExitConfirm && (
        <div
          className="modal-backdrop"
          role="presentation"
          onClick={() => setShowExitConfirm(false)}
        >
          <section
            className="student-form exit-confirm-modal"
            role="dialog"
            aria-modal="true"
            aria-labelledby="exit-confirm-title"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="exit-confirm-hero">
              <Image src="/yaqeen-emblem-512.png" width={64} height={64} alt="يقين" className="app-icon-rounded" />
              <h2 id="exit-confirm-title">
                {isArabic ? "هل أنت متأكد من الخروج؟" : "Exit Yaqeen?"}
              </h2>
              <p className="muted">
                {isArabic
                  ? "هل تريد إغلاق تطبيق يقين الآن أم البقاء لمتابعة القراءة والأذكار؟"
                  : "Are you sure you want to leave Yaqeen now?"}
              </p>
            </div>
            <div className="exit-confirm-actions">
              <button
                type="button"
                className="primary-button"
                onClick={() => setShowExitConfirm(false)}
              >
                {isArabic ? "البقاء في التطبيق" : "Stay in App"}
              </button>
              <button
                type="button"
                className="secondary-button"
                onClick={confirmExit}
              >
                {isArabic ? "نعم، خروج" : "Yes, Exit"}
              </button>
            </div>
          </section>
        </div>
      )}

      <ShareCardModal
        open={Boolean(shareCard)}
        eyebrow={shareCard?.eyebrow ?? ""}
        text={shareCard?.text ?? ""}
        subtitle={shareCard?.subtitle ?? ""}
        isArabic={isArabic}
        onClose={handleCloseShareCard}
      />

      <ProfileModal
        open={isInstalled && showProfileModal}
        isArabic={isArabic}
        existingProfile={userProfile}
        onSave={handleSaveProfile}
      />

      <footer className="public-footer">
        <div className="footer-top-row">
          <div className="footer-brand-row">
            <Image src="/yaqeen-emblem-512.png" width={36} height={36} alt={t.title} className="app-icon-rounded" />
            <div>
              <strong>{t.title}</strong>
              <small>{t.footerNote}</small>
            </div>
          </div>
          <button
            type="button"
            className="secondary-button footer-share-btn"
            onClick={() => {
              const url = `${window.location.origin}/download?v=5`;
              const shareText = isArabic
                ? `تطبيق «يقين» — القرآن الكريم المزخرف، بوصلة القبلة، مواقيت الصلاة، والأذكار. جربه وشارك الأجر:\n${url}`
                : `Try Yaqeen — Noble Quran, Qibla Compass, Prayer Times & Adhkar:\n${url}`;
              if (window.YaqeenNative?.shareText) {
                window.YaqeenNative.shareText(t.title, shareText);
              } else if (navigator.share) {
                void navigator.share({ title: t.title, text: shareText, url }).catch(() => {});
              } else {
                void navigator.clipboard.writeText(shareText).then(() => setMessage(t.copied)).catch(() => {});
              }
            }}
          >
            {isArabic ? "شارك الأجر وانشر التطبيق" : "Share Yaqeen App"}
          </button>
        </div>

        <div className="footer-trust-badges" aria-label={isArabic ? "شعارات الأمان والتوثيق" : "Security and verification badges"}>
          <span className="trust-badge trust-badge-safe">
            <svg viewBox="0 0 24 24" width="15" height="15" fill="none" stroke="currentColor" strokeWidth="2.1" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
              <path d="M12 2.5 4.5 5.8v5.7c0 5 3.3 8.8 7.5 10.2 4.2-1.4 7.5-5.2 7.5-10.2V5.8L12 2.5Z" />
              <path d="m9 12.2 2.1 2.1 4.2-4.3" />
            </svg>
            <span>{isArabic ? "آمن 100%" : "100% Safe"}</span>
          </span>
          <span className="trust-badge trust-badge-verified">
            <svg viewBox="0 0 24 24" width="15" height="15" fill="none" stroke="currentColor" strokeWidth="2.1" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
              <circle cx="12" cy="12" r="8.5" />
              <path d="m8.8 12.1 2.2 2.2 4.3-4.4" />
            </svg>
            <span>{isArabic ? "موثّق ومعتمد" : "Verified & Trusted"}</span>
          </span>
          <span className="trust-badge trust-badge-ssl">
            <svg viewBox="0 0 24 24" width="15" height="15" fill="none" stroke="currentColor" strokeWidth="2.1" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
              <rect x="5" y="11" width="14" height="9" rx="2.2" />
              <path d="M8.2 11V8a3.8 3.8 0 0 1 7.6 0v3" />
            </svg>
            <span>{isArabic ? "مشفّر SSL" : "SSL Secure"}</span>
          </span>
        </div>

        <div className="footer-social-row" aria-label={isArabic ? "روابط التواصل الاجتماعي" : "Social links"}>
          <a
            href="https://www.instagram.com/yaqeen.apk?evlk=dmFuOGU1MjdrZzhx"
            target="_blank"
            rel="noopener noreferrer"
            className="social-icon-btn instagram"
            aria-label="Instagram"
            onClick={() => trackSocialClick("instagram", "footer")}
          >
            <svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
              <rect x="3" y="3" width="18" height="18" rx="5" />
              <circle cx="12" cy="12" r="4" />
              <circle cx="17.5" cy="6.5" r="1" fill="currentColor" stroke="none" />
            </svg>
          </a>
          <a
            href="https://wa.me/963940665690"
            target="_blank"
            rel="noopener noreferrer"
            className="social-icon-btn whatsapp"
            aria-label="WhatsApp"
            onClick={() => trackSocialClick("whatsapp", "footer")}
          >
            <svg viewBox="0 0 24 24" width="18" height="18" fill="currentColor" aria-hidden="true">
              <path d="M20.52 3.48A11.86 11.86 0 0 0 12.06 0C5.46 0 .1 5.36.1 11.96c0 2.1.55 4.16 1.6 5.97L0 24l6.24-1.64a11.94 11.94 0 0 0 5.82 1.48h.01c6.6 0 11.96-5.36 11.96-11.96 0-3.2-1.24-6.2-3.51-8.4Zm-8.46 18.34h-.01a9.92 9.92 0 0 1-5.05-1.38l-.36-.22-3.7.97.99-3.6-.24-.37a9.9 9.9 0 0 1-1.52-5.26c0-5.47 4.45-9.92 9.93-9.92 2.65 0 5.14 1.03 7.01 2.9a9.86 9.86 0 0 1 2.9 7.02c0 5.47-4.45 9.86-9.95 9.86Zm5.44-7.43c-.3-.15-1.77-.87-2.04-.97-.27-.1-.47-.15-.67.15-.2.3-.77.97-.94 1.17-.17.2-.35.22-.65.07-.3-.15-1.26-.46-2.4-1.48-.89-.79-1.49-1.77-1.66-2.07-.17-.3-.02-.46.13-.61.13-.13.3-.35.45-.52.15-.17.2-.3.3-.5.1-.2.05-.37-.02-.52-.07-.15-.67-1.62-.92-2.22-.24-.58-.49-.5-.67-.51h-.57c-.2 0-.52.07-.8.37-.27.3-1.04 1.02-1.04 2.48s1.07 2.88 1.22 3.08c.15.2 2.1 3.2 5.08 4.49.71.3 1.26.49 1.69.62.71.23 1.36.2 1.87.12.57-.09 1.77-.72 2.02-1.42.25-.7.25-1.3.17-1.42-.07-.12-.27-.2-.57-.35Z" />
            </svg>
          </a>
          <a
            href="https://t.me/+963940665690"
            target="_blank"
            rel="noopener noreferrer"
            className="social-icon-btn telegram"
            aria-label="Telegram"
            onClick={() => trackSocialClick("telegram", "footer")}
          >
            <svg viewBox="0 0 24 24" width="18" height="18" fill="currentColor" aria-hidden="true">
              <path d="M21.94 4.6a1.1 1.1 0 0 0-1.17-.2L2.6 11.42a1 1 0 0 0 .06 1.89l4.55 1.48 1.75 5.36a.9.9 0 0 0 1.48.38l2.58-2.46 4.74 3.49a1.1 1.1 0 0 0 1.73-.64l2.7-15.17a1.1 1.1 0 0 0-.25-1.15ZM9.23 14.3l8.67-5.43-6.93 6.72-.3 3.02-1.44-4.31Z" />
            </svg>
          </a>
        </div>

        <div className="footer-links-row">
          <button
            type="button"
            style={{ background: "none", border: 0, padding: 0, color: "var(--gold)", font: "inherit", fontWeight: 700, cursor: "pointer" }}
            onClick={() => setPrivacyOpen(true)}
          >
            {isArabic ? "سياسة الخصوصية وشروط الاستخدام" : "Privacy Policy & Terms"}
          </button>
        </div>

        <div className="footer-copyright">
          <span>
            {isArabic
              ? `© ${new Date().getFullYear()} تطبيق يقين — جميع الحقوق محفوظة`
              : `© ${new Date().getFullYear()} Yaqeen App — All Rights Reserved`}
          </span>
        </div>
      </footer>
    </main>
  );
}
