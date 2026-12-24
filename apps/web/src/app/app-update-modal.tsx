"use client";

import { memo, useEffect, useState } from "react";

export const AppUpdateModal = memo(function AppUpdateModal({
  open,
  versionName,
  apkUrl,
  isArabic,
  onClose,
}: {
  open: boolean;
  versionName: string;
  apkUrl: string;
  isArabic: boolean;
  onClose: () => void;
}) {
  const [elapsedSec, setElapsedSec] = useState(0);

  useEffect(() => {
    if (!open) {
      setElapsedSec(0);
      return;
    }
    const id = window.setInterval(() => {
      setElapsedSec((s) => s + 1);
    }, 1000);
    return () => window.clearInterval(id);
  }, [open]);

  if (!open) return null;

  // Smooth asymptotic progress curve: reaches 92% around ~12s
  const visualPct = Math.min(94, Math.round(18 + (1 - Math.exp(-elapsedSec / 4.5)) * 76));
  const step = elapsedSec < 3 ? 1 : elapsedSec < 9 ? 2 : 3;

  return (
    <div className="modal-backdrop" role="presentation" onClick={onClose}>
      <section
        className="student-form"
        role="dialog"
        aria-modal="true"
        aria-labelledby="app-update-modal-title"
        style={{
          width: "min(100%, 420px)",
          display: "grid",
          gap: 14,
          padding: "18px 16px",
          borderRadius: 22,
          border: "1.5px solid var(--gold-soft)",
        }}
        onClick={(e) => e.stopPropagation()}
      >
        <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", gap: 8 }}>
          <div>
            <h3 id="app-update-modal-title" style={{ margin: 0, color: "var(--gold)", fontSize: 17 }}>
              {isArabic ? `🚀 تحديث يقين (v${versionName})` : `🚀 Updating Yaqeen (v${versionName})`}
            </h3>
            <small className="muted">
              {isArabic
                ? "حجم الملف ~1.8 MB • الوقت المتوقع: 5–15 ثانية"
                : "Size ~1.8 MB • Estimated wait: 5–15 seconds"}
            </small>
          </div>
          <button type="button" className="sheet-close" aria-label={isArabic ? "إغلاق" : "Close"} onClick={onClose}>
            ✕
          </button>
        </div>

        {/* Visual Progress Bar */}
        <div style={{ display: "grid", gap: 6 }}>
          <div style={{ display: "flex", justifyContent: "space-between", fontSize: 12, fontWeight: 700 }}>
            <span style={{ color: "var(--heading)" }}>
              {step === 1
                ? isArabic ? "1/3 الاتصال وتجهيز الحزمة…" : "1/3 Connecting…"
                : step === 2
                  ? isArabic ? "2/3 جارٍ تنزيل التحديث…" : "2/3 Downloading APK…"
                  : isArabic ? "3/3 فتح نافذة التثبيت تلقائياً…" : "3/3 Launching installer…"}
            </span>
            <span style={{ color: "var(--gold)" }} dir="ltr">
              {visualPct}% • {elapsedSec}s
            </span>
          </div>
          <div
            style={{
              height: 10,
              borderRadius: 999,
              background: "var(--surface-muted)",
              border: "1px solid var(--border)",
              overflow: "hidden",
            }}
          >
            <div
              style={{
                height: "100%",
                width: `${visualPct}%`,
                borderRadius: 999,
                background: "linear-gradient(90deg, #d4aa47, #f3da97)",
                transition: "width 0.8s ease",
              }}
            />
          </div>
        </div>

        <p className="muted" style={{ margin: 0, fontSize: 12, lineHeight: 1.65 }}>
          {isArabic
            ? "يرجى الانتظار لحظات؛ بمجرد اكتمال التنزيل ستظهر لك شاشة نظام أندرويد — اضغط «تثبيت / تحديث» دون حذف التطبيق."
            : "Please wait a few seconds; Android's installer will pop up automatically — tap Install/Update without uninstalling."}
        </p>

        {elapsedSec >= 9 && (
          <a
            href={apkUrl}
            download="yaqeen.apk"
            className="primary-button"
            style={{ textAlign: "center", textDecoration: "none", justifyContent: "center" }}
          >
            {isArabic ? "📥 تنزيل مباشر عبر المتصفح (إن تأخر)" : "📥 Direct Browser Download"}
          </a>
        )}
      </section>
    </div>
  );
});
