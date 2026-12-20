"use client";

import { useEffect, useState } from "react";
import { CardRosetteOrnament } from "./prayer-art";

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

export function KhatmaCard({ isArabic, onOpenQuran }: Props) {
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
        title: "ختمتي ووردي اليومي",
        streak: (n: number) => `🔥 ${n} ${n === 1 ? "يوم متواصل" : "أيام متواصلة"}`,
        dailyGoal: (p: number) => `الورد اليومي: ${p} صفحة`,
        progress: (c: number, pct: number) => `${c} / ${TOTAL_PAGES} صفحة (${pct}%)`,
        markDone: `أتممت ورد اليوم (+${dailyPages} صفحة) ✓`,
        completedToday: "أحسنت! أتممت ورد اليوم ✓",
        khatmaFinished: "مبارك! أتممت الختمة بحمد الله 🎉",
        startNew: "بدء ختمة جديدة",
        readNow: "افتح المصحف",
        daysLabel: (d: number) => `${d} يوم`,
      }
    : {
        title: "My Quran Khatma",
        streak: (n: number) => `🔥 ${n}-day streak`,
        dailyGoal: (p: number) => `Daily goal: ${p} pages`,
        progress: (c: number, pct: number) => `${c} / ${TOTAL_PAGES} pages (${pct}%)`,
        markDone: `Done today (+${dailyPages} pages) ✓`,
        completedToday: "Well done! Today's wird complete ✓",
        khatmaFinished: "Mubarak! Khatma completed 🎉",
        startNew: "Start new Khatma",
        readNow: "Open Mushaf",
        daysLabel: (d: number) => `${d}d`,
      };

  const finished = state.completedPages >= TOTAL_PAGES;

  return (
    <section className="khatma-card ornament-surface">
      <CardRosetteOrnament position="corner-end" size={148} />
      <div className="khatma-head">
        <div>
          <h2>{L.title}</h2>
          <small>{L.dailyGoal(dailyPages)}</small>
        </div>
        <div className="khatma-head-right">
          {state.streak > 0 && <span className="khatma-streak-pill">{L.streak(state.streak)}</span>}
          <div className="khatma-plan-pills" role="group">
            {([15, 30, 60] as const).map((days) => (
              <button
                key={days}
                type="button"
                className={state.targetDays === days ? "active" : ""}
                onClick={() => save({ ...state, targetDays: days })}
              >
                {L.daysLabel(days)}
              </button>
            ))}
          </div>
        </div>
      </div>

      <div className="khatma-progress-track" aria-label={L.progress(state.completedPages, percent)}>
        <div className="khatma-progress-fill" style={{ width: `${percent}%` }} />
      </div>

      <div className="khatma-foot">
        <span className="khatma-progress-text">{L.progress(state.completedPages, percent)}</span>
        <div className="khatma-actions">
          {finished ? (
            <button type="button" className="primary-button" onClick={resetKhatma}>
              {L.startNew}
            </button>
          ) : (
            <button
              type="button"
              className="primary-button"
              disabled={doneToday}
              onClick={markDailyWirdDone}
            >
              {doneToday ? L.completedToday : L.markDone}
            </button>
          )}
          <button type="button" className="secondary-button" onClick={onOpenQuran}>
            {L.readNow}
          </button>
        </div>
      </div>
    </section>
  );
}
