"use client";

import { memo, useEffect } from "react";

export const PrivacyModal = memo(function PrivacyModal({
  open,
  isArabic,
  onClose,
}: {
  open: boolean;
  isArabic: boolean;
  onClose: () => void;
}) {
  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") onClose();
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [open, onClose]);

  if (!open) return null;

  return (
    <div className="modal-backdrop" role="presentation" onClick={onClose}>
      <section
        className="student-form privacy-modal"
        role="dialog"
        aria-modal="true"
        aria-labelledby="privacy-modal-title"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="sheet-head">
          <div>
            <h3 id="privacy-modal-title" style={{ margin: 0, color: "var(--gold)" }}>
              {isArabic ? "🛡️ سياسة الخصوصية والشروط" : "🛡️ Privacy Policy & Terms"}
            </h3>
            <small className="muted">
              {isArabic ? "تطبيق يقين الإسلامي — آخر تحديث 2026" : "Yaqeen Islamic App — Updated 2026"}
            </small>
          </div>
          <button
            type="button"
            className="sheet-close"
            aria-label={isArabic ? "إغلاق" : "Close"}
            onClick={onClose}
          >
            ✕
          </button>
        </div>

        <div className="privacy-modal-body">
          <div className="privacy-block">
            <strong>{isArabic ? "1. تعريف بالتطبيق" : "1. About Yaqeen"}</strong>
            <p className="muted">
              {isArabic
                ? "تطبيق يقين هو تطبيق إسلامي مجاني وصدقة جارية يقدّم القرآن الكريم المزخرف، مواقيت الصلاة الدقيقة، اتجاه القبلة، الأذكار، المسبحة الإلكترونية، والتنبيهات اليومية."
                : "Yaqeen is a free Islamic companion offering the Noble Quran, accurate prayer times, Qibla direction, Adhkar, Tasbih, and daily reminders."}
            </p>
          </div>

          <div className="privacy-block">
            <strong>{isArabic ? "2. البيانات التي نستخدمها" : "2. Data We Use"}</strong>
            <ul className="muted">
              <li>
                {isArabic
                  ? "الموقع الجغرافي: لحساب مواقيت الصلاة واتجاه القبلة حسب مدينتك فقط."
                  : "Location: used only to compute prayer times and Qibla direction for your city."}
              </li>
              <li>
                {isArabic
                  ? "بيانات السحوبات الاختيارية: الاسم، الرقم، الجنس، والعمر عند تسجيلك للمشاركة في السحوبات والتحديات."
                  : "Optional draw profile: name, phone, gender, and age when entering giveaways."}
              </li>
              <li>
                {isArabic
                  ? "إذن الإشعارات: لإرسال تنبيهات الأذان والأذكار وتحدي الاستغفار."
                  : "Notifications: used to deliver Adhan, Adhkar, and challenge reminders."}
              </li>
            </ul>
          </div>

          <div className="privacy-block">
            <strong>{isArabic ? "3. الأمان والخصوصية" : "3. Security & Privacy"}</strong>
            <p className="muted">
              {isArabic
                ? "جميع الاتصالات مشفّرة بالكامل عبر SSL/HTTPS. لا نقوم ببيع أو مشاركة أي بيانات شخصية مع أي طرف ثالث."
                : "All connections are encrypted via SSL/HTTPS. We never sell or share personal data with third parties."}
            </p>
          </div>

          <div className="privacy-block">
            <strong>{isArabic ? "4. شروط الاستخدام" : "4. Terms of Use"}</strong>
            <p className="muted">
              {isArabic
                ? "باستخدامك للتطبيق فإنك توافق على استخدامه بشكل لائق وقانوني. يحق للمستخدم طلب تعديل أو حذف بياناته في أي وقت بالتواصل معنا."
                : "By using Yaqeen you agree to use it lawfully. You may request to update or delete your data at any time by contacting support."}
            </p>
          </div>
        </div>

        <button type="button" className="primary-button" style={{ width: "100%" }} onClick={onClose}>
          {isArabic ? "حسناً، فهمت" : "Got it"}
        </button>
      </section>
    </div>
  );
});
