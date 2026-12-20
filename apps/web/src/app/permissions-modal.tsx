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

  if (!open) return null;

  const L = isArabic
    ? {
        title: "أهلاً بك في يقين",
        subtitle: "للحصول على أفضل تجربة دقيقة في الأذان والقبلة، نحتاج إذنك لخطوتين سريعتين:",
        locTitle: "الموقع الجغرافي (GPS)",
        locDesc: "لتحديد اتجاه القبلة بدقة عالية وحساب مواقيت الصلاة حسب موقعك.",
        adhanTitle: "الإشعارات وصوت الأذان والاهتزاز",
        adhanDesc: "لإصدار إشعار وتشغيل صوت الأذان أو الاهتزاز فور دخول وقت الصلاة.",
        allowBtn: "السماح وتفعيل الأذان والقبلة",
        allowing: "جارٍ التفعيل…",
        later: "لاحقاً",
      }
    : {
        title: "Welcome to Yaqeen",
        subtitle: "For accurate Qibla direction and timely Adhan alerts, please enable two quick permissions:",
        locTitle: "Location (GPS)",
        locDesc: "Used to calculate exact Qibla direction and local prayer times.",
        adhanTitle: "Notifications, Adhan Audio & Vibration",
        adhanDesc: "Allows prayer-time notifications, Adhan audio, and haptic vibration.",
        allowBtn: "Enable Adhan & Qibla Permissions",
        allowing: "Enabling…",
        later: "Later",
      };

  async function handleEnable() {
    if (busy) return;
    setBusy(true);
    let closed = false;
    const finish = () => {
      if (closed) return;
      closed = true;
      setBusy(false);
      onDismiss();
    };
    // Hard safety guard: never let the modal remain stuck on "جارٍ التفعيل…"
    const safetyTimer = window.setTimeout(finish, 2400);
    try {
      await Promise.race([
        onActivateAll(),
        new Promise((resolve) => window.setTimeout(resolve, 2200)),
      ]);
    } catch {
      // Ignore permission rejection or unsupported browser APIs.
    } finally {
      window.clearTimeout(safetyTimer);
      finish();
    }
  }

  return (
    <div className="modal-backdrop" role="presentation" onClick={onDismiss}>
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

        <div className="permissions-actions">
          <button type="button" className="primary-button" disabled={busy} onClick={() => void handleEnable()}>
            {busy ? L.allowing : L.allowBtn}
          </button>
          <button type="button" className="secondary-button" onClick={onDismiss}>
            {L.later}
          </button>
        </div>
      </section>
    </div>
  );
}
