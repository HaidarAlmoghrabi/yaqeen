"use client";

import { useEffect, useState } from "react";

export type ScheduledPushItem = {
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

export function ScheduledPushPanel({
  password,
  onSent,
  onUseTemplate,
}: {
  password: string;
  onSent: () => void;
  onUseTemplate?: (title: string, body: string) => void;
}) {
  const [schedules, setSchedules] = useState<ScheduledPushItem[]>(DEFAULT_SCHEDULES);
  const [newTime, setNewTime] = useState("09:00");
  const [newTitle, setNewTitle] = useState("");
  const [newBody, setNewBody] = useState("");
  const [schedStatus, setSchedStatus] = useState("");
  const [sendingId, setSendingId] = useState<string | null>(null);
  const [showAddForm, setShowAddForm] = useState(false);

  useEffect(() => {
    try {
      const raw = localStorage.getItem(SCHED_KEY);
      if (raw) {
        const parsed = JSON.parse(raw) as ScheduledPushItem[];
        if (Array.isArray(parsed) && parsed.length > 0) {
          setSchedules(parsed);
        }
      }
    } catch {}
  }, []);

  const persistSchedules = (next: ScheduledPushItem[]) => {
    setSchedules(next);
    try {
      localStorage.setItem(SCHED_KEY, JSON.stringify(next));
    } catch {}
  };

  async function sendScheduleNow(item: ScheduledPushItem) {
    if (sendingId) return;
    setSendingId(item.id);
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
      const data = (await res.json()) as {
        sent?: number;
        matchedDevices?: number;
        error?: string;
      };
      if (!res.ok) {
        setSchedStatus(data.error ?? "تعذر الإرسال.");
      } else {
        setSchedStatus(
          `✅ تم إرسال «${item.title}» إلى ${data.sent ?? 0} من أصل ${data.matchedDevices ?? 0} جهاز.`,
        );
        onSent();
      }
    } catch {
      setSchedStatus("حدث خطأ في الشبكة.");
    } finally {
      setSendingId(null);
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
    setShowAddForm(false);
    setSchedStatus(`✅ تم حفظ القالب «${item.title}».`);
  }

  return (
    <section className="admin-ads-card" style={{ display: "grid", gap: 12 }}>
      <div className="settings-card-head">
        <div>
          <h2 style={{ margin: 0 }}>⏰ قوالب وجدولة الإشعارات اليومية</h2>
          <small className="muted">
            احفظ قوالبك اليومية واملأها في النموذج أعلاه أو أرسلها مباشرة لجميع المستخدمين بضغطة واحدة.
          </small>
        </div>
        <button
          type="button"
          className="secondary-button"
          onClick={() => setShowAddForm((v) => !v)}
        >
          {showAddForm ? "إغلاق ✕" : "+ قالب جديد"}
        </button>
      </div>

      {schedStatus && <p className="notice">{schedStatus}</p>}

      {showAddForm && (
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
          <strong style={{ fontSize: 13, color: "var(--gold)" }}>
            + إضافة قالب إشعار يومي جديد
          </strong>
          <div
            style={{
              display: "grid",
              gridTemplateColumns: "repeat(auto-fit, minmax(150px, 1fr))",
              gap: 8,
            }}
          >
            <input
              type="time"
              value={newTime}
              onChange={(e) => setNewTime(e.target.value)}
            />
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
          <button
            type="button"
            className="primary-button"
            disabled={!newTitle.trim() || !newBody.trim()}
            onClick={addSchedule}
          >
            حفظ القالب
          </button>
        </div>
      )}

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
              <small className="muted" style={{ display: "block", marginTop: 3, lineHeight: 1.5 }}>
                {s.body}
              </small>
            </div>
            <div style={{ display: "flex", flexWrap: "wrap", gap: 6, flexShrink: 0 }}>
              {onUseTemplate && (
                <button
                  type="button"
                  className="secondary-button"
                  style={{ padding: "6px 10px", fontSize: 12 }}
                  onClick={() => {
                    onUseTemplate(s.title, s.body);
                    setSchedStatus(`✏️ تم تعبئة «${s.title}» في نموذج الإرسال أعلاه.`);
                  }}
                >
                  تعبئة ✏️
                </button>
              )}
              <button
                type="button"
                className="primary-button"
                disabled={sendingId === s.id}
                style={{ padding: "6px 12px", fontSize: 12 }}
                onClick={() => void sendScheduleNow(s)}
              >
                {sendingId === s.id ? "جارٍ الإرسال…" : "إرسال الآن"}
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
    </section>
  );
}
