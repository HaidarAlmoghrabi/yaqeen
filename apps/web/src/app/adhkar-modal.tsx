"use client";

import { memo, useEffect, useMemo, useState } from "react";
import { ADHKAR_LIST, NAMES_OF_ALLAH, TASBIH_PHRASES, type DhikrCategory } from "./lib/adhkar";

type Props = {
  open: boolean;
  initialMode?: "adhkar" | "tasbih" | "names";
  isArabic: boolean;
  onClose: () => void;
};

const TASBIH_TOTAL_KEY = "yaqeen:tasbih:total";

export const AdhkarModal = memo(function AdhkarModal({ open, initialMode = "adhkar", isArabic, onClose }: Props) {
  const [mode, setMode] = useState<"adhkar" | "tasbih" | "names">(initialMode);
  const [category, setCategory] = useState<DhikrCategory>("morning");
  const [counts, setCounts] = useState<Record<string, number>>({});
  const [phraseId, setPhraseId] = useState(TASBIH_PHRASES[0].id);
  const [tasbihCount, setTasbihCount] = useState(0);
  const [totalTasbih, setTotalTasbih] = useState(0);

  useEffect(() => {
    setMode(initialMode);
  }, [initialMode, open]);

  useEffect(() => {
    try {
      const saved = Number(localStorage.getItem(TASBIH_TOTAL_KEY) ?? "0");
      if (Number.isFinite(saved) && saved >= 0) setTotalTasbih(saved);
    } catch {
      // Ignore storage errors.
    }
  }, []);

  useEffect(() => {
    if (!open) return;
    const onKey = (event: KeyboardEvent) => {
      if (event.key === "Escape") onClose();
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [open, onClose]);

  const currentAdhkar = useMemo(
    () => ADHKAR_LIST.filter((item) => item.category === category),
    [category],
  );
  if (!open) return null;
  const activePhrase = TASBIH_PHRASES.find((p) => p.id === phraseId) ?? TASBIH_PHRASES[0];
  const progressRatio = Math.min(1, tasbihCount / activePhrase.target);
  const circumference = 2 * Math.PI * 76;

  function tapDhikr(id: string, target: number) {
    setCounts((prev) => {
      const current = prev[id] ?? 0;
      if (current >= target) return prev;
      if (typeof navigator !== "undefined" && "vibrate" in navigator) navigator.vibrate(15);
      return { ...prev, [id]: current + 1 };
    });
  }

  function tapTasbih() {
    if (typeof navigator !== "undefined" && "vibrate" in navigator) navigator.vibrate(18);
    setTasbihCount((prev) => (prev + 1 > activePhrase.target ? 1 : prev + 1));
    setTotalTasbih((prev) => {
      const next = prev + 1;
      try {
        localStorage.setItem(TASBIH_TOTAL_KEY, String(next));
      } catch {
        // Ignore storage errors.
      }
      return next;
    });
  }

  const L = isArabic
    ? {
        title: "الأذكار والمسبحة والأسماء الحسنى",
        adhkar: "الأذكار",
        tasbih: "المسبحة",
        names: "الأسماء الحسنى",
        morning: "الصباح",
        evening: "المساء",
        afterPrayer: "بعد الصلاة",
        sleep: "النوم",
        done: "مكتمل ✓",
        reset: "تصفير",
        total: "إجمالي تسبيحاتك",
        tapHere: "اضغط للتسبيح",
        close: "إغلاق",
      }
    : {
        title: "Adhkar, Tasbih & 99 Names",
        adhkar: "Adhkar",
        tasbih: "Tasbih",
        names: "99 Names",
        morning: "Morning",
        evening: "Evening",
        afterPrayer: "After Prayer",
        sleep: "Sleep",
        done: "Completed ✓",
        reset: "Reset",
        total: "Total count",
        tapHere: "Tap to count",
        close: "Close",
      };

  return (
    <div className="sheet-backdrop" onClick={onClose}>
      <section
        className="sheet adhkar-sheet"
        role="dialog"
        aria-modal="true"
        aria-label={L.title}
        onClick={(event) => event.stopPropagation()}
      >
        <span className="sheet-grip" aria-hidden="true" />
        <header className="sheet-head">
          <h3>{L.title}</h3>
          <button type="button" className="sheet-close" aria-label={L.close} onClick={onClose}>✕</button>
        </header>

        <div className="sheet-tabs three-col" role="tablist">
          <button type="button" role="tab" aria-selected={mode === "adhkar"} className={mode === "adhkar" ? "active" : ""} onClick={() => setMode("adhkar")}>
            {L.adhkar}
          </button>
          <button type="button" role="tab" aria-selected={mode === "tasbih"} className={mode === "tasbih" ? "active" : ""} onClick={() => setMode("tasbih")}>
            {L.tasbih}
          </button>
          <button type="button" role="tab" aria-selected={mode === "names"} className={mode === "names" ? "active" : ""} onClick={() => setMode("names")}>
            {L.names}
          </button>
        </div>

        <div className="sheet-body">
          {mode === "adhkar" && (
            <>
              <div className="sheet-filter-pills" role="group">
                {(["morning", "evening", "afterPrayer", "sleep"] as DhikrCategory[]).map((cat) => (
                  <button
                    type="button"
                    key={cat}
                    className={category === cat ? "active" : ""}
                    onClick={() => setCategory(cat)}
                  >
                    {cat === "morning" ? L.morning : cat === "evening" ? L.evening : cat === "afterPrayer" ? L.afterPrayer : L.sleep}
                  </button>
                ))}
              </div>
              <div className="adhkar-cards">
                {currentAdhkar.map((item) => {
                  const doneCount = counts[item.id] ?? 0;
                  const completed = doneCount >= item.count;
                  return (
                    <button
                      type="button"
                      key={item.id}
                      className={`dhikr-card ${completed ? "completed" : ""}`}
                      onClick={() => tapDhikr(item.id, item.count)}
                    >
                      <p className="dhikr-text">{item.textAr}</p>
                      <div className="dhikr-foot">
                        <small>{item.referenceAr}</small>
                        <span className="dhikr-counter">
                          {completed ? L.done : `${doneCount} / ${item.count}`}
                        </span>
                      </div>
                    </button>
                  );
                })}
              </div>
            </>
          )}

          {mode === "tasbih" && (
            <div className="tasbih-stage">
              <div className="tasbih-phrases">
                {TASBIH_PHRASES.map((phrase) => (
                  <button
                    type="button"
                    key={phrase.id}
                    className={phrase.id === phraseId ? "active" : ""}
                    onClick={() => {
                      setPhraseId(phrase.id);
                      setTasbihCount(0);
                    }}
                  >
                    {isArabic ? phrase.textAr : phrase.textEn}
                  </button>
                ))}
              </div>

              <p className="tasbih-active-phrase">{isArabic ? activePhrase.textAr : activePhrase.textEn}</p>

              <button type="button" className="tasbih-orb" onClick={tapTasbih} aria-label={L.tapHere}>
                <svg viewBox="0 0 180 180" className="tasbih-ring-svg" aria-hidden="true">
                  <circle cx="90" cy="90" r="76" className="tasbih-ring-bg" />
                  <circle
                    cx="90"
                    cy="90"
                    r="76"
                    className="tasbih-ring-fill"
                    strokeDasharray={circumference}
                    strokeDashoffset={circumference * (1 - progressRatio)}
                  />
                </svg>
                <span className="tasbih-orb-count">{tasbihCount}</span>
                <small className="tasbih-orb-target">/ {activePhrase.target}</small>
              </button>

              <div className="tasbih-meta">
                <span>{L.total}: <b>{totalTasbih}</b></span>
                <button type="button" className="secondary-button" onClick={() => setTasbihCount(0)}>
                  {L.reset}
                </button>
              </div>
            </div>
          )}

          {mode === "names" && (
            <div className="names-grid">
              {NAMES_OF_ALLAH.map((item) => (
                <article className="name-card" key={item.number}>
                  <span className="name-number">{item.number}</span>
                  <strong>{item.nameAr}</strong>
                  <small>{item.meaningAr}</small>
                </article>
              ))}
            </div>
          )}
        </div>
      </section>
    </div>
  );
});
