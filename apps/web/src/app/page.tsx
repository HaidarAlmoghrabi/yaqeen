"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import Image from "next/image";
import Link from "next/link";
import arabicMessages from "../../messages/ar.json";
import englishMessages from "../../messages/en.json";
import {
  DEFAULT_CITY,
  getCityById,
  getMonthCalendarCells,
  getNextPrayer,
  getPrayerDay,
  PRAYER_CITIES,
  type PrayerKey,
} from "./lib/prayer";
import { fetchSurah, QURAN_SURAHS, type QuranSurah } from "./lib/quran";
import { QURAN_RECITERS, quranAudioUrl } from "./lib/quran-audio";
import { useBackNavigation } from "./lib/use-back-navigation";
import { OFFLINE_WISDOM } from "./lib/wisdom-fallback";
import { useThemeMode } from "./lib/use-theme-mode";
import type { InstallPrompt } from "./lib/install-prompt";
import { QuranToolsSheet } from "./quran-tools-sheet";
import { QuranReaderView } from "./quran-reader-view";
import { ThemeSegmentedControl, ThemeToggleButton } from "./theme-toggle";

type Locale = "ar" | "en";
type Section = "today" | "calendar" | "quran" | "settings";

type AlertPreferences = {
  enabled: boolean;
  notifications: boolean;
  voice: string;
  prayers: Record<string, boolean>;
};

type QuranBookmark = { surah: number; ayah: number };

const translations = {
  ar: arabicMessages,
  en: englishMessages,
} satisfies Record<Locale, Record<string, string>>;

const ALERT_PRAYERS: PrayerKey[] = ["fajr", "dhuhr", "asr", "maghrib", "isha"];
const ALL_PRAYERS: PrayerKey[] = ["fajr", "sunrise", "dhuhr", "asr", "maghrib", "isha"];
const DEFAULT_ALERTS: AlertPreferences = {
  enabled: false,
  notifications: false,
  voice: "haram",
  prayers: Object.fromEntries(ALERT_PRAYERS.map((prayer) => [prayer, true])),
};

const AUDIO_CACHE = "yaqeen-quran-audio-v1";
const CITY_STORAGE_KEY = "yaqeen:city";
const ALERTS_STORAGE_KEY = "yaqeen:prayer-alerts";
const BOOKMARK_STORAGE_KEY = "yaqeen:quran:bookmark";
const LEGACY_BOOKMARK_KEY = "al-maher:quran:bookmark";

function dayOfYear(date: Date) {
  const start = Date.UTC(date.getUTCFullYear(), 0, 0);
  return Math.floor((Date.UTC(date.getUTCFullYear(), date.getUTCMonth(), date.getUTCDate()) - start) / 86_400_000);
}

function formatPrayerTime(date: Date, locale: Locale, timeZone: string) {
  return new Intl.DateTimeFormat(locale === "ar" ? "ar-SY" : "en-US", {
    hour: "numeric",
    minute: "2-digit",
    hour12: true,
    numberingSystem: "latn",
    timeZone,
  }).format(date);
}

function NavIcon({ id }: { id: Section }) {
  if (id === "today") {
    return (
      <svg viewBox="0 0 24 24" width="19" height="19" fill="none" stroke="currentColor" strokeWidth="1.9" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
        <path d="M12 3a6 6 0 0 0 9 9 9 9 0 1 1-9-9Z" />
      </svg>
    );
  }
  if (id === "calendar") {
    return (
      <svg viewBox="0 0 24 24" width="19" height="19" fill="none" stroke="currentColor" strokeWidth="1.9" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
        <rect x="3" y="4" width="18" height="18" rx="3" />
        <path d="M16 2v4M8 2v4M3 10h18" />
      </svg>
    );
  }
  if (id === "quran") {
    return (
      <svg viewBox="0 0 24 24" width="19" height="19" fill="none" stroke="currentColor" strokeWidth="1.9" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
        <path d="M2 5.5A2.5 2.5 0 0 1 4.5 3H11a3 3 0 0 1 3 3v14a2 2 0 0 0-2-2H4.5A2.5 2.5 0 0 1 2 15.5v-10Z" />
        <path d="M22 5.5A2.5 2.5 0 0 0 19.5 3H13a3 3 0 0 0-3 3v14a2 2 0 0 1 2-2h7.5a2.5 2.5 0 0 0 2.5-2.5v-10Z" />
      </svg>
    );
  }
  return (
    <svg viewBox="0 0 24 24" width="19" height="19" fill="none" stroke="currentColor" strokeWidth="1.9" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      <circle cx="12" cy="12" r="3" />
      <path d="M19.4 15a1.65 1.65 0 0 0 .33 1.82l.06.06a2 2 0 1 1-2.83 2.83l-.06-.06a1.65 1.65 0 0 0-1.82-.33 1.65 1.65 0 0 0-1 1.51V21a2 2 0 1 1-4 0v-.09a1.65 1.65 0 0 0-1-1.51 1.65 1.65 0 0 0-1.82.33l-.06.06a2 2 0 1 1-2.83-2.83l.06-.06a1.65 1.65 0 0 0 .33-1.82 1.65 1.65 0 0 0-1.51-1H3a2 2 0 1 1 0-4h.09a1.65 1.65 0 0 0 1.51-1 1.65 1.65 0 0 0-.33-1.82l-.06-.06a2 2 0 1 1 2.83-2.83l.06.06a1.65 1.65 0 0 0 1.82.33h.08a1.65 1.65 0 0 0 1-1.51V3a2 2 0 1 1 4 0v.09a1.65 1.65 0 0 0 1 1.51h.08a1.65 1.65 0 0 0 1.82-.33l.06-.06a2 2 0 1 1 2.83 2.83l-.06.06a1.65 1.65 0 0 0-.33 1.82v.08a1.65 1.65 0 0 0 1.51 1H21a2 2 0 1 1 0 4h-.09a1.65 1.65 0 0 0-1.51 1Z" />
    </svg>
  );
}

export default function YaqeenHome() {
  const [hasHydrated, setHasHydrated] = useState(false);
  const [locale, setLocale] = useState<Locale>("ar");
  const { themeMode, dark, setThemeMode, toggleTheme } = useThemeMode();
  const [section, setSection] = useState<Section>("today");
  const [cityId, setCityId] = useState(DEFAULT_CITY.id);
  const [now, setNow] = useState(() => new Date());
  const [selectedDate, setSelectedDate] = useState(() => new Date());
  const [calendarMonth, setCalendarMonth] = useState(() => {
    const d = new Date();
    return { year: d.getFullYear(), month: d.getMonth() };
  });
  const [showDatePicker, setShowDatePicker] = useState(false);
  const [dateInput, setDateInput] = useState("");
  const [surahNumber, setSurahNumber] = useState(1);
  const [surah, setSurah] = useState<QuranSurah | null>(null);
  const [loadingSurah, setLoadingSurah] = useState(false);
  const [quranError, setQuranError] = useState("");
  const [toolsOpen, setToolsOpen] = useState(false);
  const [fontSize, setFontSize] = useState(30);
  const [reciterId, setReciterId] = useState("afs");
  const [bookmark, setBookmark] = useState<QuranBookmark | null>(null);
  const [playing, setPlaying] = useState(false);
  const [downloaded, setDownloaded] = useState(false);
  const [alerts, setAlerts] = useState<AlertPreferences>(DEFAULT_ALERTS);
  const [installPrompt, setInstallPrompt] = useState<InstallPrompt | null>(null);
  const [message, setMessage] = useState("");
  const audioRef = useRef<HTMLAudioElement>(null);

  const isArabic = locale === "ar";
  const t = useMemo(() => translations[locale], [locale]);
  const tRef = useRef(t);
  useEffect(() => {
    tRef.current = t;
  }, [t]);

  useBackNavigation(
    () => {
      if (toolsOpen) {
        setToolsOpen(false);
        return true;
      }
      if (showDatePicker) {
        setShowDatePicker(false);
        return true;
      }
      if (section !== "today") {
        setSection("today");
        return true;
      }
      return false;
    },
    () => setMessage(isArabic ? "اضغط رجوع مرة أخرى للخروج" : "Press back again to exit"),
  );

  const city = useMemo(() => getCityById(cityId), [cityId]);
  const themeToggleLabel = dark ? t.switchToLight : t.switchToDark;
  const reciter = QURAN_RECITERS.find((item) => item.id === reciterId) ?? QURAN_RECITERS[0];
  const currentAudioUrl = useMemo(() => quranAudioUrl(reciter, surahNumber), [reciter, surahNumber]);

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

  const weekdays = useMemo(
    () => [t.weekdaySat, t.weekdaySun, t.weekdayMon, t.weekdayTue, t.weekdayWed, t.weekdayThu, t.weekdayFri],
    [t],
  );

  useEffect(() => {
    setHasHydrated(true);
    const timer = window.setInterval(() => setNow(new Date()), 1000);
    try {
      const savedCity = localStorage.getItem(CITY_STORAGE_KEY);
      if (savedCity) setCityId(getCityById(savedCity).id);

      const savedAlerts = localStorage.getItem(ALERTS_STORAGE_KEY);
      if (savedAlerts) {
        const parsed = JSON.parse(savedAlerts) as Partial<AlertPreferences>;
        if (
          typeof parsed.enabled === "boolean" &&
          typeof parsed.notifications === "boolean" &&
          typeof parsed.voice === "string" &&
          parsed.prayers &&
          typeof parsed.prayers === "object"
        ) {
          setAlerts({
            ...DEFAULT_ALERTS,
            ...parsed,
            prayers: { ...DEFAULT_ALERTS.prayers, ...parsed.prayers },
          });
        }
      }

      const savedBookmark =
        localStorage.getItem(BOOKMARK_STORAGE_KEY) ??
        localStorage.getItem(LEGACY_BOOKMARK_KEY);
      if (savedBookmark) {
        const parsed = JSON.parse(savedBookmark) as { surah?: number; ayah?: number };
        if (
          Number.isInteger(parsed.surah) &&
          parsed.surah! >= 1 &&
          parsed.surah! <= 114
        ) {
          const restored: QuranBookmark = {
            surah: parsed.surah!,
            ayah: Number.isInteger(parsed.ayah) && parsed.ayah! >= 1 ? parsed.ayah! : 1,
          };
          setBookmark(restored);
          setSurahNumber(restored.surah);
        }
      }
    } catch {
      // Ignore corrupted local storage values.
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
    window.addEventListener("beforeinstallprompt", onBeforeInstallPrompt);
    window.addEventListener("yaqeen-install-prompt", onPromptAvailable);
    if (window.__deferredPrompt) setInstallPrompt(window.__deferredPrompt);

    return () => {
      window.clearInterval(timer);
      window.removeEventListener("beforeinstallprompt", onBeforeInstallPrompt);
      window.removeEventListener("yaqeen-install-prompt", onPromptAvailable);
    };
  }, []);

  useEffect(() => {
    if (section !== "quran") return;
    let active = true;
    setLoadingSurah(true);
    setQuranError("");
    void fetchSurah(surahNumber)
      .then((data) => {
        if (active) setSurah(data);
      })
      .catch((error: unknown) => {
        if (active) setQuranError(error instanceof Error ? error.message : t.error);
      })
      .finally(() => {
        if (active) setLoadingSurah(false);
      });
    return () => {
      active = false;
    };
  }, [section, surahNumber, t.error]);

  useEffect(() => {
    const audio = audioRef.current;
    if (audio) {
      audio.src = currentAudioUrl;
      audio.load();
    }
    setPlaying(false);
    if (typeof caches === "undefined") {
      setDownloaded(false);
      return;
    }
    void caches
      .open(AUDIO_CACHE)
      .then((cache) => cache.match(currentAudioUrl))
      .then((response) => setDownloaded(Boolean(response)))
      .catch(() => setDownloaded(false));
  }, [currentAudioUrl]);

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

  useEffect(() => {
    if (!alerts.enabled) return;
    const checkPrayerTime = () => {
      const date = new Date();
      const day = getPrayerDay(date, city);
      for (const prayer of ALERT_PRAYERS) {
        if (!alerts.prayers[prayer]) continue;
        const time = day[prayer];
        if (time.getHours() !== date.getHours() || time.getMinutes() !== date.getMinutes()) continue;
        const marker = `${date.toLocaleDateString("en-CA", { timeZone: city.timeZone })}:${city.id}:${prayer}`;
        if (localStorage.getItem("yaqeen:last-prayer-alert") === marker) continue;
        localStorage.setItem("yaqeen:last-prayer-alert", marker);
        if (alerts.notifications && "Notification" in window && Notification.permission === "granted") {
          new Notification(`${tRef.current.prayerAlertNotice}: ${labels[prayer]}`);
        }
        const sound = new Audio(`/audio/adhan_${alerts.voice}.mp3`);
        void sound.play().catch(() => {});
      }
    };
    const timer = window.setInterval(checkPrayerTime, 15_000);
    checkPrayerTime();
    return () => window.clearInterval(timer);
  }, [alerts, city, labels]);

  async function installPwa() {
    if (!installPrompt) return;
    try {
      await installPrompt.prompt();
      await installPrompt.userChoice;
      window.__deferredPrompt = undefined;
      setInstallPrompt(null);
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
    try {
      const preview = new Audio(`/audio/adhan_${alerts.voice}.mp3`);
      await preview.play();
    } catch {
      setMessage(t.prayerSoundUnavailable);
    }
  }

  async function downloadSurahAudio() {
    setMessage("");
    try {
      const response = await fetch(currentAudioUrl, { mode: "cors" });
      if (!response.ok) throw new Error(`Audio request failed (${response.status})`);
      await (await caches.open(AUDIO_CACHE)).put(currentAudioUrl, response.clone());
      setDownloaded(true);
    } catch {
      setMessage(t.offlineDownloadFailed);
    }
  }

  async function playSurah() {
    const audio = audioRef.current;
    if (!audio) return;
    try {
      await audio.play();
      setPlaying(true);
    } catch {
      setMessage(t.error);
    }
  }

  const wisdom = OFFLINE_WISDOM[(dayOfYear(now) - 1) % OFFLINE_WISDOM.length];

  async function copyWisdom() {
    try {
      await navigator.clipboard.writeText(isArabic ? wisdom.ar : wisdom.en);
      setMessage(t.copied);
    } catch {
      setMessage(t.error);
    }
  }

  async function shareWisdom() {
    const text = isArabic ? wisdom.ar : wisdom.en;
    if (navigator.share) {
      try {
        await navigator.share({ title: t.dailyWisdom, text });
      } catch (error) {
        if (error instanceof DOMException && error.name === "AbortError") return;
        setMessage(t.error);
      }
      return;
    }
    await copyWisdom();
  }

  function selectSurah(number: number) {
    setSurahNumber(number);
    saveBookmark(number, 1);
  }

  function resumeFromBookmark() {
    const target = bookmark ?? { surah: surahNumber, ayah: 1 };
    if (target.surah !== surahNumber) setSurahNumber(target.surah);
    setSection("quran");
    window.setTimeout(() => {
      document.getElementById(`yaqeen-ayah-${target.ayah}`)?.scrollIntoView({
        behavior: "smooth",
        block: "center",
      });
    }, 320);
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

  function moveCalendarMonth(delta: number) {
    setCalendarMonth(({ year, month }) => {
      const next = new Date(year, month + delta, 1, 12);
      return { year: next.getFullYear(), month: next.getMonth() };
    });
  }

  const prayerToday = useMemo(() => getPrayerDay(now, city), [now, city]);
  const nextPrayer = useMemo(() => getNextPrayer(now, prayerToday, city), [now, prayerToday, city]);
  const selectedPrayers = useMemo(() => getPrayerDay(selectedDate, city), [selectedDate, city]);
  const selectedIsToday = selectedDate.toDateString() === now.toDateString();

  const remainingSeconds = Math.max(0, Math.floor((nextPrayer.time.getTime() - now.getTime()) / 1000));
  const countdown = `${String(Math.floor(remainingSeconds / 3600)).padStart(2, "0")}:${String(Math.floor((remainingSeconds % 3600) / 60)).padStart(2, "0")}:${String(remainingSeconds % 60).padStart(2, "0")}`;

  const selectedDateLabel = new Intl.DateTimeFormat(isArabic ? "ar-SY" : "en-US", {
    day: "numeric",
    month: "long",
    year: "numeric",
    timeZone: city.timeZone,
  }).format(selectedDate);

  const selectedWeekday = new Intl.DateTimeFormat(isArabic ? "ar-SY" : "en-US", {
    weekday: "long",
    timeZone: city.timeZone,
  }).format(selectedDate);

  const selectedHijriDate = new Intl.DateTimeFormat(
    isArabic ? "ar-SY-u-ca-islamic" : "en-US-u-ca-islamic",
    { dateStyle: "full", timeZone: city.timeZone },
  ).format(selectedDate);

  const monthHeadingDate = new Date(calendarMonth.year, calendarMonth.month, 15, 12);
  const monthGregorianTitle = new Intl.DateTimeFormat(isArabic ? "ar-SY" : "en-US", {
    month: "long",
    year: "numeric",
    timeZone: city.timeZone,
  }).format(monthHeadingDate);
  const monthHijriTitle = new Intl.DateTimeFormat(
    isArabic ? "ar-SY-u-ca-islamic" : "en-US-u-ca-islamic",
    { month: "long", year: "numeric", timeZone: city.timeZone },
  ).format(monthHeadingDate);

  const monthCells = useMemo(
    () => getMonthCalendarCells(calendarMonth.year, calendarMonth.month, city, now, isArabic),
    [calendarMonth.year, calendarMonth.month, city, now, isArabic],
  );

  if (!hasHydrated) {
    return (
      <main className="shell auth-shell splash-shell">
        <div className="splash-loader">
          <Image src="/logo.png" width={110} height={110} alt="يقين" className="app-icon-rounded" priority />
        </div>
      </main>
    );
  }

  const navItems: { id: Section; label: string }[] = [
    { id: "today", label: t.navToday },
    { id: "calendar", label: t.navCalendar },
    { id: "quran", label: t.navQuran },
    { id: "settings", label: t.navSettings },
  ];

  const bookmarkedSurah = bookmark ? QURAN_SURAHS[bookmark.surah - 1] : null;

  return (
    <main className={dark ? "shell dark public-shell" : "shell light public-shell"} dir={isArabic ? "rtl" : "ltr"}>
      <header className="public-header">
        <div className="brand">
          <Image src="/logo.png" width={46} height={46} alt={t.title} className="logo app-icon-rounded" priority />
          <div>
            <strong>{t.title}</strong>
            <span>{t.subtitle}</span>
          </div>
        </div>
        <div className="public-actions">
          <ThemeToggleButton dark={dark} label={themeToggleLabel} compact onToggle={toggleTheme} />
          <button type="button" className="language-button" onClick={() => setLocale(isArabic ? "en" : "ar")}>
            {isArabic ? t.englishShort : t.arabicShort}
          </button>
          {installPrompt ? (
            <button type="button" className="primary-button public-install-button" onClick={() => void installPwa()}>
              {t.installPwa}
            </button>
          ) : (
            <Link className="secondary-button public-download-link" href="/download">
              {t.downloadApp}
            </Link>
          )}
        </div>
      </header>

      <section className="public-content">
        {section === "today" && (
          <div className="welcome">
            <div>
              <h1>{t.welcomeHeading}</h1>
              <p>{t.tagline}</p>
            </div>
          </div>
        )}

        <nav className="public-tabs" aria-label={t.mainNavigation}>
          {navItems.map((item) => (
            <button
              type="button"
              key={item.id}
              className={section === item.id ? "active" : ""}
              onClick={() => setSection(item.id)}
            >
              <NavIcon id={item.id} />
              <span>{item.label}</span>
            </button>
          ))}
        </nav>

        {message && (
          <div className="notice" role="status">
            <span>{message}</span>
            <button type="button" aria-label={t.close} onClick={() => setMessage("")}>×</button>
          </div>
        )}

        {section === "today" && (
          <div className="section-enter">
            <section className="calendar-card">
              <div className="calendar-top">
                <label className="city-pill">
                  <span aria-hidden="true">◉</span>
                  <select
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
                <span className="hijri">{selectedHijriDate}</span>
              </div>

              <div className="date-picker-row">
                <button type="button" className="date-step-button" aria-label={t.previousDay} onClick={() => moveSelectedDate(-1)}>‹</button>
                <button type="button" className="selected-date-button" onClick={openDatePicker}>
                  <span>{selectedWeekday}</span>
                  <strong>{selectedDateLabel}</strong>
                  <small>{t.chooseDate}</small>
                </button>
                <button type="button" className="date-step-button" aria-label={t.nextDay} onClick={() => moveSelectedDate(1)}>›</button>
                {!selectedIsToday && (
                  <button type="button" className="today-button" onClick={() => setSelectedDate(new Date())}>
                    {t.today}
                  </button>
                )}
              </div>

              <div className="calendar-main">
                <span className="next-prayer">
                  <span>{t.nextPrayer}: <strong>{labels[nextPrayer.key]}</strong></span>
                  <small className="next-prayer-clock">{formatPrayerTime(nextPrayer.time, locale, city.timeZone)}</small>
                  <b>{countdown}</b>
                </span>
              </div>

              <div className="prayer-strip">
                {ALL_PRAYERS.map((prayer) => (
                  <div className={`prayer ${selectedIsToday && nextPrayer.key === prayer ? "next" : ""}`} key={prayer}>
                    <span>{labels[prayer]}</span>
                    <b>{formatPrayerTime(selectedPrayers[prayer], locale, city.timeZone)}</b>
                  </div>
                ))}
              </div>
            </section>

            <div className="home-shortcuts three-col">
              <button type="button" onClick={() => setSection("quran")}>
                <span aria-hidden="true">۞</span>
                <strong>{t.quran}</strong>
                <small>{t.quranSubtitle}</small>
              </button>
              <button type="button" onClick={resumeFromBookmark}>
                <span aria-hidden="true">❖</span>
                <strong>{t.resumeReading}</strong>
                <small>
                  {bookmarkedSurah
                    ? `${isArabic ? bookmarkedSurah.arabicName : bookmarkedSurah.englishName} · ${bookmark?.ayah}`
                    : t.lastQuranBookmark}
                </small>
              </button>
              <button type="button" onClick={() => setSection("calendar")}>
                <span aria-hidden="true">✦</span>
                <strong>{t.monthlyCalendar}</strong>
                <small>{monthHijriTitle} · {monthGregorianTitle}</small>
              </button>
            </div>

            <section className="wisdom-card">
              <div>
                <p className="eyebrow">{t.dailyWisdom}</p>
                <blockquote>{isArabic ? wisdom.ar : wisdom.en}</blockquote>
              </div>
              <div className="wisdom-actions">
                <button type="button" className="secondary-button" onClick={() => void copyWisdom()}>
                  {t.copyWisdom}
                </button>
                <button type="button" className="secondary-button" onClick={() => void shareWisdom()}>
                  {t.shareWisdom}
                </button>
              </div>
            </section>
          </div>
        )}

        {section === "calendar" && (
          <section className="section-enter">
            <div className="section-heading calendar-section-head">
              <div>
                <h2>{t.monthlyCalendar}</h2>
                <p className="muted">{t.monthlyCalendarSubtitle}</p>
              </div>
              <div className="calendar-controls">
                <button type="button" className="secondary-button" aria-label={t.previousMonth} onClick={() => moveCalendarMonth(-1)}>‹</button>
                <div className="calendar-month-label">
                  <strong>{monthGregorianTitle}</strong>
                  <small>{monthHijriTitle}</small>
                </div>
                <button type="button" className="secondary-button" aria-label={t.nextMonth} onClick={() => moveCalendarMonth(1)}>›</button>
                <button
                  type="button"
                  className="today-button"
                  onClick={() => {
                    const todayDate = new Date();
                    setCalendarMonth({ year: todayDate.getFullYear(), month: todayDate.getMonth() });
                    setSelectedDate(todayDate);
                  }}
                >
                  {t.today}
                </button>
              </div>
            </div>

            <div className="month-calendar-wrap">
              <div className="month-calendar">
                {weekdays.map((dayName) => (
                  <div className="calendar-weekday" key={dayName}>{dayName}</div>
                ))}
                {monthCells.map((cell, index) => {
                  if (!cell) {
                    return <div className="month-day empty" key={`empty-${index}`} aria-hidden="true" />;
                  }
                  const isSelected = cell.date.toDateString() === selectedDate.toDateString();
                  return (
                    <button
                      type="button"
                      key={cell.dayNumber}
                      className={`month-day ${cell.isToday ? "today" : ""} ${cell.isFriday ? "friday" : ""} ${isSelected ? "selected" : ""}`}
                      onClick={() => setSelectedDate(cell.date)}
                    >
                      <span className="month-day-head">
                        <strong className="month-day-number">{cell.dayNumber}</strong>
                        <span className="month-day-hijri">{cell.hijriDay} {cell.hijriMonth}</span>
                      </span>
                      <span className="month-day-times">
                        <small>{t.prayerFajr}: <b>{formatPrayerTime(cell.prayers.fajr, locale, city.timeZone)}</b></small>
                        <small>{t.prayerMaghrib}: <b>{formatPrayerTime(cell.prayers.maghrib, locale, city.timeZone)}</b></small>
                      </span>
                    </button>
                  );
                })}
              </div>
            </div>

            <section className="selected-prayers">
              <div className="selected-prayers-head">
                <div>
                  <h2>{t.calendarSelectedDay}</h2>
                  <p className="muted">{selectedWeekday} · {selectedDateLabel}</p>
                </div>
                <span className="hijri-pill">{selectedHijriDate}</span>
              </div>
              <div className="prayer-strip">
                {ALL_PRAYERS.map((prayer) => (
                  <div className={`prayer ${selectedIsToday && nextPrayer.key === prayer ? "next" : ""}`} key={prayer}>
                    <span>{labels[prayer]}</span>
                    <b>{formatPrayerTime(selectedPrayers[prayer], locale, city.timeZone)}</b>
                  </div>
                ))}
              </div>
            </section>
          </section>
        )}

        {section === "quran" && (
          <section className="section-enter">
            <div className="section-heading">
              <div>
                <h2>{t.quran}</h2>
                <p className="muted">{t.quranSubtitle}</p>
              </div>
            </div>
            <div className="quran-layout">
              <article className="quran-reader">
                <div className="reader-toolbar">
                  <button
                    type="button"
                    className="secondary-button"
                    aria-label={t.previousDay}
                    disabled={surahNumber <= 1}
                    onClick={() => selectSurah(surahNumber - 1)}
                  >
                    ›
                  </button>
                  <button type="button" className="tools-chip" onClick={() => setToolsOpen(true)} aria-haspopup="dialog">
                    <span>
                      {isArabic
                        ? QURAN_SURAHS[surahNumber - 1]?.arabicName
                        : QURAN_SURAHS[surahNumber - 1]?.englishName}
                    </span>
                    <small>{reciter.name}</small>
                    <i aria-hidden="true">
                      <svg viewBox="0 0 24 24" width="20" height="20" aria-hidden="true">
                        <path fill="currentColor" d="M4 6h10v2H4zm12 0h4v2h-4zM4 11h4v2H4zm6 0h10v2H10zM4 16h10v2H4zm12 0h4v2h-4zM14 4h2v6h-2zM8 9h2v6H8zm6 5h2v6h-2z" />
                      </svg>
                    </i>
                  </button>
                  <button type="button" className="resume-button" onClick={resumeFromBookmark}>
                    {t.resumeReading}
                  </button>
                  <button
                    type="button"
                    className="secondary-button"
                    aria-label={t.nextDay}
                    disabled={surahNumber >= 114}
                    onClick={() => selectSurah(surahNumber + 1)}
                  >
                    ‹
                  </button>
                </div>

                {loadingSurah ? (
                  <div className="quran-loading">{t.loadingQuran}</div>
                ) : quranError ? (
                  <div className="quran-loading error-message">{quranError}</div>
                ) : (
                  surah && (
                    <QuranReaderView
                      surahNumber={surahNumber}
                      surah={surah}
                      fontSize={fontSize}
                      isArabic={isArabic}
                      idPrefix="yaqeen-ayah"
                      onBookmark={(ayah) => saveBookmark(surahNumber, ayah)}
                      onPlay={() => void playSurah()}
                    />
                  )
                )}
              </article>
            </div>

            <QuranToolsSheet
              open={toolsOpen}
              onClose={() => setToolsOpen(false)}
              isArabic={isArabic}
              surahNumber={surahNumber}
              onSurah={selectSurah}
              reciterId={reciterId}
              onReciter={setReciterId}
              fontSize={fontSize}
              onFontSize={setFontSize}
              downloaded={downloaded}
              onDownload={() => void downloadSurahAudio()}
            />
            <audio
              ref={audioRef}
              preload="metadata"
              onEnded={() => setPlaying(false)}
              onPlay={() => setPlaying(true)}
              onPause={() => setPlaying(false)}
            />
            <button
              type="button"
              className={`audio-fab ${playing ? "playing" : ""}`}
              aria-label={playing ? t.pause : t.play}
              title={playing ? t.pause : t.play}
              onClick={() => (playing ? audioRef.current?.pause() : void playSurah())}
            >
              <svg viewBox="0 0 24 24" aria-hidden="true">
                <path d={playing ? "M7 5h4v14H7zM13 5h4v14h-4z" : "M8 5v14l11-7z"} />
              </svg>
            </button>
          </section>
        )}

        {section === "settings" && (
          <section className="prayer-settings-card section-enter">
            <div className="theme-settings-box">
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

            <div className="theme-settings-box">
              <div className="theme-settings-copy">
                <h2>{t.cityLabel}</h2>
                <p className="muted">{t.citySubtitle}</p>
              </div>
              <select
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

            <h2>{t.prayerSettings}</h2>
            <label className="setting-row">
              <span>{t.enableAdhan}</span>
              <input
                type="checkbox"
                checked={alerts.enabled}
                onChange={(event) => persistAlerts({ ...alerts, enabled: event.target.checked })}
              />
            </label>
            <label className="setting-row">
              <span>{t.enableNotifications}</span>
              <button type="button" className="secondary-button" onClick={() => void enableNotifications()}>
                {alerts.notifications ? t.active : t.enableNotifications}
              </button>
            </label>
            <label className="setting-row">
              <span>{t.chooseMuezzin}</span>
              <div className="setting-row-group">
                <select
                  value={alerts.voice}
                  onChange={(event) => persistAlerts({ ...alerts, voice: event.target.value })}
                >
                  <option value="haram">{t.voiceHaram}</option>
                  <option value="nabawi">{t.voiceNabawi}</option>
                  <option value="aqsa">{t.voiceAqsa}</option>
                  <option value="basit">{t.voiceBasit}</option>
                </select>
                <button type="button" className="secondary-button" onClick={() => void previewAlertSound()}>
                  {t.previewSound}
                </button>
              </div>
            </label>
            <p className="muted">{t.browserAudioNotice}</p>
            <div className="settings-bulk">
              <button
                type="button"
                className="secondary-button"
                onClick={() =>
                  persistAlerts({
                    ...alerts,
                    prayers: Object.fromEntries(ALERT_PRAYERS.map((prayer) => [prayer, true])),
                  })
                }
              >
                {t.prayerToggleAll}
              </button>
              <button
                type="button"
                className="secondary-button"
                onClick={() =>
                  persistAlerts({
                    ...alerts,
                    prayers: Object.fromEntries(ALERT_PRAYERS.map((prayer) => [prayer, false])),
                  })
                }
              >
                {t.prayerToggleNone}
              </button>
            </div>
            {ALERT_PRAYERS.map((prayer) => (
              <label className="setting-row" key={prayer}>
                <span>{labels[prayer]}</span>
                <input
                  type="checkbox"
                  checked={alerts.prayers[prayer] ?? true}
                  onChange={(event) =>
                    persistAlerts({
                      ...alerts,
                      prayers: { ...alerts.prayers, [prayer]: event.target.checked },
                    })
                  }
                />
              </label>
            ))}
          </section>
        )}
      </section>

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
              <input type="date" value={dateInput} onChange={(event) => setDateInput(event.target.value)} />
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

      <footer className="public-footer">
        <Image src="/logo.png" width={40} height={40} alt={t.title} className="app-icon-rounded" />
        <div>
          <strong>{t.title}</strong>
          <small>{t.footerNote}</small>
        </div>
      </footer>
    </main>
  );
}
