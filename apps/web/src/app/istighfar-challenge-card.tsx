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
  const [pulse, setPulse] = useState(false);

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
  const target = Math.max(1, challenge.targetCount);
  const progress = Math.min(1, count / target);
  const pct = Math.round(progress * 100);
  const remainingCount = Math.max(0, target - count);

  // SVG circular progress ring geometry
  const ringSize = 136;
  const stroke = 9;
  const radius = (ringSize - stroke) / 2;
  const circumference = 2 * Math.PI * radius;
  const dashOffset = circumference * (1 - progress);

  async function handleTap() {
    if (submitting || done) return;
    setPulse(true);
    window.setTimeout(() => setPulse(false), 120);
    try {
      if ("vibrate" in navigator) navigator.vibrate(25);
    } catch {}
    const next = Math.min(target, count + 1);
    setCount(next);
    if (next >= target) {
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
          onCompleted(
            data.points ?? challenge.pointsReward,
            data.pointsAwarded ?? challenge.pointsReward,
          );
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
      aria-label={isArabic ? "تحدي الاستغفار المباشر" : "Live Istighfar Challenge"}
      style={{
        position: "relative",
        overflow: "hidden",
        padding: "18px 16px 16px",
        borderRadius: 24,
        border: "1.5px solid var(--gold-soft)",
        background:
          "radial-gradient(circle at 50% -15%, rgba(226, 194, 117, 0.24), transparent 52%), repeating-linear-gradient(60deg, transparent 0 22px, rgba(226, 194, 117, 0.035) 22px 23px), repeating-linear-gradient(-60deg, transparent 0 22px, rgba(226, 194, 117, 0.035) 22px 23px), linear-gradient(165deg, #13382E 0%, #0A251F 55%, #071D18 100%)",
        boxShadow: "0 18px 42px rgba(0, 0, 0, 0.42), 0 0 0 1px rgba(226, 194, 117, 0.14)",
        display: "grid",
        justifyItems: "center",
        gap: 12,
        textAlign: "center",
      }}
    >
      {/* Top Status Pills Row */}
      <div
        style={{
          width: "100%",
          display: "flex",
          flexWrap: "wrap",
          alignItems: "center",
          justifyContent: "space-between",
          gap: 8,
        }}
      >
        <span
          style={{
            display: "inline-flex",
            alignItems: "center",
            gap: 5,
            padding: "4px 11px",
            borderRadius: 99,
            background: "linear-gradient(135deg, rgba(231, 201, 126, 0.22), rgba(198, 158, 59, 0.14))",
            border: "1px solid var(--gold-soft)",
            color: "#F4E6C2",
            fontSize: 12,
            fontWeight: 800,
          }}
        >
          <span>🏆</span>
          <span>{isArabic ? "تحدي مباشر" : "Live Challenge"}</span>
        </span>

        <div style={{ display: "inline-flex", alignItems: "center", gap: 6 }}>
          <span
            style={{
              padding: "4px 10px",
              borderRadius: 99,
              background: "rgba(60, 216, 156, 0.16)",
              border: "1px solid rgba(60, 216, 156, 0.35)",
              color: "#3CD89C",
              fontSize: 11.5,
              fontWeight: 800,
              direction: "ltr",
            }}
          >
            +{challenge.pointsReward} ⭐
          </span>
          <span
            style={{
              padding: "4px 10px",
              borderRadius: 99,
              background: "rgba(226, 194, 117, 0.14)",
              border: "1px solid var(--gold-soft)",
              color: "#E2C275",
              fontSize: 11.5,
              fontWeight: 800,
              direction: "ltr",
            }}
          >
            ⏳ {timerText}
          </span>
        </div>
      </div>

      {/* Serene Calligraphic Dhikr Title */}
      <div style={{ display: "grid", gap: 4, padding: "2px 6px" }}>
        <p
          style={{
            margin: 0,
            fontFamily: 'var(--font-quran), "Amiri", serif',
            fontSize: 25,
            fontWeight: 700,
            lineHeight: 1.45,
            color: "#F4E6C2",
            textShadow: "0 2px 12px rgba(226, 194, 117, 0.25)",
          }}
        >
          {challenge.phrase}
        </p>
        <small style={{ color: "#93B2A7", fontSize: 12 }}>
          {isArabic
            ? `أتمّ ${target} مرة قبل انتهاء الوقت ليدخل اسمك في السحب`
            : `Complete ${target} taps before time runs out to enter the draw`}
        </small>
      </div>

      {/* Interactive Glowing Circular Tasbih Progress Ring */}
      <button
        type="button"
        disabled={submitting}
        onClick={() => void handleTap()}
        aria-label={isArabic ? "اضغط للاستغفار" : "Tap to count"}
        style={{
          position: "relative",
          width: ringSize,
          height: ringSize,
          padding: 0,
          border: 0,
          borderRadius: 999,
          background:
            "radial-gradient(circle at 50% 35%, #1A4B3E 0%, #0D2D25 70%, #09211B 100%)",
          boxShadow: pulse
            ? "0 0 0 6px rgba(226, 194, 117, 0.25), 0 10px 28px rgba(0, 0, 0, 0.5)"
            : "0 12px 30px rgba(0, 0, 0, 0.45), inset 0 1px 0 rgba(244, 230, 194, 0.14)",
          transform: pulse ? "scale(0.95)" : "scale(1)",
          transition: "transform 0.12s ease, box-shadow 0.15s ease",
          display: "grid",
          placeItems: "center",
          cursor: "pointer",
        }}
      >
        <svg
          width={ringSize}
          height={ringSize}
          viewBox={`0 0 ${ringSize} ${ringSize}`}
          style={{
            position: "absolute",
            inset: 0,
            transform: "rotate(-90deg)",
          }}
        >
          <defs>
            <linearGradient id="yaqeenChallengeRing" x1="0%" y1="0%" x2="100%" y2="100%">
              <stop offset="0%" stopColor="#E7C97E" />
              <stop offset="100%" stopColor="#3CD89C" />
            </linearGradient>
          </defs>
          <circle
            cx={ringSize / 2}
            cy={ringSize / 2}
            r={radius}
            fill="none"
            stroke="rgba(226, 194, 117, 0.16)"
            strokeWidth={stroke}
          />
          <circle
            cx={ringSize / 2}
            cy={ringSize / 2}
            r={radius}
            fill="none"
            stroke="url(#yaqeenChallengeRing)"
            strokeWidth={stroke}
            strokeLinecap="round"
            strokeDasharray={circumference}
            strokeDashoffset={dashOffset}
            style={{ transition: "stroke-dashoffset 0.18s ease" }}
          />
        </svg>

        <div style={{ position: "relative", zIndex: 1, display: "grid", gap: 1 }}>
          <strong
            style={{
              fontSize: 34,
              lineHeight: 1.05,
              color: "#F4E6C2",
              fontWeight: 800,
              direction: "ltr",
            }}
          >
            {submitting ? "…" : count}
          </strong>
          <span
            style={{
              fontSize: 12,
              fontWeight: 700,
              color: "#E2C275",
              direction: "ltr",
            }}
          >
            {isArabic ? `من ${target}` : `of ${target}`}
          </span>
        </div>
      </button>

      {/* Bottom Compact Progress Caption */}
      <div
        style={{
          width: "100%",
          display: "flex",
          alignItems: "center",
          justifyContent: "space-between",
          padding: "7px 12px",
          borderRadius: 12,
          background: "rgba(9, 32, 26, 0.65)",
          border: "1px solid rgba(226, 194, 117, 0.14)",
          fontSize: 12,
        }}
      >
        <span style={{ color: "#93B2A7" }}>
          {submitting
            ? isArabic ? "جارٍ إضافة النقاط…" : "Adding points…"
            : isArabic
              ? `باقي ${remainingCount} مرة — اضغط على الدائرة`
              : `${remainingCount} left — tap the circle`}
        </span>
        <strong style={{ color: "#3CD89C", direction: "ltr" }}>{pct}%</strong>
      </div>
    </section>
  );
}
