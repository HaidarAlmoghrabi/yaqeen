"use client";

import { useEffect, useRef, useState } from "react";
import type { MapUserItem } from "./syria-map";

type LeaderboardRow = {
  userId: string;
  userName: string;
  points: number;
  challengesCompleted: number;
};

type ScheduledPushItem = {
  id: string;
  time: string;
  title: string;
  body: string;
  enabled: boolean;
};

const SCHED_KEY = "yaqeen:admin-scheduled-pushes";

const DEFAULT_SCHEDULES: ScheduledPushItem[] = [
  {
    id: "morning-adhkar",
    time: "07:30",
    title: "أذكار الصباح",
    body: "صباح الخير بذكر الله — خصّص دقيقتين لأذكار الصباح لتحفظك بإذن الله.",
    enabled: true,
  },
  {
    id: "evening-adhkar",
    time: "18:30",
    title: "أذكار المساء",
    body: "مساء الطمأنينة — اقرأ أذكار المساء وآية الكرسي الآن.",
    enabled: true,
  },
  {
    id: "daily-kursi",
    time: "21:30",
    title: "آية الكرسي قبل النوم",
    body: "حصّن ليلتك بقراءة آية الكرسي قبل النوم.",
    enabled: false,
  },
];

type WinnerCandidate = {
  id: string;
  name: string;
  subtitle: string;
  phone?: string;
  points?: number;
};

export function WinnerDrawAndSchedulerPanel({
  password,
  users,
  leaderboard,
  onSent,
}: {
  password: string;
  users: MapUserItem[];
  leaderboard: LeaderboardRow[];
  onSent: () => void;
}) {
  const [poolMode, setPoolMode] = useState<"all" | "challenge">("all");
  const [drawing, setDrawing] = useState(false);
  const [displayName, setDisplayName] = useState("");
  const [winner, setWinner] = useState<WinnerCandidate | null>(null);
  const [notifyBusy, setNotifyBusy] = useState(false);
  const [notifyMsg, setNotifyMsg] = useState("");
  const [history, setHistory] = useState<{ name: string; at: string; pool: string }[]>([]);
  const timerRef = useRef<number | null>(null);

  const [schedules, setSchedules] = useState<ScheduledPushItem[]>(DEFAULT_SCHEDULES);
  const [newTime, setNewTime] = useState("09:00");
  const [newTitle, setNewTitle] = useState("");
  const [newBody, setNewBody] = useState("");
  const [schedStatus, setSchedStatus] = useState("");

  useEffect(() => {
    try {
      const raw = localStorage.getItem(SCHED_KEY);
      if (raw) {
        const parsed = JSON.parse(raw) as ScheduledPushItem[];
        if (Array.isArray(parsed) && parsed.length > 0) setSchedules(parsed);
      }
    } catch {}
    return () => {
      if (timerRef.current !== null) window.clearTimeout(timerRef.current);
    };
  }, []);

  const persistSchedules = (next: ScheduledPushItem[]) => {
    setSchedules(next);
    try {
      localStorage.setItem(SCHED_KEY, JSON.stringify(next));
    } catch {}
  };

  const candidates: WinnerCandidate[] =
    poolMode === "challenge"
      ? leaderboard.map((row) => ({
          id: row.userId,
          name: row.userName || row.userId.slice(0, 8),
          subtitle: `أتمّ ${row.challengesCompleted} تحدي`,
          points: row.points,
        }))
      : users.map((u) => ({
          id: u.id,
          name: `${u.firstName} ${u.lastName}`.trim() || "مستخدم",
          subtitle: `${u.zoneNameAr}${u.age ? ` • ${u.age} سنة` : ""}`,
          phone: u.phone,
        }));

  function runDraw() {
    if (candidates.length === 0 || drawing) return;
    setDrawing(true);
    setWinner(null);
    setNotifyMsg("");

    const totalTicks = 22;
    let tick = 0;

    const step = () => {
      tick += 1;
      const randomItem = candidates[Math.floor(Math.random() * candidates.length)];
      setDisplayName(randomItem.name);

      if (tick >= totalTicks) {
        const picked = candidates[Math.floor(Math.random() * candidates.length)];
        setWinner(picked);
        setDisplayName(picked.name);
        setDrawing(false);
        const now = new Date();
        const at = `${String(now.getHours()).padStart(2, "0")}:${String(now.getMinutes()).padStart(2, "0")}`;
        setHistory((prev) => [
          {
            name: picked.name,
            at,
            pool: poolMode === "challenge" ? "تحدي الاستغفار" : "جميع المستخدمين",
          },
          ...prev.slice(0, 9),
        ]);
        return;
      }

      const delay = 55 + Math.floor((tick / totalTicks) ** 2 * 180);
      timerRef.current = window.setTimeout(step, delay);
    };

    step();
  }

  async function notifyWinner() {
    if (!winner) return;
    setNotifyBusy(true);
    setNotifyMsg("");
    try {
      const res = await fetch("/api/push", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          action: "send",
          password: password.trim(),
          title: "🎉 مبارك الفوز!",
          body: `ألف مبروك ${winner.name}! تم اختيارك فائزاً في السحب العشوائي لتطبيق يقين — تواصل معنا لاستلام هديتك.`,
          targetMode: "users",
          targetUserIds: [winner.id],
        }),
      });
      const data = (await res.json()) as { sent?: number; error?: string };
      if (!res.ok) {
        setNotifyMsg(data.error ?? "تعذر إرسال الإشعار للفائز.");
      } else {
        setNotifyMsg(`✅ تم إرسال إشعار التهنئة إلى ${winner.name} (${data.sent ?? 0} جهاز).`);
        onSent();
      }
    } catch {
      setNotifyMsg("حدث خطأ في الشبكة أثناء إرسال الإشعار.");
    } finally {
      setNotifyBusy(false);
    }
  }

  async function sendScheduleNow(item: ScheduledPushItem) {
    setSchedStatus(`جارٍ إرسال «${item.title}»…`);
    try {
      const res = await fetch("/api/push", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          action: "send",
          password: password.trim(),
          title: item.title,
          body: item.body,
          targetMode: "all",
        }),
      });
      const data = (await res.json()) as { sent?: number; matchedDevices?: number; error?: string };
      if (!res.ok) {
        setSchedStatus(data.error ?? "تعذر الإرسال.");
      } else {
        setSchedStatus(`✅ تم إرسال «${item.title}» إلى ${data.sent ?? 0} من أصل ${data.matchedDevices ?? 0} جهاز.`);
        onSent();
      }
    } catch {
      setSchedStatus("حدث خطأ في الشبكة.");
    }
  }

  function addSchedule() {
    if (!newTitle.trim() || !newBody.trim()) return;
    const item: ScheduledPushItem = {
      id: `sched-${Date.now()}`,
      time: newTime,
      title: newTitle.trim(),
      body: newBody.trim(),
      enabled: true,
    };
    persistSchedules([item, ...schedules]);
    setNewTitle("");
    setNewBody("");
  }

  return (
    <div style={{ display: "grid", gap: 14 }}>
      {/* Random Winner Draw Card */}
      <section className="admin-ads-card" style={{ display: "grid", gap: 14 }}>
        <div>
          <h1 style={{ margin: 0 }}>🎲 السحب العشوائي للفائزين</h1>
          <p className="muted" style={{ margin: "4px 0 0" }}>
            اختر مصدر المشاركين ثم ابدأ السحب بأنيميشن احترافي مع إمكانية إرسال تهنئة فورية للفائز.
          </p>
        </div>

        <div className="index-segmented" role="tablist" aria-label="مصدر السحب">
          <button
            type="button"
            className={poolMode === "all" ? "active" : ""}
            onClick={() => setPoolMode("all")}
          >
            جميع المستخدمين ({users.length})
          </button>
          <button
            type="button"
            className={poolMode === "challenge" ? "active" : ""}
            onClick={() => setPoolMode("challenge")}
          >
            متصدرو الاستغفار ({leaderboard.length})
          </button>
        </div>

        <div
          style={{
            padding: "24px 16px",
            borderRadius: 18,
            border: winner ? "2px solid var(--gold)" : "1px solid var(--border-strong)",
            background: winner
              ? "radial-gradient(circle at 50% 0%, rgba(226,194,117,0.22), var(--surface2))"
              : "var(--surface2)",
            textAlign: "center",
            display: "grid",
            gap: 8,
            transition: "all 0.25s ease",
          }}
        >
          <span style={{ fontSize: 12, fontWeight: 700, color: "var(--gold)" }}>
            {drawing ? "⏳ جارٍ السحب…" : winner ? "🏆 الفائز في السحب" : "جاهز لبدء السحب"}
          </span>
          <strong
            style={{
              fontSize: winner ? 26 : 22,
              color: winner ? "var(--gold)" : "var(--heading)",
              minHeight: 34,
            }}
          >
            {displayName || (candidates.length > 0 ? "اضغط زر ابدأ السحب" : "لا يوجد مشاركون في هذه القائمة")}
          </strong>
          {winner && (
            <div style={{ display: "grid", gap: 4, fontSize: 13 }}>
              <small className="muted">{winner.subtitle}</small>
              {winner.phone && (
                <small style={{ color: "var(--heading)", fontWeight: 700 }}>📞 {winner.phone}</small>
              )}
              {typeof winner.points === "number" && (
                <small style={{ color: "var(--gold)", fontWeight: 800 }}>⭐ {winner.points} نقطة</small>
              )}
            </div>
          )}
        </div>

        <div style={{ display: "flex", flexWrap: "wrap", gap: 8 }}>
          <button
            type="button"
            className="primary-button"
            disabled={drawing || candidates.length === 0}
            onClick={runDraw}
            style={{ flex: "1 1 180px" }}
          >
            {drawing ? "⏳ جارٍ الاختيار…" : winner ? "🔄 إعادة السحب" : "🎲 ابدأ السحب الآن"}
          </button>
          {winner && (
            <button
              type="button"
              className="secondary-button"
              disabled={notifyBusy}
              onClick={() => void notifyWinner()}
              style={{ flex: "1 1 180px" }}
            >
              {notifyBusy ? "جارٍ الإرسال…" : "🎉 إرسال إشعار للفائز"}
            </button>
          )}
        </div>

        {notifyMsg && <p className="notice">{notifyMsg}</p>}

        {history.length > 0 && (
          <div style={{ display: "grid", gap: 6 }}>
            <small className="muted" style={{ fontWeight: 700 }}>سجل الفائزين في هذه الجلسة:</small>
            {history.map((h, i) => (
              <div
                key={`${h.name}-${i}`}
                style={{
                  display: "flex",
                  justifyContent: "space-between",
                  padding: "7px 11px",
                  borderRadius: 10,
                  border: "1px solid var(--border)",
                  background: "var(--surface)",
                  fontSize: 12.5,
                }}
              >
                <strong>🏆 {h.name}</strong>
                <small className="muted">
                  {h.pool} • {h.at}
                </small>
              </div>
            ))}
          </div>
        )}
      </section>

      {/* Scheduled Notifications Manager */}
      <section className="admin-ads-card" style={{ display: "grid", gap: 12 }}>
        <div>
          <h2 style={{ margin: 0 }}>⏰ قوالب وجدولة الإشعارات اليومية</h2>
          <small className="muted">
            احفظ قوالبك اليومية (أذكار الصباح/المساء، آية الكرسي) وأرسلها بضغطة واحدة. للتشغيل التلقائي الكامل في الساعة المحددة، يمكنك ربط Render Cron Job بمسار <code>/api/push</code>.
          </small>
        </div>

        {schedStatus && <p className="notice">{schedStatus}</p>}

        <div style={{ display: "grid", gap: 8 }}>
          {schedules.map((s) => (
            <div
              key={s.id}
              style={{
                display: "flex",
                flexWrap: "wrap",
                alignItems: "center",
                justifyContent: "space-between",
                gap: 10,
                padding: 12,
                borderRadius: 14,
                border: "1px solid var(--border)",
                background: "var(--surface2)",
              }}
            >
              <div style={{ flex: "1 1 200px", minWidth: 0 }}>
                <strong style={{ color: "var(--heading)", fontSize: 14 }}>
                  🕐 {s.time} — {s.title}
                </strong>
                <small className="muted" style={{ display: "block", marginTop: 2 }}>
                  {s.body}
                </small>
              </div>
              <div style={{ display: "flex", gap: 6, flexShrink: 0 }}>
                <button
                  type="button"
                  className="primary-button"
                  style={{ padding: "6px 12px", fontSize: 12 }}
                  onClick={() => void sendScheduleNow(s)}
                >
                  إرسال الآن
                </button>
                <button
                  type="button"
                  className="secondary-button"
                  style={{ padding: "6px 10px", fontSize: 12 }}
                  onClick={() => persistSchedules(schedules.filter((x) => x.id !== s.id))}
                >
                  حذف
                </button>
              </div>
            </div>
          ))}
        </div>

        <div
          style={{
            display: "grid",
            gap: 8,
            padding: 12,
            borderRadius: 14,
            border: "1px dashed var(--border-strong)",
            background: "var(--surface)",
          }}
        >
          <strong style={{ fontSize: 13, color: "var(--gold)" }}>+ إضافة قالب إشعار يومي جديد</strong>
          <div style={{ display: "grid", gridTemplateColumns: "110px 1fr", gap: 8 }}>
            <input type="time" value={newTime} onChange={(e) => setNewTime(e.target.value)} />
            <input
              type="text"
              placeholder="عنوان الإشعار"
              value={newTitle}
              onChange={(e) => setNewTitle(e.target.value)}
            />
          </div>
          <textarea
            rows={2}
            placeholder="نص الإشعار…"
            value={newBody}
            onChange={(e) => setNewBody(e.target.value)}
          />
          <button type="button" className="secondary-button" onClick={addSchedule}>
            حفظ القالب
          </button>
        </div>
      </section>
    </div>
  );
}
