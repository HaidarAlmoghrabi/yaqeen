"use client";

import { useMemo, useState } from "react";
import type { SocialClickRow, SocialPlatform } from "../api/social-clicks/route";

type UserSocialSummary = {
  userId: string;
  userName: string;
  instagram: number;
  whatsapp: number;
  telegram: number;
  total: number;
  lastAt: number;
  lastPlatform: SocialPlatform;
};

function formatDateTime(ts: number): string {
  const d = new Date(ts);
  const day = String(d.getDate()).padStart(2, "0");
  const mon = String(d.getMonth() + 1).padStart(2, "0");
  const yr = d.getFullYear();
  const time = new Intl.DateTimeFormat("ar-SY", {
    hour: "2-digit",
    minute: "2-digit",
    hour12: true,
    numberingSystem: "latn",
  }).format(d);
  return `${day}/${mon}/${yr} • ${time}`;
}

function platformLabel(p: SocialPlatform): string {
  if (p === "instagram") return "انستغرام";
  if (p === "whatsapp") return "واتساب";
  return "تليجرام";
}

export function SocialClicksPanel({
  items,
  persistent,
  loading,
  onRefresh,
}: {
  items: SocialClickRow[];
  persistent: boolean | null;
  loading: boolean;
  onRefresh: () => void;
}) {
  const [filter, setFilter] = useState<"all" | SocialPlatform>("all");

  const { totals, userCards } = useMemo(() => {
    const t = { instagram: 0, whatsapp: 0, telegram: 0, all: 0 };
    const map = new Map<string, UserSocialSummary>();

    for (const row of items) {
      t[row.platform] += 1;
      t.all += 1;

      const existing = map.get(row.userId) ?? {
        userId: row.userId,
        userName: row.userName || "زائر غير مسجّل",
        instagram: 0,
        whatsapp: 0,
        telegram: 0,
        total: 0,
        lastAt: row.clickedAt,
        lastPlatform: row.platform,
      };

      if (row.userName && existing.userName === "زائر غير مسجّل") {
        existing.userName = row.userName;
      }
      existing[row.platform] += 1;
      existing.total += 1;
      if (row.clickedAt >= existing.lastAt) {
        existing.lastAt = row.clickedAt;
        existing.lastPlatform = row.platform;
      }
      map.set(row.userId, existing);
    }

    const cards = Array.from(map.values()).sort((a, b) => b.lastAt - a.lastAt);
    return { totals: t, userCards: cards };
  }, [items]);

  const visibleCards = useMemo(() => {
    if (filter === "all") return userCards;
    return userCards.filter((c) => c[filter] > 0);
  }, [userCards, filter]);

  return (
    <section className="admin-ads-card" style={{ display: "grid", gap: 14 }}>
      <div className="settings-card-head">
        <div>
          <h1 style={{ margin: 0 }}>📱 سجل النقرات على التواصل</h1>
          <p className="muted" style={{ margin: "4px 0 0" }}>
            يعرض لكل شخص كرت خاص يوضح إذا ضغط على واتساب أو تليجرام أو انستغرام وعدد المرات وآخر وقت.
          </p>
        </div>
        <button type="button" className="secondary-button" disabled={loading} onClick={onRefresh}>
          {loading ? "تحديث…" : "↻ تحديث"}
        </button>
      </div>

      {persistent === false && (
        <p className="error-message" role="alert" style={{ margin: 0 }}>
          تنبيه: جدول <code>social_clicks</code> غير منشأ في Supabase بعد — يتم الحفظ مؤقتاً في الذاكرة حالياً.
        </p>
      )}

      {/* Totals KPI Cards */}
      <div
        style={{
          display: "grid",
          gridTemplateColumns: "repeat(auto-fit, minmax(120px, 1fr))",
          gap: 8,
        }}
      >
        <div
          style={{
            padding: 12,
            borderRadius: 14,
            border: "1px solid rgba(225,48,108,0.45)",
            background: "rgba(225,48,108,0.1)",
            textAlign: "center",
          }}
        >
          <small style={{ color: "#f472b6", fontWeight: 700, display: "block" }}>انستغرام</small>
          <strong style={{ fontSize: 22, color: "var(--heading)" }}>{totals.instagram}</strong>
        </div>
        <div
          style={{
            padding: 12,
            borderRadius: 14,
            border: "1px solid rgba(37,211,102,0.45)",
            background: "rgba(37,211,102,0.1)",
            textAlign: "center",
          }}
        >
          <small style={{ color: "#3cd89c", fontWeight: 700, display: "block" }}>واتساب</small>
          <strong style={{ fontSize: 22, color: "var(--heading)" }}>{totals.whatsapp}</strong>
        </div>
        <div
          style={{
            padding: 12,
            borderRadius: 14,
            border: "1px solid rgba(42,171,238,0.45)",
            background: "rgba(42,171,238,0.1)",
            textAlign: "center",
          }}
        >
          <small style={{ color: "#38bdf8", fontWeight: 700, display: "block" }}>تليجرام</small>
          <strong style={{ fontSize: 22, color: "var(--heading)" }}>{totals.telegram}</strong>
        </div>
        <div
          style={{
            padding: 12,
            borderRadius: 14,
            border: "1px solid var(--gold-soft)",
            background: "var(--gold-bg)",
            textAlign: "center",
          }}
        >
          <small style={{ color: "var(--gold)", fontWeight: 700, display: "block" }}>إجمالي الأشخاص</small>
          <strong style={{ fontSize: 22, color: "var(--heading)" }}>{userCards.length}</strong>
        </div>
      </div>

      {/* Platform Filter */}
      <div className="index-segmented" role="tablist" aria-label="تصفية حسب المنصة">
        <button type="button" className={filter === "all" ? "active" : ""} onClick={() => setFilter("all")}>
          الكل ({userCards.length})
        </button>
        <button type="button" className={filter === "whatsapp" ? "active" : ""} onClick={() => setFilter("whatsapp")}>
          واتساب
        </button>
        <button type="button" className={filter === "telegram" ? "active" : ""} onClick={() => setFilter("telegram")}>
          تليجرام
        </button>
        <button type="button" className={filter === "instagram" ? "active" : ""} onClick={() => setFilter("instagram")}>
          انستغرام
        </button>
      </div>

      {/* Per-user cards */}
      {visibleCards.length === 0 ? (
        <p className="muted" style={{ textAlign: "center", margin: "12px 0" }}>
          لا توجد نقرات مسجّلة حتى الآن.
        </p>
      ) : (
        <div style={{ display: "grid", gap: 10, maxHeight: 480, overflowY: "auto" }}>
          {visibleCards.map((u) => (
            <article
              key={u.userId}
              style={{
                padding: 13,
                borderRadius: 15,
                border: "1px solid var(--border-strong)",
                background: "var(--surface2)",
                display: "grid",
                gap: 9,
              }}
            >
              <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", gap: 8 }}>
                <div>
                  <strong style={{ color: "var(--heading)", fontSize: 15 }}>{u.userName}</strong>
                  <small className="muted" style={{ display: "block", fontSize: 11.5 }}>
                    آخر ضغطة: {platformLabel(u.lastPlatform)} • {formatDateTime(u.lastAt)}
                  </small>
                </div>
                <span
                  style={{
                    padding: "4px 10px",
                    borderRadius: 99,
                    fontSize: 11.5,
                    fontWeight: 800,
                    background: "var(--gold-bg)",
                    color: "var(--gold)",
                    border: "1px solid var(--gold-soft)",
                    whiteSpace: "nowrap",
                  }}
                >
                  {u.total} {u.total === 1 ? "ضغطة" : "ضغطات"}
                </span>
              </div>

              <div style={{ display: "flex", flexWrap: "wrap", gap: 6 }}>
                <span
                  style={{
                    padding: "4px 10px",
                    borderRadius: 99,
                    fontSize: 11.5,
                    fontWeight: 700,
                    border: `1px solid ${u.whatsapp > 0 ? "rgba(37,211,102,0.5)" : "var(--border)"}`,
                    background: u.whatsapp > 0 ? "rgba(37,211,102,0.14)" : "transparent",
                    color: u.whatsapp > 0 ? "#3cd89c" : "var(--muted)",
                  }}
                >
                  {u.whatsapp > 0 ? `✓ واتساب (${u.whatsapp})` : "واتساب: لم يضغط"}
                </span>
                <span
                  style={{
                    padding: "4px 10px",
                    borderRadius: 99,
                    fontSize: 11.5,
                    fontWeight: 700,
                    border: `1px solid ${u.telegram > 0 ? "rgba(42,171,238,0.5)" : "var(--border)"}`,
                    background: u.telegram > 0 ? "rgba(42,171,238,0.14)" : "transparent",
                    color: u.telegram > 0 ? "#38bdf8" : "var(--muted)",
                  }}
                >
                  {u.telegram > 0 ? `✓ تليجرام (${u.telegram})` : "تليجرام: لم يضغط"}
                </span>
                <span
                  style={{
                    padding: "4px 10px",
                    borderRadius: 99,
                    fontSize: 11.5,
                    fontWeight: 700,
                    border: `1px solid ${u.instagram > 0 ? "rgba(225,48,108,0.5)" : "var(--border)"}`,
                    background: u.instagram > 0 ? "rgba(225,48,108,0.14)" : "transparent",
                    color: u.instagram > 0 ? "#f472b6" : "var(--muted)",
                  }}
                >
                  {u.instagram > 0 ? `✓ انستغرام (${u.instagram})` : "انستغرام: لم يضغط"}
                </span>
              </div>
            </article>
          ))}
        </div>
      )}
    </section>
  );
}
