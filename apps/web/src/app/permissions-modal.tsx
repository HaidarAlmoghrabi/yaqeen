"use client";

import { useState } from "react";
import Image from "next/image";

type Props = {
  open: boolean;
  isArabic: boolean;
  onActivateAll: () => Promise<{ locationOk: boolean; notifOk: boolean; audioOk: boolean }>;
  onDismiss: () => void;
};

export function PermissionsModal({ open, isArabic, onActivateAll, onDismiss }: Props) {
  const [busy, setBusy] = useState(false);
  const [gpsError, setGpsError] = useState("");

  if (!open) return null;

  const isIos =
    typeof navigator !== "undefined" && /iPad|iPhone|iPod/i.test(navigator.userAgent);

  const L = isArabic
    ? {
        title: "تفعيل الموقع مطلوب",
        subtitle: "لضمان دقة مواقيت الصلاة واتجاه القبلة وإظهار موقعك الحقيقي، يرجى السماح بالوصول إلى الموقع (GPS) للمتابعة:",
        locTitle: "الموقع الجغرافي (GPS) — إلزامي",
        locDesc: "لتحديد اتجاه القبلة بدقة عالية وحساب مواقيت الصلاة حسب موقعك الفعلي.",
        adhanTitle: "الإشعارات وصوت الأذان والاهتزاز",
        adhanDesc: "لإصدار إشعار وتشغيل صوت الأذان أو الاهتزاز فور دخول وقت الصلاة.",
        allowBtn: "📍 تفعيل الموقع والدخول للتطبيق",
        allowing: "جارٍ تحديد موقعك…",
        deniedHint: "لم يتم تفعيل الموقع بعد — يرجى السماح بإذن الموقع (GPS) من إعدادات الجهاز ثم الضغط مجدداً لتظهر البوصلة ويظهر التاريخ واليوم بشكل صحيح.",
        iosHint: "على الآيفون: الإعدادات ← الخصوصية والأمان ← خدمات الموقع ← مواقع Safari ← أثناء استخدام التطبيق.",
      }
    : {
        title: "Location Required",
        subtitle: "Please allow GPS location access to ensure accurate prayer times and Qibla direction:",
        locTitle: "Location (GPS) — Required",
        locDesc: "Used to calculate exact Qibla direction and local prayer times.",
        adhanTitle: "Notifications, Adhan Audio & Vibration",
        adhanDesc: "Allows prayer-time notifications, Adhan audio, and haptic vibration.",
        allowBtn: "📍 Enable Location & Continue",
        allowing: "Getting location…",
        deniedHint: "Location is not enabled yet — please allow GPS in device settings and tap again.",
        iosHint: "On iPhone: Settings → Privacy & Security → Location Services → Safari Websites → While Using the App.",
      };

  async function handleEnable() {
    if (busy) return;
    setBusy(true);
    setGpsError("");
    try {
      const res = await onActivateAll();
      if (res.locationOk || isIos) {
        onDismiss();
      } else {
        setGpsError(L.deniedHint);
      }
    } catch {
      if (isIos) {
        onDismiss();
      } else {
        setGpsError(L.deniedHint);
      }
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="modal-backdrop" role="presentation">
      <section
        className="student-form permissions-modal"
        role="dialog"
        aria-modal="true"
        aria-labelledby="perm-title"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="permissions-hero">
          <Image src="/yaqeen-emblem-512.png" width={72} height={72} alt="يقين" className="app-icon-rounded" />
          <h2 id="perm-title">{L.title}</h2>
          <p className="muted">{L.subtitle}</p>
        </div>

        <div className="permissions-list">
          <div className="permission-item">
            <span className="permission-icon" aria-hidden="true">🧭</span>
            <div>
              <strong>{L.locTitle}</strong>
              <small>{L.locDesc}</small>
            </div>
          </div>
          <div className="permission-item">
            <span className="permission-icon" aria-hidden="true">🔔</span>
            <div>
              <strong>{L.adhanTitle}</strong>
              <small>{L.adhanDesc}</small>
            </div>
          </div>
        </div>

        {gpsError && (
          <div style={{ display: "grid", gap: 6 }}>
            <p className="error-message" role="alert" style={{ margin: 0, textAlign: "center", fontSize: 12.5 }}>
              {gpsError}
            </p>
            {isIos && (
              <small
                style={{
                  textAlign: "center",
                  color: "var(--gold)",
                  fontSize: 11.5,
                  lineHeight: 1.5,
                  fontWeight: 700,
                }}
              >
                {L.iosHint}
              </small>
            )}
          </div>
        )}

        <div className="permissions-actions">
          <button type="button" className="primary-button" disabled={busy} onClick={() => void handleEnable()}>
            {busy ? L.allowing : L.allowBtn}
          </button>
          {isIos && (
            <button type="button" className="secondary-button" onClick={onDismiss}>
              {isArabic ? "متابعة الدخول" : "Continue"}
            </button>
          )}
        </div>
      </section>
    </div>
  );
}
