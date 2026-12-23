"use client";

import { memo, useEffect, useRef, useState } from "react";

export const AYAT_AL_KURSI_TEXT =
  "ٱللَّهُ لَآ إِلَـٰهَ إِلَّا هُوَ ٱلْحَىُّ ٱلْقَيُّومُ ۚ لَا تَأْخُذُهُۥ سِنَةٌۭ وَلَا نَوْمٌۭ ۚ لَّهُۥ مَا فِى ٱلسَّمَـٰوَٰتِ وَمَا فِى ٱلْأَرْضِ ۗ مَن ذَا ٱلَّذِى يَشْفَعُ عِندَهُۥٓ إِلَّا بِإِذْنِهِۦ ۚ يَعْلَمُ مَا بَيْنَ أَيْدِيهِمْ وَمَا خَلْفَهُمْ ۖ وَلَا يُحِيطُونَ بِشَىْءٍۢ مِّنْ عِلْمِهِۦٓ إِلَّا بِمَا شَآءَ ۚ وَسِعَ كُرْسِيُّهُ ٱلسَّمَـٰوَٰتِ وَٱلْأَرْضَ ۖ وَلَا يَـُٔودُهُۥ حِفْظُهُمَا ۚ وَهُوَ ٱلْعَلِىُّ ٱلْعَظِيمُ";

const AYAH_AUDIO_URL = "https://cdn.islamic.network/quran/audio/128/ar.alafasy/262.mp3";

function CornerFlourish({ className }: { className: string }) {
  return (
    <svg
      className={`kursi-corner ${className}`}
      viewBox="0 0 36 36"
      width="28"
      height="28"
      fill="none"
      aria-hidden="true"
    >
      <path d="M2 34V10C2 5.6 5.6 2 10 2H34" stroke="currentColor" strokeWidth="1.4" strokeOpacity="0.9" />
      <path d="M6 30V12C6 8.7 8.7 6 12 6H30" stroke="currentColor" strokeWidth="0.9" strokeOpacity="0.55" />
      <path d="M2 14L14 2" stroke="currentColor" strokeWidth="1" strokeOpacity="0.65" />
      <circle cx="9.5" cy="9.5" r="2.2" fill="currentColor" fillOpacity="0.85" />
      <circle cx="17" cy="6" r="1.2" fill="currentColor" fillOpacity="0.6" />
      <circle cx="6" cy="17" r="1.2" fill="currentColor" fillOpacity="0.6" />
    </svg>
  );
}

type Props = {
  open: boolean;
  isArabic: boolean;
  onClose: () => void;
  onOpenInSurah?: () => void;
  onCreateShareCard?: (card: { eyebrow: string; text: string; subtitle: string }) => void;
  onNotify?: (msg: string) => void;
};

export const AyatKursiModal = memo(function AyatKursiModal({
  open,
  isArabic,
  onClose,
  onOpenInSurah,
  onCreateShareCard,
  onNotify,
}: Props) {
  const [fontSize, setFontSize] = useState(18.5);
  const [playing, setPlaying] = useState(false);
  const [copied, setCopied] = useState(false);
  const audioRef = useRef<HTMLAudioElement | null>(null);

  useEffect(() => {
    if (!open && audioRef.current) {
      audioRef.current.pause();
      audioRef.current.currentTime = 0;
      setPlaying(false);
    }
  }, [open]);

  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") onClose();
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [open, onClose]);

  if (!open) return null;

  function toggleListen() {
    if (audioRef.current && playing) {
      audioRef.current.pause();
      setPlaying(false);
      return;
    }
    let target = audioRef.current;
    if (!target) {
      target = new Audio(AYAH_AUDIO_URL);
      target.onended = () => setPlaying(false);
      target.onerror = () => {
        setPlaying(false);
        onNotify?.(isArabic ? "تعذر تشغيل التلاوة الآن" : "Audio unavailable right now");
      };
      audioRef.current = target;
    }
    setPlaying(true);
    void target.play().catch(() => {
      setPlaying(false);
      onNotify?.(isArabic ? "تعذر تشغيل التلاوة الآن" : "Audio unavailable right now");
    });
  }

  async function copyAyah() {
    try {
      await navigator.clipboard.writeText(`${AYAT_AL_KURSI_TEXT} ﴿٢٥٥﴾ — سورة البقرة`);
      setCopied(true);
      onNotify?.(isArabic ? "تم نسخ آية الكرسي ✓" : "Ayat al-Kursi copied ✓");
      window.setTimeout(() => setCopied(false), 1600);
    } catch {}
  }

  return (
    <div className="modal-backdrop kursi-backdrop" role="presentation" onClick={onClose}>
      <section
        className="student-form kursi-modal"
        role="dialog"
        aria-modal="true"
        aria-labelledby="kursi-modal-title"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Single-row compact header */}
        <div className="kursi-modal-head">
          <div className="kursi-title-badge">
            <span className="kursi-emblem" aria-hidden="true">۞</span>
            <div>
              <h2 id="kursi-modal-title">{isArabic ? "آية الكرسي" : "Ayat al-Kursi"}</h2>
              <small>{isArabic ? "سورة البقرة • الآية ٢٥٥" : "Surah Al-Baqarah • Ayah 255"}</small>
            </div>
          </div>
          <div className="kursi-head-tools">
            <div className="kursi-font-pills">
              <button
                type="button"
                aria-label={isArabic ? "تصغير الخط" : "Smaller font"}
                onClick={() => setFontSize((s) => Math.max(15, Number((s - 1.5).toFixed(1))))}
              >
                −A
              </button>
              <button
                type="button"
                aria-label={isArabic ? "تكبير الخط" : "Larger font"}
                onClick={() => setFontSize((s) => Math.min(27, Number((s + 1.5).toFixed(1))))}
              >
                +A
              </button>
            </div>
            <button
              type="button"
              className="kursi-close-btn"
              aria-label={isArabic ? "إغلاق" : "Close"}
              onClick={onClose}
            >
              ✕
            </button>
          </div>
        </div>

        {/* Royal Illuminated Manuscript Frame — displays full Ayah with zero scrolling */}
        <div className="kursi-frame">
          <div className="kursi-frame-inner">
            <CornerFlourish className="tl" />
            <CornerFlourish className="tr" />
            <CornerFlourish className="bl" />
            <CornerFlourish className="br" />

            <div className="kursi-crest" aria-hidden="true">
              <span className="kursi-crest-line" />
              <span className="kursi-crest-pill">
                {isArabic ? "۞ أعظم آية في كتاب الله ۞" : "۞ Greatest Ayah in the Quran ۞"}
              </span>
              <span className="kursi-crest-line" />
            </div>

            <p className="kursi-ayah-text" style={{ fontSize: `${fontSize}px` }}>
              {AYAT_AL_KURSI_TEXT}{" "}
              <span className="kursi-ayah-num" aria-label={isArabic ? "الآية 255" : "Ayah 255"}>
                ﴿٢٥٥﴾
              </span>
            </p>

            <div className="kursi-bottom-ornament" aria-hidden="true">
              <span className="kursi-crest-line" />
              <span className="kursi-diamond">✦</span>
              <span className="kursi-crest-line" />
            </div>

            <p className="kursi-virtue-inline">
              {isArabic
                ? "من قرأها دبر كل صلاة مكتوبة لم يمنعه من دخول الجنة إلا أن يموت، وحفظٌ من كل سوء."
                : "Protection and serenity in the morning, evening, and after every obligatory prayer."}
            </p>
          </div>
        </div>

        {/* Compact 2×2 action grid */}
        <div className="kursi-actions">
          <button type="button" className="primary-button kursi-btn-primary" onClick={toggleListen}>
            {playing ? (isArabic ? "❚❚ إيقاف" : "❚❚ Pause") : (isArabic ? "▶ استماع للتلاوة" : "▶ Listen")}
          </button>
          <button type="button" className="secondary-button" onClick={() => void copyAyah()}>
            {copied ? (isArabic ? "تم النسخ ✓" : "Copied ✓") : (isArabic ? "نسخ الآية" : "Copy")}
          </button>
          {onCreateShareCard && (
            <button
              type="button"
              className="secondary-button"
              onClick={() => {
                onClose();
                onCreateShareCard({
                  eyebrow: isArabic ? "آية الكرسي" : "Ayat al-Kursi",
                  text: AYAT_AL_KURSI_TEXT,
                  subtitle: isArabic ? "سورة البقرة · الآية ٢٥٥" : "Surah Al-Baqarah · Ayah 255",
                });
              }}
            >
              {isArabic ? "بطاقة صورة" : "Image Card"}
            </button>
          )}
          {onOpenInSurah && (
            <button
              type="button"
              className="secondary-button"
              onClick={() => {
                onClose();
                onOpenInSurah();
              }}
            >
              {isArabic ? "سورة البقرة" : "Open Surah"}
            </button>
          )}
        </div>
      </section>
    </div>
  );
});
