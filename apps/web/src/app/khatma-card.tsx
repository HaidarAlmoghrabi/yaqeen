"use client";

import { memo, useEffect, useState } from "react";
import { CardRosetteOrnament, SpiritualIcon } from "./prayer-art";

type KhatmaState = {
  targetDays: 15 | 30 | 60;
  completedPages: number;
  streak: number;
  lastCompletedDay: string;
};

const STORAGE_KEY = "yaqeen:khatma:v1";
const TOTAL_PAGES = 604;

const DEFAULT_KHATMA: KhatmaState = {
  targetDays: 30,
  completedPages: 0,
  streak: 0,
  lastCompletedDay: "",
};

function todayIso() {
  const now = new Date();
  return `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, "0")}-${String(now.getDate()).padStart(2, "0")}`;
}

function yesterdayIso() {
  const d = new Date();
  d.setDate(d.getDate() - 1);
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
}

type Props = {
  isArabic: boolean;
  onOpenQuran: () => void;
};

export const KhatmaCard = memo(function KhatmaCard({ isArabic, onOpenQuran }: Props) {
  const [state, setState] = useState<KhatmaState>(DEFAULT_KHATMA);

  useEffect(() => {
    try {
      const saved = localStorage.getItem(STORAGE_KEY);
      if (!saved) return;
      const parsed = JSON.parse(saved) as Partial<KhatmaState>;
      if (
        (parsed.targetDays === 15 || parsed.targetDays === 30 || parsed.targetDays === 60) &&
        typeof parsed.completedPages === "number"
      ) {
        setState({
          targetDays: parsed.targetDays,
          completedPages: Math.max(0, Math.min(TOTAL_PAGES, parsed.completedPages)),
          streak: typeof parsed.streak === "number" ? parsed.streak : 0,
          lastCompletedDay: typeof parsed.lastCompletedDay === "string" ? parsed.lastCompletedDay : "",
        });
      }
    } catch {
      // Ignore corrupted local storage.
    }
  }, []);

  function save(next: KhatmaState) {
    setState(next);
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(next));
    } catch {
      // Ignore storage errors.
    }
  }

  const dailyPages = Math.ceil(TOTAL_PAGES / state.targetDays);
  const percent = Math.min(100, Math.round((state.completedPages / TOTAL_PAGES) * 100));
  const today = todayIso();
  const doneToday = state.lastCompletedDay === today;
  const finished = state.completedPages >= TOTAL_PAGES;

  const fromPage = finished ? TOTAL_PAGES : Math.min(TOTAL_PAGES, state.completedPages + 1);
  const toPage = finished ? TOTAL_PAGES : Math.min(TOTAL_PAGES, state.completedPages + dailyPages);
  const estMinutes = Math.max(5, Math.round(dailyPages * 1.2));

  const ringRadius = 26;
  const ringCircumference = 2 * Math.PI * ringRadius;
  const ringOffset = ringCircumference * (1 - percent / 100);

  function markDailyWirdDone() {
    const nextPages = Math.min(TOTAL_PAGES, state.completedPages + dailyPages);
    const nextStreak =
      state.lastCompletedDay === yesterdayIso() ? state.streak + 1 : state.lastCompletedDay === today ? state.streak : 1;
    save({
      ...state,
      completedPages: nextPages,
      streak: nextStreak,
      lastCompletedDay: today,
    });
  }

  function resetKhatma() {
    save({ ...DEFAULT_KHATMA, targetDays: state.targetDays });
  }

  const L = isArabic
    ? {
        eyebrow: "تذكير الورد اليومي",
        title: doneToday ? "أحسنت! أتممت وردك اليومي" : "لا تنسَ وردك اليومي من القرآن",
        streak: (n: number) => `🔥 ${n} ${n === 1 ? "يوم" : "أيام"}`,
        rangeLabel: finished
          ? "مبارك! أتممت المصحف كاملاً"
          : `ورد اليوم: من صفحة ${fromPage} إلى ${toPage}`,
        metaLabel: finished
          ? `${TOTAL_PAGES} / ${TOTAL_PAGES} صفحة`
          : `${dailyPages} صفحة • ~${estMinutes} دقيقة • المنجز ${state.completedPages} من ${TOTAL_PAGES}`,
        markDone: `✓ أتممت ورد اليوم`,
        completedToday: "تم الإنجاز اليوم ✓",
        startNew: "بدء ختمة جديدة",
        readNow: "ابدأ القراءة",
        planPrefix: (d: number) => `${d} يوم`,
      }
    : {
        eyebrow: "Daily Quran Reminder",
        title: doneToday ? "Well done! Today's Wird is complete" : "Your Daily Quran Wird Awaits",
        streak: (n: number) => `🔥 ${n}d streak`,
        rangeLabel: finished
          ? "Mubarak! Full Khatma completed"
          : `Today's Wird: Pages ${fromPage} – ${toPage}`,
        metaLabel: finished
          ? `${TOTAL_PAGES} / ${TOTAL_PAGES} pages`
          : `${dailyPages} pages • ~${estMinutes} min • ${state.completedPages}/${TOTAL_PAGES} read`,
        markDone: "✓ Mark Today Done",
        completedToday: "Completed Today ✓",
        startNew: "Start New Khatma",
        readNow: "Read Now",
        planPrefix: (d: number) => `${d}d`,
      };

  return (
    <section className={`khatma-card wird-art-card ornament-surface ${doneToday ? "wird-completed" : ""}`}>
      <CardRosetteOrnament position="corner-end" size={160} />

      <div className="wird-top-row">
        <div className="wird-badge-group">
          <span className="wird-icon-medallion" aria-hidden="true">
            <SpiritualIcon kind="quran" size={20} />
          </span>
          <div>
            <span className="wird-eyebrow">{L.eyebrow}</span>
            <h2>{L.title}</h2>
          </div>
        </div>

        <div className="wird-ring-wrap" aria-label={`${percent}%`}>
          <svg viewBox="0 0 64 64" width="60" height="60" className="wird-ring-svg">
            <circle cx="32" cy="32" r={ringRadius} className="wird-ring-track" />
            <circle
              cx="32"
              cy="32"
              r={ringRadius}
              className="wird-ring-fill"
              strokeDasharray={ringCircumference}
              strokeDashoffset={ringOffset}
            />
          </svg>
          <span className="wird-ring-pct">{percent}%</span>
        </div>
      </div>

      <div className="wird-highlight-box">
        <div className="wird-highlight-copy">
          <strong>{L.rangeLabel}</strong>
          <small>{L.metaLabel}</small>
        </div>
        {state.streak > 0 && <span className="khatma-streak-pill">{L.streak(state.streak)}</span>}
      </div>

      <div className="wird-footer-row">
        <div className="khatma-plan-pills" role="group" aria-label={isArabic ? "مدة الختمة" : "Khatma plan"}>
          {([15, 30, 60] as const).map((days) => (
            <button
              key={days}
              type="button"
              className={state.targetDays === days ? "active" : ""}
              onClick={() => save({ ...state, targetDays: days })}
            >
              {L.planPrefix(days)}
            </button>
          ))}
        </div>

        <div className="khatma-actions">
          <button type="button" className="primary-button" onClick={onOpenQuran}>
            {L.readNow}
          </button>
          {finished ? (
            <button type="button" className="secondary-button" onClick={resetKhatma}>
              {L.startNew}
            </button>
          ) : (
            <button
              type="button"
              className="secondary-button"
              disabled={doneToday}
              onClick={markDailyWirdDone}
            >
              {doneToday ? L.completedToday : L.markDone}
            </button>
          )}
        </div>
      </div>
    </section>
  );
});
