"use client";

import { memo, useCallback, useEffect, useMemo, useRef, useState } from "react";
import {
  downloadFullQuranOffline,
  fetchSurah,
  isFullQuranCachedOffline,
  QURAN_AJZA,
  QURAN_SURAHS,
  type QuranAyah,
  type QuranSurah,
} from "./lib/quran";
import { formatAudioDuration, QURAN_RECITERS, quranAudioUrl, resolveReciterForSurah } from "./lib/quran-audio";
import { CardRosetteOrnament } from "./prayer-art";

export type QuranBookmark = { surah: number; ayah: number };

type Props = {
  isArabic: boolean;
  bookmark: QuranBookmark | null;
  initialOpenSurah?: number | null;
  initialOpenAyah?: number | null;
  onSaveBookmark: (surah: number, ayah: number) => void;
  onNotify: (msg: string) => void;
  onOpenKursi?: () => void;
  onCreateShareCard?: (card: { eyebrow: string; text: string; subtitle: string }) => void;
};

const BASMALAH = "بِسْمِ ٱللَّهِ ٱلرَّحْمَـٰنِ ٱلرَّحِيمِ";
const AUDIO_CACHE = "yaqeen-quran-audio-v1";
const FONT_SIZE_KEY = "yaqeen:quran:fontSize";
const PAPER_THEME_KEY = "yaqeen:quran:paper";
type MushafPaperTheme = "emerald" | "sepia";
const arabicDigits = (n: number) => String(n).replace(/\d/g, (d) => "٠١٢٣٤٥٦٧٨٩"[Number(d)]);

const QUICK_QURAN_GEMS = [
  { id: "kursi", labelAr: "آية الكرسي", labelEn: "Ayat al-Kursi", surah: 2, ayah: 255 },
  { id: "kahf", labelAr: "سورة الكهف", labelEn: "Al-Kahf", surah: 18, ayah: 1 },
  { id: "mulk", labelAr: "سورة الملك", labelEn: "Al-Mulk", surah: 67, ayah: 1 },
  { id: "yasin", labelAr: "سورة يس", labelEn: "Ya-Sin", surah: 36, ayah: 1 },
  { id: "baqarah-end", labelAr: "خواتيم البقرة", labelEn: "End of Al-Baqarah", surah: 2, ayah: 285 },
  { id: "waqiah", labelAr: "سورة الواقعة", labelEn: "Al-Waqi'ah", surah: 56, ayah: 1 },
  { id: "rahman", labelAr: "سورة الرحمن", labelEn: "Ar-Rahman", surah: 55, ayah: 1 },
];

function cleanAyahText(surahNumber: number, ayah: number, text: string) {
  const words = text.trim().split(" ");
  return surahNumber !== 1 && ayah === 1 && words[0]?.startsWith("بِسْمِ") && words.length > 4
    ? words.slice(4).join(" ")
    : text;
}

const MushafAyahList = memo(function MushafAyahList({
  ayahs,
  surahNumber,
  fontSize,
  selectedAyah,
  bookmarkedAyah,
  bookmarkedLabel,
  ayahLabel,
  onToggleAyah,
}: {
  ayahs: QuranAyah[];
  surahNumber: number;
  fontSize: number;
  selectedAyah: number | null;
  bookmarkedAyah: number | null;
  bookmarkedLabel: string;
  ayahLabel: string;
  onToggleAyah: (ayahNum: number) => void;
}) {
  return (
    <div className="mushaf" style={{ fontSize: `${fontSize}px` }}>
      {ayahs.map((ayah) => {
        const isBookmarked = bookmarkedAyah === ayah.numberInSurah;
        return (
          <span key={ayah.number}>
            <span
              id={`mushaf-ayah-${ayah.numberInSurah}`}
              className={`mushaf-ayah ${selectedAyah === ayah.numberInSurah ? "selected" : ""} ${isBookmarked ? "bookmarked" : ""}`}
              onClick={() => onToggleAyah(ayah.numberInSurah)}
            >
              {isBookmarked && <span className="inline-bookmark-tag" aria-label={bookmarkedLabel}>🔖</span>}
              {cleanAyahText(surahNumber, ayah.numberInSurah, ayah.text)}
            </span>
            <span className="ayah-end" aria-label={`${ayahLabel} ${ayah.numberInSurah}`}>
              {arabicDigits(ayah.numberInSurah)}
            </span>{" "}
          </span>
        );
      })}
    </div>
  );
});

export const QuranSection = memo(function QuranSection({ isArabic, bookmark, initialOpenSurah, initialOpenAyah, onSaveBookmark, onNotify, onOpenKursi, onCreateShareCard }: Props) {
  const [view, setView] = useState<"index" | "reader">(initialOpenSurah ? "reader" : "index");
  const [indexTab, setIndexTab] = useState<"surah" | "juz">("surah");
  const [searchOpen, setSearchOpen] = useState(false);
  const [query, setQuery] = useState("");
  const [surahNumber, setSurahNumber] = useState(initialOpenSurah ?? bookmark?.surah ?? 1);
  const [scrollToAyah, setScrollToAyah] = useState<number | null>(initialOpenAyah ?? null);
  const [surah, setSurah] = useState<QuranSurah | null>(null);
  const [loading, setLoading] = useState(false);
  const [loadError, setLoadError] = useState("");
  const [fontSize, setFontSize] = useState(19);
  const [paperTheme, setPaperTheme] = useState<MushafPaperTheme>("emerald");
  const [fullQuranSaved, setFullQuranSaved] = useState<boolean>(false);
  const [savingFullQuran, setSavingFullQuran] = useState<boolean>(false);
  const [focusMode, setFocusMode] = useState(false);
  const [selectedAyah, setSelectedAyah] = useState<number | null>(null);
  const [actionDone, setActionDone] = useState("");

  // Full-Surah Audio Player state
  const [reciterId, setReciterId] = useState("afs");
  const [audioSurahNumber, setAudioSurahNumber] = useState<number | null>(null);
  const [playing, setPlaying] = useState(false);
  const [currentTime, setCurrentTime] = useState(0);
  const [duration, setDuration] = useState(0);
  const [downloaded, setDownloaded] = useState(false);
  const audioRef = useRef<HTMLAudioElement>(null);
  const lastReportedSecRef = useRef(-1);

  const handleToggleAyah = useCallback((ayahNum: number) => {
    setSelectedAyah((prev) => (prev === ayahNum ? null : ayahNum));
  }, []);

  const reciter = QURAN_RECITERS.find((item) => item.id === reciterId) ?? QURAN_RECITERS[0];
  const activeAudioSurah = audioSurahNumber ?? surahNumber;
  const activeAudioUrl = useMemo(() => quranAudioUrl(reciter, activeAudioSurah), [reciter, activeAudioSurah]);
  const activeSurahMeta = QURAN_SURAHS[surahNumber - 1];
  const audioSurahMeta = QURAN_SURAHS[activeAudioSurah - 1];

  useEffect(() => {
    try {
      const saved = Number(localStorage.getItem(FONT_SIZE_KEY));
      if (Number.isFinite(saved) && saved >= 15 && saved <= 34) {
        setFontSize(saved);
      }
      const savedPaper = localStorage.getItem(PAPER_THEME_KEY);
      if (savedPaper === "emerald" || savedPaper === "sepia") {
        setPaperTheme(savedPaper);
      } else {
        setPaperTheme("emerald");
      }
    } catch {
      // Ignore storage errors.
    }
    let cancelled = false;
    void isFullQuranCachedOffline().then((cached) => {
      if (cancelled) return;
      setFullQuranSaved(cached);
      if (!cached && navigator.onLine) {
        setSavingFullQuran(true);
        void downloadFullQuranOffline()
          .then((ok) => {
            if (!cancelled && ok) setFullQuranSaved(true);
          })
          .finally(() => {
            if (!cancelled) setSavingFullQuran(false);
          });
      }
    });
    return () => {
      cancelled = true;
    };
  }, []);

  async function handleSaveFullQuran() {
    if (savingFullQuran || fullQuranSaved) return;
    setSavingFullQuran(true);
    const ok = await downloadFullQuranOffline();
    setSavingFullQuran(false);
    if (ok) {
      setFullQuranSaved(true);
      onNotify(isArabic ? "تم حفظ القرآن كاملاً (114 سورة) بدون إنترنت ✓" : "Full Quran (114 surahs) saved offline ✓");
    } else {
      onNotify(isArabic ? "تعذر حفظ المصحف الآن — تحقق من الإنترنت" : "Unable to save Quran right now");
    }
  }

  function updatePaperTheme(next: MushafPaperTheme) {
    setPaperTheme(next);
    try {
      localStorage.setItem(PAPER_THEME_KEY, next);
    } catch {}
  }

  function updateFontSize(next: number) {
    const clamped = Math.max(15, Math.min(34, next));
    setFontSize(clamped);
    try {
      localStorage.setItem(FONT_SIZE_KEY, String(clamped));
    } catch {
      // Ignore storage errors.
    }
  }

  useEffect(() => {
    if (initialOpenSurah) {
      setSurahNumber(initialOpenSurah);
      if (initialOpenAyah) {
        setScrollToAyah(initialOpenAyah);
      }
      setView("reader");
    }
  }, [initialOpenSurah, initialOpenAyah]);

  useEffect(() => {
    if (view !== "reader") return;
    let active = true;
    setLoading(true);
    setLoadError("");
    setSelectedAyah(scrollToAyah ?? null);
    void fetchSurah(surahNumber)
      .then((data) => {
        if (!active) return;
        setSurah(data);
        if (scrollToAyah && scrollToAyah > 1) {
          const targetNum = scrollToAyah;
          const targetId = `mushaf-ayah-${targetNum}`;
          setSelectedAyah(targetNum);
          window.setTimeout(() => {
            document.getElementById(targetId)?.scrollIntoView({ behavior: "smooth", block: "center" });
          }, 320);
          setScrollToAyah(null);
        } else {
          if (scrollToAyah === 1) setScrollToAyah(null);
          window.requestAnimationFrame(() => {
            window.scrollTo({ top: 0, left: 0, behavior: "auto" });
          });
        }
      })
      .catch((error: unknown) => {
        if (active) setLoadError(error instanceof Error ? error.message : "تعذر تحميل السورة");
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, [view, surahNumber, scrollToAyah]);

  useEffect(() => {
    if (typeof caches === "undefined") {
      setDownloaded(false);
      return;
    }
    void caches
      .open(AUDIO_CACHE)
      .then((cache) => cache.match(activeAudioUrl))
      .then((hit) => setDownloaded(Boolean(hit)))
      .catch(() => setDownloaded(false));
  }, [activeAudioUrl]);

  useEffect(() => {
    const audio = audioRef.current;
    if (!audio || audioSurahNumber === null) return;
    const targetSrc = quranAudioUrl(reciter, audioSurahNumber);
    if (audio.src !== targetSrc) {
      audio.src = targetSrc;
      audio.load();
    }
    if (playing) {
      void audio.play().catch(() => {
        setPlaying(false);
      });
    }
  }, [audioSurahNumber, reciter, playing]);

  function openSurahForReading(num: number, targetAyah?: number) {
    setSurahNumber(num);
    setScrollToAyah(targetAyah ?? null);
    setView("reader");
    if (!targetAyah || targetAyah <= 1) {
      window.scrollTo({ top: 0, left: 0, behavior: "auto" });
      window.requestAnimationFrame(() => {
        window.scrollTo({ top: 0, left: 0, behavior: "auto" });
      });
    }
  }

  function startSurahAudio(num: number) {
    const audio = audioRef.current;
    if (audioSurahNumber === num && playing && audio) {
      audio.pause();
      setPlaying(false);
      return;
    }
    setAudioSurahNumber(num);
    lastReportedSecRef.current = 0;
    setCurrentTime(0);
    setPlaying(true);
    const resolved = resolveReciterForSurah(reciter, num);
    if (resolved.fellBack) {
      onNotify(
        isArabic
          ? `هذه السورة غير مسجّلة بصوت ${reciter.name} حالياً — تم تشغيلها بصوت ${resolved.reciter.name}`
          : `Surah unavailable for ${reciter.name} — playing ${resolved.reciter.name}`,
      );
    }
    if (audio) {
      const nextUrl = quranAudioUrl(reciter, num);
      if (audio.src !== nextUrl) {
        audio.src = nextUrl;
        audio.load();
      }
      void audio.play().catch(() => {
        setPlaying(false);
        onNotify(isArabic ? "تعذر تشغيل التلاوة حالياً" : "Could not play audio right now");
      });
    }
  }

  async function downloadCurrentSurahAudio() {
    try {
      const response = await fetch(activeAudioUrl, { mode: "cors" });
      if (!response.ok) throw new Error("Audio download failed");
      await (await caches.open(AUDIO_CACHE)).put(activeAudioUrl, response.clone());
      setDownloaded(true);
      onNotify(isArabic ? "تم حفظ السورة للاستماع دون إنترنت ✓" : "Surah saved for offline listening ✓");
    } catch {
      onNotify(isArabic ? "تعذر تنزيل الصوت؛ تحقق من الاتصال" : "Could not download audio");
    }
  }

  const needle = query.trim().toLowerCase();
  const filteredSurahs = useMemo(
    () =>
      needle
        ? QURAN_SURAHS.filter((item) =>
            `${item.number} ${item.arabicName} ${item.englishName}`.toLowerCase().includes(needle),
          )
        : QURAN_SURAHS,
    [needle],
  );
  const filteredAjza = useMemo(
    () =>
      needle
        ? QURAN_AJZA.filter((item) =>
            `${item.number} ${item.nameAr} ${item.nameEn} ${QURAN_SURAHS[item.surahNumber - 1]?.arabicName ?? ""}`
              .toLowerCase()
              .includes(needle),
          )
        : QURAN_AJZA,
    [needle],
  );

  const L = isArabic
    ? {
        indexTitle: "الفهرس",
        surahTab: "سورة",
        juzTab: "أجزاء",
        searchPlaceholder: "ابحث باسم السورة أو رقمها…",
        page: "صفحة",
        meccan: "مكية",
        medinan: "مدنية",
        ayahsWord: "آياتها",
        surahPrefix: "سورة",
        read: "قراءة",
        listen: "استماع",
        reciterLabel: "القارئ",
        resume: "العودة للعلامة المحفوظة",
        ayahLabel: "الآية",
        backIndex: "الفهرس",
        loading: "جارٍ تحميل المصحف الشريف…",
        bookmarkHere: "وضع علامة هنا",
        bookmarked: "تم حفظ العلامة ✓",
        copy: "نسخ",
        share: "مشاركة",
        ok: "تم ✓",
        download: "حفظ دون إنترنت",
        savedOffline: "محفوظة ✓",
        prevSurah: "السورة السابقة",
        nextSurah: "السورة التالية",
      }
    : {
        indexTitle: "Index",
        surahTab: "Surahs",
        juzTab: "Ajza",
        searchPlaceholder: "Search surah by name or number…",
        page: "Page",
        meccan: "Meccan",
        medinan: "Medinan",
        ayahsWord: "Ayahs",
        surahPrefix: "Surah",
        read: "Read",
        listen: "Listen",
        reciterLabel: "Reciter",
        resume: "Resume saved bookmark",
        ayahLabel: "Ayah",
        backIndex: "Index",
        loading: "Loading the Noble Quran…",
        bookmarkHere: "Bookmark here",
        bookmarked: "Bookmarked ✓",
        copy: "Copy",
        share: "Share",
        ok: "Done ✓",
        download: "Save offline",
        savedOffline: "Saved ✓",
        prevSurah: "Previous Surah",
        nextSurah: "Next Surah",
      };

  const currentSelectedAyahObj = surah?.ayahs.find((a) => a.numberInSurah === selectedAyah);
  const selectedAyahText = currentSelectedAyahObj
    ? `${cleanAyahText(surahNumber, currentSelectedAyahObj.numberInSurah, currentSelectedAyahObj.text)} ﴿${arabicDigits(currentSelectedAyahObj.numberInSurah)}﴾ — ${L.surahPrefix} ${activeSurahMeta?.arabicName}`
    : "";

  function flashDone(key: string) {
    setActionDone(key);
    window.setTimeout(() => setActionDone(""), 1500);
  }

  const bookmarkedMeta = bookmark ? QURAN_SURAHS[bookmark.surah - 1] : null;

  return (
    <section className="quran-hub section-enter">
      {/* Global Reciter + Audio Player Bar */}
      <div className="quran-audio-dock ornament-surface">
        <CardRosetteOrnament position="corner-end" size={138} />
        <div className="quran-audio-top">
          <button
            type="button"
            className={`quran-play-circle ${playing ? "playing" : ""}`}
            aria-label={playing ? "إيقاف" : L.listen}
            onClick={() => startSurahAudio(activeAudioSurah)}
          >
            <svg viewBox="0 0 24 24" width="20" height="20" fill="currentColor" aria-hidden="true">
              <path d={playing ? "M7 5h4v14H7zM13 5h4v14h-4z" : "M8 5v14l11-7z"} />
            </svg>
          </button>
          <div className="quran-audio-info">
            <strong>
              {isArabic
                ? `${L.surahPrefix} ${audioSurahMeta?.arabicName}`
                : audioSurahMeta?.englishName}
            </strong>
            <select
              id="quran-reciter-select"
              name="reciter"
              aria-label={L.reciterLabel}
              value={reciterId}
              onChange={(event) => setReciterId(event.target.value)}
            >
              {QURAN_RECITERS.map((r) => (
                <option key={r.id} value={r.id}>{r.name}</option>
              ))}
            </select>
          </div>
          <button
            type="button"
            className="secondary-button quran-offline-btn"
            onClick={() => void downloadCurrentSurahAudio()}
          >
            {downloaded ? L.savedOffline : L.download}
          </button>
        </div>

        {audioSurahNumber !== null && (
          <div className="quran-audio-progress">
            <span>{formatAudioDuration(currentTime)}</span>
            <input
              type="range"
              min={0}
              max={duration || 100}
              value={currentTime}
              onChange={(event) => {
                const val = Number(event.target.value);
                if (audioRef.current) audioRef.current.currentTime = val;
                lastReportedSecRef.current = Math.floor(val);
                setCurrentTime(val);
              }}
              aria-label="موضع التلاوة"
            />
            <span>{formatAudioDuration(duration)}</span>
          </div>
        )}
      </div>

      <audio
        ref={audioRef}
        preload="metadata"
        onTimeUpdate={(event) => {
          const sec = Math.floor(event.currentTarget.currentTime);
          if (sec !== lastReportedSecRef.current) {
            lastReportedSecRef.current = sec;
            setCurrentTime(sec);
          }
        }}
        onLoadedMetadata={(event) => setDuration(event.currentTarget.duration || 0)}
        onPlay={() => setPlaying(true)}
        onPause={() => setPlaying(false)}
        onEnded={() => setPlaying(false)}
      />

      {view === "index" ? (
        <div className="quran-index-view">
          <div className="quran-index-header">
            <h2>{L.indexTitle}</h2>
            <div className="quran-index-tools">
              <button
                type="button"
                className={`icon-button ${searchOpen ? "active" : ""}`}
                aria-label={L.searchPlaceholder}
                onClick={() => setSearchOpen((v) => !v)}
              >
                <svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" strokeWidth="2">
                  <circle cx="11" cy="11" r="7" />
                  <path d="m20 20-3.5-3.5" />
                </svg>
              </button>
            </div>
          </div>

          {searchOpen && (
            <input
              id="quran-index-search"
              name="surahSearch"
              className="surah-search quran-index-search"
              value={query}
              onChange={(event) => setQuery(event.target.value)}
              placeholder={L.searchPlaceholder}
              autoFocus
            />
          )}

          {bookmark && bookmarkedMeta && (
            <button
              type="button"
              className="bookmark-resume-banner"
              onClick={() => openSurahForReading(bookmark.surah, bookmark.ayah)}
            >
              <span className="bookmark-ribbon-icon" aria-hidden="true">🔖</span>
              <div>
                <strong>{L.resume}</strong>
                <small>
                  {isArabic
                    ? `${L.surahPrefix} ${bookmarkedMeta.arabicName} · ${L.ayahLabel} ${arabicDigits(bookmark.ayah)}`
                    : `${bookmarkedMeta.englishName} · ${L.ayahLabel} ${bookmark.ayah}`}
                </small>
              </div>
              <span className="banner-arrow" aria-hidden="true">{isArabic ? "‹" : "›"}</span>
            </button>
          )}

          {/* Offline Full Quran Status Bar */}
          <button
            type="button"
            onClick={() => void handleSaveFullQuran()}
            disabled={savingFullQuran || fullQuranSaved}
            style={{
              width: "100%",
              display: "flex",
              alignItems: "center",
              justifyContent: "center",
              gap: 8,
              padding: "8px 12px",
              borderRadius: 12,
              border: `1px solid ${fullQuranSaved ? "rgba(60, 216, 156, 0.45)" : "var(--gold-soft)"}`,
              background: fullQuranSaved ? "rgba(60, 216, 156, 0.12)" : "var(--gold-bg)",
              color: fullQuranSaved ? "#3cd89c" : "var(--gold)",
              fontSize: 12,
              fontWeight: 700,
              cursor: fullQuranSaved ? "default" : "pointer",
            }}
          >
            {savingFullQuran
              ? isArabic ? "⏳ جارٍ حفظ القرآن كاملاً بدون نت…" : "⏳ Saving full Quran offline…"
              : fullQuranSaved
                ? isArabic ? "✓ القرآن الكريم كاملاً محفوظ بدون إنترنت (114 سورة)" : "✓ Full Quran saved offline (114 surahs)"
                : isArabic ? "📥 اضغط لحفظ القرآن كاملاً بدون إنترنت" : "📥 Tap to save full Quran offline"}
          </button>

          {/* 1-Tap Daily Quran Gems (Ayat al-Kursi, Al-Kahf, Al-Mulk, Ya-Sin...) */}
          <div className="quran-gems-strip" aria-label={isArabic ? "سور وآيات مختارة" : "Quick Quran Gems"}>
            {QUICK_QURAN_GEMS.map((gem) => (
              <button
                type="button"
                key={gem.id}
                className="quran-gem-pill"
                onClick={() => {
                  if (gem.id === "kursi" && onOpenKursi) {
                    onOpenKursi();
                    return;
                  }
                  openSurahForReading(gem.surah, gem.ayah);
                }}
              >
                {isArabic ? gem.labelAr : gem.labelEn}
              </button>
            ))}
          </div>

          <div className="index-segmented" role="tablist">
            <button
              type="button"
              role="tab"
              aria-selected={indexTab === "surah"}
              className={indexTab === "surah" ? "active" : ""}
              onClick={() => setIndexTab("surah")}
            >
              {L.surahTab}
            </button>
            <button
              type="button"
              role="tab"
              aria-selected={indexTab === "juz"}
              className={indexTab === "juz" ? "active" : ""}
              onClick={() => setIndexTab("juz")}
            >
              {L.juzTab}
            </button>
          </div>

          {indexTab === "surah" ? (
            <div className="surah-index-list">
              {filteredSurahs.map((item) => {
                const isThisPlaying = audioSurahNumber === item.number && playing;
                const isBookmarkedSurah = bookmark?.surah === item.number;
                return (
                  <article className={`surah-index-row ${isBookmarkedSurah ? "has-bookmark" : ""}`} key={item.number}>
                    <button
                      type="button"
                      className="surah-index-main"
                      onClick={() => openSurahForReading(item.number)}
                    >
                      <div className="surah-row-title-block">
                        <strong>
                          {isArabic
                            ? `${arabicDigits(item.number)} - ${L.surahPrefix} ${item.arabicName}`
                            : `${item.number}. ${item.englishName}`}
                          {isBookmarkedSurah && <span className="mini-bookmark-dot" title={L.resume}>🔖</span>}
                        </strong>
                        <small>
                          <span className="revelation-dot" aria-hidden="true">۞</span>
                          {item.revelationType === "Meccan" ? L.meccan : L.medinan} - {L.ayahsWord}{" "}
                          {isArabic ? arabicDigits(item.ayahCount) : item.ayahCount}
                        </small>
                      </div>
                      <span className="surah-row-page">
                        {L.page} {isArabic ? arabicDigits(item.startPage) : item.startPage}
                      </span>
                    </button>
                    <button
                      type="button"
                      className={`row-listen-btn ${isThisPlaying ? "playing" : ""}`}
                      aria-label={`${L.listen} ${item.arabicName}`}
                      title={L.listen}
                      onClick={() => startSurahAudio(item.number)}
                    >
                      <svg viewBox="0 0 24 24" width="16" height="16" fill="currentColor" aria-hidden="true">
                        <path d={isThisPlaying ? "M7 5h4v14H7zM13 5h4v14h-4z" : "M8 5v14l11-7z"} />
                      </svg>
                    </button>
                  </article>
                );
              })}
            </div>
          ) : (
            <div className="surah-index-list">
              {filteredAjza.map((juz) => {
                const startSurah = QURAN_SURAHS[juz.surahNumber - 1];
                return (
                  <article className="surah-index-row" key={juz.number}>
                    <button
                      type="button"
                      className="surah-index-main"
                      onClick={() => openSurahForReading(juz.surahNumber, juz.ayahNumber)}
                    >
                      <div className="surah-row-title-block">
                        <strong>{isArabic ? `${arabicDigits(juz.number)} - ${juz.nameAr}` : juz.nameEn}</strong>
                        <small>
                          <span className="revelation-dot" aria-hidden="true">❖</span>
                          {isArabic
                            ? `${L.surahPrefix} ${startSurah?.arabicName} · ${L.ayahLabel} ${arabicDigits(juz.ayahNumber)}`
                            : `${startSurah?.englishName} · ${L.ayahLabel} ${juz.ayahNumber}`}
                        </small>
                      </div>
                      <span className="surah-row-page">
                        {L.page} {isArabic ? arabicDigits(juz.startPage) : juz.startPage}
                      </span>
                    </button>
                  </article>
                );
              })}
            </div>
          )}
        </div>
      ) : (
        <div className={`mushaf-reader-shell ${focusMode ? "focus-reading" : ""}`}>
          <div className="mushaf-toolbar-card">
            <div className="mushaf-toolbar-row">
              <button type="button" className="secondary-button mushaf-ctrl-btn" onClick={() => { setFocusMode(false); setView("index"); }}>
                {isArabic ? `→ ${L.backIndex}` : `← ${L.backIndex}`}
              </button>
              <div className="mushaf-font-pills">
                <button type="button" aria-label="تصغير الخط" onClick={() => updateFontSize(fontSize - 2)}>A−</button>
                <span>{fontSize}</span>
                <button type="button" aria-label="تكبير الخط" onClick={() => updateFontSize(fontSize + 2)}>A+</button>
              </div>
            </div>

            <div className="mushaf-toolbar-actions">
              <button
                type="button"
                className={`secondary-button mushaf-ctrl-btn ${focusMode ? "active-focus-btn" : ""}`}
                onClick={() => setFocusMode((v) => !v)}
              >
                {focusMode
                  ? isArabic ? "إنهاء القراءة الهادئة" : "Exit Focus"
                  : isArabic ? "قراءة هادئة" : "Focus"}
              </button>
              <button
                type="button"
                className="secondary-button mushaf-ctrl-btn"
                onClick={() => startSurahAudio(surahNumber)}
              >
                {audioSurahNumber === surahNumber && playing
                  ? isArabic ? "❚❚ إيقاف التلاوة" : "❚❚ Pause"
                  : `▶ ${L.listen}`}
              </button>
            </div>

            <div className="mushaf-paper-bar" role="radiogroup" aria-label={isArabic ? "لون خلفية المصحف" : "Mushaf paper tone"}>
              <small>{isArabic ? "لون الخلفية:" : "Paper:"}</small>
              <button
                type="button"
                role="radio"
                aria-checked={paperTheme === "emerald"}
                className={`paper-chip paper-chip-emerald ${paperTheme === "emerald" ? "active" : ""}`}
                onClick={() => updatePaperTheme("emerald")}
              >
                <span className="paper-dot" aria-hidden="true" />
                {isArabic ? "هادئ" : "Calm"}
              </button>
              <button
                type="button"
                role="radio"
                aria-checked={paperTheme === "sepia"}
                className={`paper-chip paper-chip-sepia ${paperTheme === "sepia" ? "active" : ""}`}
                onClick={() => updatePaperTheme("sepia")}
              >
                <span className="paper-dot" aria-hidden="true" />
                {isArabic ? "ورقي كريمي" : "Cream"}
              </button>
            </div>
          </div>

          <article className="mushaf-ornate-frame" data-paper={paperTheme}>
            <span className="ornate-corner tl" aria-hidden="true" />
            <span className="ornate-corner tr" aria-hidden="true" />
            <span className="ornate-corner bl" aria-hidden="true" />
            <span className="ornate-corner br" aria-hidden="true" />

            {loading ? (
              <div className="quran-loading">{L.loading}</div>
            ) : loadError ? (
              <div className="quran-loading error-message">{loadError}</div>
            ) : (
              surah && (
                <div className="mushaf-view">
                  <header className="surah-banner ornate">
                    <div className="banner-badge">
                      <small>{L.ayahsWord}</small>
                      <b>{isArabic ? arabicDigits(activeSurahMeta?.ayahCount ?? 0) : activeSurahMeta?.ayahCount}</b>
                    </div>
                    <div className="surah-banner-center">
                      <h3>{isArabic ? `${L.surahPrefix} ${activeSurahMeta?.arabicName}` : surah.englishName}</h3>
                      <small>
                        {activeSurahMeta?.revelationType === "Meccan" ? L.meccan : L.medinan} · {L.page}{" "}
                        {isArabic ? arabicDigits(activeSurahMeta?.startPage ?? 1) : activeSurahMeta?.startPage}
                      </small>
                    </div>
                    <div className="banner-badge">
                      <small>{L.page}</small>
                      <b>{isArabic ? arabicDigits(activeSurahMeta?.startPage ?? 1) : activeSurahMeta?.startPage}</b>
                    </div>
                  </header>

                  {surahNumber !== 1 && surahNumber !== 9 && <p className="basmallah">{BASMALAH}</p>}

                  <MushafAyahList
                    ayahs={surah.ayahs}
                    surahNumber={surahNumber}
                    fontSize={fontSize}
                    selectedAyah={selectedAyah}
                    bookmarkedAyah={bookmark?.surah === surahNumber ? bookmark.ayah : null}
                    bookmarkedLabel={L.bookmarked}
                    ayahLabel={L.ayahLabel}
                    onToggleAyah={handleToggleAyah}
                  />

                  {currentSelectedAyahObj && (
                    <div className="ayah-actions" role="toolbar">
                      <strong>
                        {L.surahPrefix} {activeSurahMeta?.arabicName} · {L.ayahLabel}{" "}
                        {arabicDigits(currentSelectedAyahObj.numberInSurah)}
                      </strong>
                      <div>
                        <button
                          type="button"
                          onClick={() => {
                            onSaveBookmark(surahNumber, currentSelectedAyahObj.numberInSurah);
                            flashDone("bm");
                            onNotify(L.bookmarked);
                          }}
                        >
                          {actionDone === "bm" ? L.ok : L.bookmarkHere}
                        </button>
                        <button
                          type="button"
                          onClick={() => {
                            void navigator.clipboard
                              .writeText(selectedAyahText)
                              .then(() => flashDone("copy"))
                              .catch(() => {});
                          }}
                        >
                          {actionDone === "copy" ? L.ok : L.copy}
                        </button>
                        <button
                          type="button"
                          onClick={() => {
                            if (onCreateShareCard) {
                              onCreateShareCard({
                                eyebrow: isArabic ? "القرآن الكريم" : "The Noble Quran",
                                text: cleanAyahText(
                                  surahNumber,
                                  currentSelectedAyahObj.numberInSurah,
                                  currentSelectedAyahObj.text,
                                ),
                                subtitle: `${L.surahPrefix} ${activeSurahMeta?.arabicName} · ${L.ayahLabel} ${arabicDigits(currentSelectedAyahObj.numberInSurah)}`,
                              });
                            }
                          }}
                        >
                          {isArabic ? "بطاقة صورة" : "Card"}
                        </button>
                        <button type="button" onClick={() => startSurahAudio(surahNumber)}>
                          {L.listen}
                        </button>
                      </div>
                    </div>
                  )}

                  <div className="mushaf-nav-footer">
                    <button
                      type="button"
                      className="secondary-button"
                      disabled={surahNumber <= 1}
                      onClick={() => openSurahForReading(surahNumber - 1)}
                    >
                      {L.prevSurah}
                    </button>
                    <button
                      type="button"
                      className="secondary-button"
                      disabled={surahNumber >= 114}
                      onClick={() => openSurahForReading(surahNumber + 1)}
                    >
                      {L.nextSurah}
                    </button>
                  </div>
                </div>
              )
            )}
          </article>
        </div>
      )}
    </section>
  );
});
