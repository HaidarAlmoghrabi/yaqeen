"use client";

import { useEffect, useState } from "react";

export type ActiveChallenge = {
  id: string;
  phrase: string;
  targetCount: number;
  pointsReward: number;
  startsAt: number;
  endsAt: number;
};

export function IstighfarChallengeCard({
  challenge,
  isArabic,
  userId,
  userName,
  onCompleted,
}: {
  challenge: ActiveChallenge;
  isArabic: boolean;
  userId: string;
  userName: string;
  onCompleted: (newTotalPoints: number, awarded: number) => void;
}) {
  const [count, setCount] = useState(0);
  const [remainingMs, setRemainingMs] = useState(() => Math.max(0, challenge.endsAt - Date.now()));
  const [submitting, setSubmitting] = useState(false);
  const [done, setDone] = useState(false);

  useEffect(() => {
    setCount(0);
    setDone(false);
    setRemainingMs(Math.max(0, challenge.endsAt - Date.now()));
    const timer = window.setInterval(() => {
      setRemainingMs(Math.max(0, challenge.endsAt - Date.now()));
    }, 1000);
    return () => window.clearInterval(timer);
  }, [challenge.id, challenge.endsAt]);

  if (remainingMs <= 0 || done) return null;

  const mins = Math.floor(remainingMs / 60_000);
  const secs = Math.floor((remainingMs % 60_000) / 1000);
  const timerText = `${String(mins).padStart(2, "0")}:${String(secs).padStart(2, "0")}`;
  const pct = Math.min(100, Math.round((count / Math.max(1, challenge.targetCount)) * 100));

  async function handleTap() {
    if (submitting || done) return;
    try {
      if ("vibrate" in navigator) navigator.vibrate(25);
    } catch {}
    const next = count + 1;
    setCount(next);
    if (next >= challenge.targetCount) {
      setSubmitting(true);
      try {
        const res = await fetch("/api/challenge", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            action: "complete",
            userId,
            userName,
            challengeId: challenge.id,
          }),
        });
        const data = (await res.json()) as {
          ok?: boolean;
          points?: number;
          pointsAwarded?: number;
        };
        if (res.ok && data.ok) {
          setDone(true);
          onCompleted(data.points ?? challenge.pointsReward, data.pointsAwarded ?? challenge.pointsReward);
        }
      } catch {
        // Keep count so user can retry tapping
      } finally {
        setSubmitting(false);
      }
    }
  }

  return (
    <section
      aria-label={isArabic ? "تحدي الاستغفار الآن" : "Active Istighfar Challenge"}
      style={{
        padding: 16,
        borderRadius: 20,
        border: "1.5px solid var(--gold)",
        background:
          "radial-gradient(circle at 85% 0%, rgba(226, 194, 117, 0.22), transparent 48%), var(--surface-card)",
        boxShadow: "0 12px 30px rgba(226, 194, 117, 0.16)",
        display: "grid",
        gap: 12,
        textAlign: "center",
      }}
    >
      <div
        style={{
          display: "flex",
          flexWrap: "wrap",
          alignItems: "center",
          justifyContent: "space-between",
          gap: 8,
        }}
      >
        <strong style={{ color: "var(--gold)", fontSize: 15 }}>
          {isArabic ? "🏆 تحدي الاستغفار المباشر!" : "🏆 Live Istighfar Challenge!"}
        </strong>
        <span
          style={{
            padding: "4px 10px",
            borderRadius: 99,
            background: "var(--gold-bg)",
            border: "1px solid var(--gold-soft)",
            color: "var(--gold)",
            fontSize: 12,
            fontWeight: 800,
            direction: "ltr",
          }}
        >
          ⏳ {timerText}
        </span>
      </div>

      <p style={{ margin: 0, fontSize: 16, fontWeight: 700, color: "var(--heading)" }}>
        {challenge.phrase}
      </p>

      <small className="muted" style={{ fontSize: 12.5 }}>
        {isArabic
          ? `اضغط لإتمام ${challenge.targetCount} مرة واربح +${challenge.pointsReward} نقطة لدخول السحب`
          : `Tap ${challenge.targetCount} times to earn +${challenge.pointsReward} points for the draw`}
      </small>

      {/* Progress Bar */}
      <div
        style={{
          height: 10,
          borderRadius: 99,
          background: "var(--input-bg)",
          overflow: "hidden",
          border: "1px solid var(--border)",
        }}
      >
        <div
          style={{
            width: `${pct}%`,
            height: "100%",
            background: "linear-gradient(90deg, #E2C275 0%, #3CD89C 100%)",
            transition: "width 0.15s ease",
          }}
        />
      </div>

      <button
        type="button"
        className="primary-button"
        disabled={submitting}
        onClick={() => void handleTap()}
        style={{
          minHeight: 54,
          fontSize: 18,
          fontWeight: 800,
          borderRadius: 16,
          boxShadow: "0 8px 22px rgba(226, 194, 117, 0.3)",
        }}
      >
        {submitting
          ? isArabic ? "جارٍ احتساب النقاط…" : "Awarding points…"
          : `${count} / ${challenge.targetCount}`}
      </button>
    </section>
  );
}
