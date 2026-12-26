"use client";

import { FormEvent, useCallback, useEffect, useState } from "react";
import type { AppReleaseRecord } from "../lib/supabase-store";

const DEFAULT_APK_URL = "https://yaqeen-44xu.onrender.com/api/download-apk";

function formatDate(ms: number): string {
  try {
    return new Intl.DateTimeFormat("ar-SY", {
      year: "numeric",
      month: "2-digit",
      day: "2-digit",
      hour: "2-digit",
      minute: "2-digit",
    }).format(new Date(ms));
  } catch {
    return new Date(ms).toLocaleString();
  }
}

export function VersionsPanel({ password }: { password: string }) {
  const [active, setActive] = useState<AppReleaseRecord | null>(null);
  const [history, setHistory] = useState<AppReleaseRecord[]>([]);
  const [loading, setLoading] = useState(false);
  const [busy, setBusy] = useState(false);
  const [status, setStatus] = useState("");
  const [error, setError] = useState("");

  const [versionName, setVersionName] = useState("");
  const [versionCode, setVersionCode] = useState<number>(19);
  const [apkUrl, setApkUrl] = useState(DEFAULT_APK_URL);
  const [notesAr, setNotesAr] = useState("");
  const [notifyAll, setNotifyAll] = useState(true);

  const loadVersions = useCallback(async () => {
    if (!password.trim()) return;
    setLoading(true);
    try {
      const res = await fetch("/api/app-version", {
        method: "POST",
        cache: "no-store",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ action: "list", password: password.trim() }),
      });
      const data = (await res.json()) as {
        ok?: boolean;
        active?: AppReleaseRecord;
        history?: AppReleaseRecord[];
        error?: string;
      };
      if (res.ok && data.ok) {
        setActive(data.active ?? null);
        setHistory(data.history ?? []);
        if (data.active) {
          setVersionCode(data.active.versionCode + 1);
          const parts = data.active.versionName.split(".");
          if (parts.length === 3 && /^\d+$/.test(parts[2])) {
            setVersionName(`${parts[0]}.${parts[1]}.${Number(parts[2]) + 1}`);
          } else {
            setVersionName("");
          }
        }
      }
    } catch {
      setError("تعذر تحميل سجل الإصدارات.");
    } finally {
      setLoading(false);
    }
  }, [password]);

  useEffect(() => {
    void loadVersions();
  }, [loadVersions]);

  async function handlePublish(e: FormEvent) {
    e.preventDefault();
    if (busy) return;
    setBusy(true);
    setError("");
    setStatus("");
    try {
      const res = await fetch("/api/app-version", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          action: "publish",
          password: password.trim(),
          versionName: versionName.trim(),
          versionCode,
          apkUrl: apkUrl.trim() || DEFAULT_APK_URL,
          notesAr: notesAr.trim(),
        }),
      });
      const data = (await res.json()) as {
        ok?: boolean;
        active?: AppReleaseRecord;
        history?: AppReleaseRecord[];
        error?: string;
      };
      if (!res.ok || !data.ok) {
        setError(data.error ?? "تعذر إطلاق الإصدار.");
        return;
      }
      setActive(data.active ?? null);
      setHistory(data.history ?? []);
      setNotesAr("");

      let pushMsg = "";
      if (notifyAll && data.active) {
        try {
          const pushRes = await fetch("/api/push", {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({
              action: "send",
              password: password.trim(),
              title: `🚀 تحديث جديد لتطبيق يقين (v${data.active.versionName})`,
              body:
                data.active.notesAr ||
                `يتوفر الآن الإصدار الجديد v${data.active.versionName} — افتح التطبيق للتحديث.`,
              targetMode: "all",
            }),
          });
          if (pushRes.ok) {
            const pData = (await pushRes.json()) as { sent?: number };
            pushMsg = ` وتم إرسال إشعار التحديث إلى ${pData.sent ?? 0} جهاز.`;
          }
        } catch {}
      }

      setStatus(
        `✅ تم إطلاق الإصدار v${data.active?.versionName} (${data.active?.versionCode}) وحفظه في السجل${pushMsg}`,
      );
      if (data.active) {
        setVersionCode(data.active.versionCode + 1);
        const parts = data.active.versionName.split(".");
        if (parts.length === 3 && /^\d+$/.test(parts[2])) {
          setVersionName(`${parts[0]}.${parts[1]}.${Number(parts[2]) + 1}`);
        }
      }
    } catch {
      setError("حدث خطأ في الشبكة.");
    } finally {
      setBusy(false);
    }
  }

  async function handleActivate(id: string) {
    if (busy) return;
    setBusy(true);
    setError("");
    setStatus("");
    try {
      const res = await fetch("/api/app-version", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ action: "activate", password: password.trim(), id }),
      });
      const data = (await res.json()) as {
        ok?: boolean;
        active?: AppReleaseRecord;
        history?: AppReleaseRecord[];
        error?: string;
      };
      if (!res.ok || !data.ok) {
        setError(data.error ?? "تعذر التفعيل.");
        return;
      }
      setActive(data.active ?? null);
      setHistory(data.history ?? []);
      setStatus(`✅ تم تفعيل الإصدار v${data.active?.versionName} كإصدار حالي.`);
    } finally {
      setBusy(false);
    }
  }

  async function handleDelete(id: string) {
    if (busy) return;
    setBusy(true);
    setError("");
    setStatus("");
    try {
      const res = await fetch("/api/app-version", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ action: "delete", password: password.trim(), id }),
      });
      const data = (await res.json()) as {
        ok?: boolean;
        active?: AppReleaseRecord;
        history?: AppReleaseRecord[];
        error?: string;
      };
      if (!res.ok || !data.ok) {
        setError(data.error ?? "تعذر الحذف.");
        return;
      }
      setActive(data.active ?? null);
      setHistory(data.history ?? []);
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="ht-shell">
      {/* Active Release Card */}
      <section className="admin-ads-card" style={{ display: "grid", gap: 10 }}>
        <div className="settings-card-head">
          <div>
            <h1 style={{ margin: 0 }}>🚀 إدارة وإطلاق الإصدارات</h1>
            <small className="muted">
              تحكّم بالإصدار النشط الذي يظهر للمستخدمين للتحديث، مع حفظ سجل كامل لجميع الإصدارات.
            </small>
          </div>
          <button
            type="button"
            className="secondary-button"
            disabled={loading}
            onClick={() => void loadVersions()}
          >
            {loading ? "جارٍ التحديث…" : "🔄 تحديث"}
          </button>
        </div>

        {active && (
          <div
            style={{
              padding: 12,
              borderRadius: 14,
              border: "1.5px solid var(--gold)",
              background: "var(--gold-bg)",
              display: "grid",
              gap: 4,
            }}
          >
            <div style={{ display: "flex", flexWrap: "wrap", justifyContent: "space-between", gap: 8 }}>
              <strong style={{ color: "var(--gold)", fontSize: 15 }}>
                🟢 الإصدار النشط حالياً: v{active.versionName} (Code: {active.versionCode})
              </strong>
              <small className="muted">{formatDate(active.releasedAt)}</small>
            </div>
            <small style={{ color: "var(--text)" }}>{active.notesAr}</small>
          </div>
        )}
      </section>

      {/* Publish New Release Form */}
      <form className="admin-ads-card" onSubmit={(e) => void handlePublish(e)}>
        <h2 style={{ margin: 0 }}>+ إطلاق نسخة جديدة</h2>

        <div className="history-filter-grid">
          <label>
            رقم النسخة (Version Name) *
            <input
              type="text"
              value={versionName}
              onChange={(e) => setVersionName(e.target.value)}
              placeholder="مثال: 2.3.14"
              required
            />
          </label>
          <label>
            رمز النسخة (Version Code) *
            <input
              type="number"
              min={1}
              value={versionCode}
              onChange={(e) => setVersionCode(Number(e.target.value))}
              required
            />
          </label>
        </div>

        <label>
          رابط ملف APK
          <input
            type="url"
            dir="ltr"
            value={apkUrl}
            onChange={(e) => setApkUrl(e.target.value)}
            placeholder={DEFAULT_APK_URL}
          />
        </label>

        <label>
          ملاحظات التحديث للمستخدمين
          <textarea
            rows={2}
            value={notesAr}
            onChange={(e) => setNotesAr(e.target.value)}
            placeholder="مثال: تحسينات في السرعة وإصلاح الإشعارات…"
          />
        </label>

        <label
          style={{
            display: "flex",
            alignItems: "center",
            gap: 8,
            cursor: "pointer",
            fontSize: 13,
          }}
        >
          <input
            type="checkbox"
            checked={notifyAll}
            onChange={(e) => setNotifyAll(e.target.checked)}
          />
          <span>إرسال إشعار فوري لجميع المستخدمين بتوفر التحديث الجديد</span>
        </label>

        {error && <p className="error-message">{error}</p>}
        {status && <p className="notice">{status}</p>}

        <button type="submit" className="primary-button" disabled={busy}>
          {busy ? "جارٍ الإطلاق…" : "🚀 إطلاق وتفعيل النسخة الآن"}
        </button>
      </form>

      {/* Version History Log */}
      <section className="admin-ads-card" style={{ display: "grid", gap: 10 }}>
        <h2 style={{ margin: 0 }}>📜 سجل الإصدارات المحفوظة ({history.length})</h2>
        {history.length === 0 ? (
          <p className="muted">لا توجد إصدارات مسجلة بعد.</p>
        ) : (
          <div style={{ display: "grid", gap: 8 }}>
            {history.map((item) => (
              <div
                key={item.id}
                style={{
                  display: "flex",
                  flexWrap: "wrap",
                  alignItems: "center",
                  justifyContent: "space-between",
                  gap: 10,
                  padding: 12,
                  borderRadius: 14,
                  border: item.isActive ? "1.5px solid var(--gold)" : "1px solid var(--border)",
                  background: item.isActive ? "var(--gold-bg)" : "var(--surface2)",
                }}
              >
                <div style={{ flex: "1 1 200px", minWidth: 0 }}>
                  <strong style={{ fontSize: 14, color: "var(--heading)" }}>
                    {item.isActive ? "🟢 " : ""}v{item.versionName} (Code: {item.versionCode})
                  </strong>
                  <small className="muted" style={{ display: "block", marginTop: 2 }}>
                    {formatDate(item.releasedAt)}
                  </small>
                  {item.notesAr && (
                    <small style={{ display: "block", marginTop: 4 }}>{item.notesAr}</small>
                  )}
                </div>
                <div style={{ display: "flex", gap: 6, flexShrink: 0 }}>
                  {!item.isActive && (
                    <>
                      <button
                        type="button"
                        className="primary-button"
                        disabled={busy}
                        style={{ padding: "6px 11px", fontSize: 12 }}
                        onClick={() => void handleActivate(item.id)}
                      >
                        تفعيل
                      </button>
                      <button
                        type="button"
                        className="secondary-button"
                        disabled={busy}
                        style={{ padding: "6px 10px", fontSize: 12 }}
                        onClick={() => void handleDelete(item.id)}
                      >
                        حذف
                      </button>
                    </>
                  )}
                </div>
              </div>
            ))}
          </div>
        )}
      </section>
    </div>
  );
}
