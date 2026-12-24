"use client";

import { memo, useEffect, useState } from "react";

const STORAGE_KEY = "yaqeen:daily-streak:v1";

type StreakState = {
  streak: number;
  lastVisitDate: string;
  giftClaimedDate: string;
  bonusPoints: number;
};

const DAILY_GIFTS: { verse: string; source: string; tip: string }[] = [
  { verse: "فَإِنَّ مَعَ الْعُسْرِ يُسْرًا ۝ إِنَّ مَعَ الْعُسْرِ يُسْرًا", source: "سورة الشرح", tip: "ثق بوعد الله؛ اليسر قادم لا محالة." },
  { verse: "أَلَا بِذِكْرِ اللَّهِ تَطْمَئِنُّ الْقُلُوبُ", source: "سورة الرعد", tip: "اذكر الله ثلاثاً الآن واشعر بالسكينة." },
  { verse: "وَمَن يَتَوَكَّلْ عَلَى اللَّهِ فَهُوَ حَسْبُهُ", source: "سورة الطلاق", tip: "سلّم أمرك لله وابدأ يومك باطمئنان." },
  { verse: "وَلَسَوْفَ يُعْطِيكَ رَبُّكَ فَتَرْضَىٰ", source: "سورة الضحى", tip: "عطايا الله أجمل مما نتمنى." },
  { verse: "لَا تَحْزَنْ إِنَّ اللَّهَ مَعَنَا", source: "سورة التوبة", tip: "معية الله تكفيك وتقوّيك." },
  { verse: "وَبَشِّرِ الصَّابِرِينَ", source: "سورة البقرة", tip: "صبرك الجميل اليوم هو فرحتك غداً." },
  { verse: "رَبِّ اشْرَحْ لِي صَدْرِي وَيَسِّرْ لِي أَمْرِي", source: "سورة طه", tip: "اجعلها دعاءك قبل أي خطوة مهمة." },
  { verse: "وَاصْبِرْ لِحُكْمِ رَبِّكَ فَإِنَّكَ بِأَعْيُنِنَا", source: "سورة الطور", tip: "أنت في حفظ الله ورعايته دائماً." },
  { verse: "ادْعُونِي أَسْتَجِبْ لَكُمْ", source: "سورة غافر", tip: "ارفع يديك بدعوة صادقة الآن." },
  { verse: "لَا يُكَلِّفُ اللَّهُ نَفْسًا إِلَّا وُسْعَهَا", source: "سورة البقرة", tip: "أنت أقوى مما تظن بعون الله." },
  { verse: "إِنَّ اللَّهَ مَعَ الَّذِينَ اتَّقَوا وَّالَّذِينَ هُم مُّحْسِنُونَ", source: "سورة النحل", tip: "كل إحسان اليوم يعود إليك مضاعفاً." },
  { verse: "فَاذْكُرُونِي أَذْكُرْكُمْ", source: "سورة البقرة", tip: "أعظم شرف أن يذكرك الله في ملأ خير." },
  { verse: "وَهُوَ مَعَكُمْ أَيْنَ مَا كُنتُمْ", source: "سورة الحديد", tip: "لست وحدك أبداً في أي لحظة." },
  { verse: "وَمَا تَوْفِيقِي إِلَّا بِاللَّهِ", source: "سورة هود", tip: "اطلب التوفيق من الله في عملك." },
];

function getTodayKey(): string {
  const d = new Date();
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
}

function getYesterdayKey(): string {
  const d = new Date();
  d.setDate(d.getDate() - 1);
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
}

function getDayIndex(): number {
  const now = new Date();
  const start = new Date(now.getFullYear(), 0, 0);
  const diff = now.getTime() - start.getTime();
  return Math.floor(diff / 86_400_000);
}

export const DailyStreakGiftCard = memo(function DailyStreakGiftCard({
  isArabic,
  userId,
  userName,
  totalPoints,
  onPointsUpdated,
  onNotify,
  onCreateShareCard,
}: {
  isArabic: boolean;
  userId?: string;
  userName?: string;
  totalPoints?: number;
  onPointsUpdated?: (newTotal: number) => void;
  onNotify?: (msg: string) => void;
  onCreateShareCard?: (card: { eyebrow: string; text: string; subtitle: string }) => void;
}) {
  const [state, setState] = useState<StreakState | null>(null);
  const [justOpened, setJustOpened] = useState(false);

  const todayKey = getTodayKey();
  const gift = DAILY_GIFTS[getDayIndex() % DAILY_GIFTS.length];

  async function syncDailyReward(kind: "streak" | "gift") {
    if (!userId) return;
    try {
      const res = await fetch("/api/challenge", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          action: "award_daily",
          kind,
          dayKey: todayKey,
          userId,
          userName: userName ?? "",
        }),
      });
      if (!res.ok) return;
      const data = (await res.json()) as { ok?: boolean; points?: number };
      if (typeof data.points === "number") {
        onPointsUpdated?.(data.points);
      }
    } catch {}
  }

  useEffect(() => {
    const yesterdayKey = getYesterdayKey();
    let loaded: StreakState = {
      streak: 0,
      lastVisitDate: "",
      giftClaimedDate: "",
      bonusPoints: 0,
    };
    try {
      const raw = localStorage.getItem(STORAGE_KEY);
      if (raw) {
        const parsed = JSON.parse(raw) as Partial<StreakState>;
        loaded = {
          streak: Number(parsed.streak) || 0,
          lastVisitDate: String(parsed.lastVisitDate || ""),
          giftClaimedDate: String(parsed.giftClaimedDate || ""),
          bonusPoints: Number(parsed.bonusPoints) || 0,
        };
      }
    } catch {}

    if (loaded.lastVisitDate !== todayKey) {
      const nextStreak = loaded.lastVisitDate === yesterdayKey ? loaded.streak + 1 : 1;
      const next: StreakState = {
        ...loaded,
        streak: nextStreak,
        lastVisitDate: todayKey,
        bonusPoints: loaded.bonusPoints + 10,
      };
      setState(next);
      try {
        localStorage.setItem(STORAGE_KEY, JSON.stringify(next));
      } catch {}
    } else {
      setState(loaded);
    }

    if (userId) {
      void fetch("/api/challenge", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          action: "award_daily",
          kind: "streak",
          dayKey: todayKey,
          userId,
          userName: userName ?? "",
        }),
      })
        .then((r) => (r.ok ? r.json() : null))
        .then((data: { points?: number } | null) => {
          if (typeof data?.points === "number") {
            onPointsUpdated?.(data.points);
          }
        })
        .catch(() => {});
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [todayKey, userId]);

  if (!state) return null;

  const giftOpened = state.giftClaimedDate === todayKey;
  const displayedPoints = typeof totalPoints === "number" && totalPoints > 0 ? totalPoints : state.bonusPoints;

  function openDailyGift() {
    if (!state || giftOpened) return;
    try {
      if ("vibrate" in navigator) navigator.vibrate([18, 40, 18]);
    } catch {}
    const next: StreakState = {
      ...state,
      giftClaimedDate: todayKey,
      bonusPoints: state.bonusPoints + 5,
    };
    setState(next);
    setJustOpened(true);
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(next));
    } catch {}
    if (typeof totalPoints === "number") {
      onPointsUpdated?.(totalPoints + 5);
    }
    void syncDailyReward("gift");
    onNotify?.(isArabic ? "🎁 مبروك! أُضيفت +5 نقاط إلى رصيدك" : "🎁 +5 points added to your balance!");
  }

  return (
    <section className="streak-gift-card" aria-label={isArabic ? "السلسلة اليومية ورسالة اليوم" : "Daily streak and gift"}>
      <div className="streak-top-row">
        <div className="streak-flame-badge">
          <span className="streak-flame-icon" aria-hidden="true">🔥</span>
          <div>
            <strong>
              {isArabic
                ? `يوم ${state.streak} على التوالي`
                : `Day ${state.streak} Streak`}
            </strong>
            <small>{isArabic ? "+10 نقاط يومياً لرصيدك" : "+10 daily login points"}</small>
          </div>
        </div>
        <span className="streak-points-pill">
          ⭐ {displayedPoints} {isArabic ? "نقطة" : "pts"}
        </span>
      </div>

      {!giftOpened ? (
        <button type="button" className="daily-gift-closed" onClick={openDailyGift}>
          <span className="daily-gift-box-icon" aria-hidden="true">🎁</span>
          <div className="daily-gift-cta">
            <strong>
              {isArabic ? "افتح رسالة اليوم وآيتك المخصصة" : "Open today's message & Ayah"}
            </strong>
            <small>{isArabic ? "اضغط الآن لربح +5 نقاط تُضاف لرصيدك" : "Tap now to claim +5 bonus points"}</small>
          </div>
          <span className="daily-gift-plus">+5</span>
        </button>
      ) : (
        <div className={`daily-gift-opened ${justOpened ? "just-revealed" : ""}`}>
          <div className="daily-gift-opened-head">
            <span>{isArabic ? "✨ رسالتك لهذا اليوم" : "✨ Today's Message"}</span>
            <small>{isArabic ? "✓ أُضيفت +5 نقاط لرصيدك" : "✓ +5 pts added"}</small>
          </div>
          <p className="daily-gift-verse">{gift.verse}</p>
          <small className="daily-gift-tip">
            {gift.source} — {gift.tip}
          </small>
          {onCreateShareCard && (
            <button
              type="button"
              className="secondary-button daily-gift-share"
              onClick={() =>
                onCreateShareCard({
                  eyebrow: isArabic ? "رسالة اليوم من يقين" : "Daily Message",
                  text: gift.verse,
                  subtitle: `${gift.source} • ${gift.tip}`,
                })
              }
            >
              {isArabic ? "مشاركة كبطاقة صورة" : "Share as Image Card"}
            </button>
          )}
        </div>
      )}
    </section>
  );
});
