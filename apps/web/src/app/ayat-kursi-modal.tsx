"use client";

import { memo, useEffect, useState } from "react";
import { CardRosetteOrnament } from "./prayer-art";

export const AYAT_AL_KURSI_TEXT =
  "ٱللَّهُ لَآ إِلَـٰهَ إِلَّا هُوَ ٱلْحَىُّ ٱلْقَيُّومُ ۚ لَا تَأْخُذُهُۥ سِنَةٌۭ وَلَا نَوْمٌۭ ۚ لَّهُۥ مَا فِى ٱلسَّمَـٰوَٰتِ وَمَا فِى ٱلْأَرْضِ ۗ مَن ذَا ٱلَّذِى يَشْفَعُ عِندَهُۥٓ إِلَّا بِإِذْنِهِۦ ۚ يَعْلَمُ مَا بَيْنَ أَيْدِيهِمْ وَمَا خَلْفَهُمْ ۖ وَلَا يُحِيطُونَ بِشَىْءٍۢ مِّنْ عِلْمِهِۦٓ إِلَّا بِمَا شَآءَ ۚ وَسِعَ كُرْسِيُّهُ ٱلسَّمَـٰوَٰتِ وَٱلْأَرْضَ ۖ وَلَا يَـُٔودُهُۥ حِفْظُهُمَا ۚ وَهُوَ ٱلْعَلِىُّ ٱلْعَظِيمُ";

const AYAH_AUDIO_URL = "https://cdn.islamic.network/quran/audio/128/ar.alafasy/262.mp3";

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
  const [fontSize, setFontSize] = useState(23);
  const [playing, setPlaying] = useState(false);
  const [copied, setCopied] = useState(false);
  const [audioEl, setAudioEl] = useState<HTMLAudioElement | null>(null);

  useEffect(() => {
    if (!open && audioEl) {
      audioEl.pause();
      audioEl.currentTime = 0;
      setPlaying(false);
    }
  }, [open, audioEl]);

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
    if (audioEl && playing) {
      audioEl.pause();
      setPlaying(false);
      return;
    }
    const target = audioEl ?? new Audio(AYAH_AUDIO_URL);
    if (!audioEl) {
      target.onended = () => setPlaying(false);
      target.onerror = () => {
        setPlaying(false);
        onNotify?.(isArabic ? "تعذر تشغيل التلاوة الآن" : "Audio unavailable right now");
      };
      setAudioEl(target);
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
    <div className="modal-backdrop" role="presentation" onClick={onClose}>
      <section
        className="student-form kursi-modal ornament-surface"
        role="dialog"
        aria-modal="true"
        aria-labelledby="kursi-modal-title"
        onClick={(e) => e.stopPropagation()}
      >
        <CardRosetteOrnament position="corner-start" size={146} />
        <CardRosetteOrnament position="corner-end" size={146} />

        <div className="kursi-modal-head">
          <div className="kursi-title-badge">
            <span>۞</span>
            <div>
              <h2 id="kursi-modal-title">{isArabic ? "آية الكرسي" : "Ayat al-Kursi"}</h2>
              <small>{isArabic ? "سورة البقرة • الآية ٢٥٥" : "Surah Al-Baqarah • Ayah 255"}</small>
            </div>
          </div>
          <div className="kursi-head-tools">
            <div className="mushaf-font-pills">
              <button type="button" aria-label="تصغير" onClick={() => setFontSize((s) => Math.max(17, s - 2))}>A−</button>
              <span>{fontSize}</span>
              <button type="button" aria-label="تكبير" onClick={() => setFontSize((s) => Math.min(34, s + 2))}>A+</button>
            </div>
            <button type="button" className="sheet-close" aria-label={isArabic ? "إغلاق" : "Close"} onClick={onClose}>✕</button>
          </div>
        </div>

        <div className="kursi-frame">
          <p className="kursi-ayah-text" style={{ fontSize: `${fontSize}px` }}>
            {AYAT_AL_KURSI_TEXT} <span className="ayah-end">٢٥٥</span>
          </p>
        </div>

        <p className="kursi-virtue">
          {isArabic
            ? "أعظم آية في كتاب الله — من قرأها دبر كل صلاة مكتوبة لم يمنعه من دخول الجنة إلا أن يموت، وفي الصباح والمساء حفظٌ من كل سوء."
            : "The greatest Ayah in the Noble Quran — protection and serenity in the morning, evening, and after every prayer."}
        </p>

        <div className="kursi-actions">
          <button type="button" className="primary-button" onClick={toggleListen}>
            {playing ? (isArabic ? "❚❚ إيقاف التلاوة" : "❚❚ Pause") : (isArabic ? "▶ استماع للآية" : "▶ Listen")}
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
              {isArabic ? "داخل سورة البقرة" : "Open in Surah"}
            </button>
          )}
        </div>
      </section>
    </div>
  );
});
