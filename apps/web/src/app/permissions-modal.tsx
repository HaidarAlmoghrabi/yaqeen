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
      };

  async function handleEnable() {
    if (busy) return;
    setBusy(true);
    setGpsError("");
    try {
      const res = await onActivateAll();
      if (res.locationOk) {
        onDismiss();
      } else {
        setGpsError(L.deniedHint);
      }
    } catch {
      setGpsError(L.deniedHint);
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
          <p className="error-message" role="alert" style={{ margin: 0, textAlign: "center", fontSize: 12.5 }}>
            {gpsError}
          </p>
        )}

        <div className="permissions-actions">
          <button type="button" className="primary-button" disabled={busy} onClick={() => void handleEnable()}>
            {busy ? L.allowing : L.allowBtn}
          </button>
        </div>
      </section>
    </div>
  );
}
