"use client";

import { FormEvent, useEffect, useState } from "react";
import Image from "next/image";

export type UserGender = "male" | "female";
export type UserAgeGroup = "under_18" | "18_24" | "25_34" | "35_44" | "45_plus";

export type UserProfile = {
  id: string;
  firstName: string;
  lastName: string;
  zoneId: string;
  phone?: string;
  gender?: UserGender;
  ageGroup?: UserAgeGroup;
};

const AGE_GROUPS: { id: UserAgeGroup; ar: string; en: string }[] = [
  { id: "under_18", ar: "أقل من 18", en: "< 18" },
  { id: "18_24", ar: "18–24", en: "18–24" },
  { id: "25_34", ar: "25–34", en: "25–34" },
  { id: "35_44", ar: "35–44", en: "35–44" },
  { id: "45_plus", ar: "45+", en: "45+" },
];

export function ProfileModal({
  open,
  isArabic,
  existingProfile,
  onSave,
  onClose,
}: {
  open: boolean;
  isArabic: boolean;
  existingProfile?: UserProfile | null;
  onSave: (profile: UserProfile) => void;
  onClose?: () => void;
}) {
  const [name, setName] = useState("");
  const [phone, setPhone] = useState("");
  const [gender, setGender] = useState<UserGender | "">("");
  const [ageGroup, setAgeGroup] = useState<UserAgeGroup | "">("");
  const isEditing = Boolean(existingProfile);

  useEffect(() => {
    if (open) {
      setName(existingProfile ? `${existingProfile.firstName} ${existingProfile.lastName}`.trim() : "");
      setPhone(existingProfile?.phone ?? "");
      setGender(existingProfile?.gender ?? "");
      setAgeGroup(existingProfile?.ageGroup ?? "");
    }
  }, [open, existingProfile]);

  if (!open) return null;

  function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const cleaned = name.trim();
    if (!cleaned) return;
    const cleanedPhone = phone.trim().slice(0, 32);
    const id =
      existingProfile?.id ||
      (typeof crypto !== "undefined" && typeof crypto.randomUUID === "function"
        ? crypto.randomUUID()
        : `u_${Date.now()}_${Math.random().toString(36).slice(2, 10)}`);
    onSave({
      id,
      firstName: cleaned,
      lastName: "",
      zoneId: existingProfile?.zoneId || "damascus",
      ...(cleanedPhone ? { phone: cleanedPhone } : {}),
      ...(gender ? { gender } : {}),
      ...(ageGroup ? { ageGroup } : {}),
    });
  }

  return (
    <div
      className="modal-backdrop"
      onMouseDown={(event) => {
        if (isEditing && onClose && event.target === event.currentTarget) {
          onClose();
        }
      }}
    >
      <form
        className="student-form profile-setup-modal"
        role="dialog"
        aria-modal="true"
        aria-labelledby="profile-modal-title"
        onSubmit={handleSubmit}
        style={{ maxHeight: "90dvh", overflowY: "auto" }}
      >
        <div className="profile-modal-hero">
          <div className="profile-modal-icon-wrap">
            <Image
              src="/yaqeen-emblem-512.png"
              width={64}
              height={64}
              alt="يقين"
              className="app-icon-rounded"
            />
          </div>
          <h2 id="profile-modal-title">
            {isArabic ? "أهلاً بك في يقين" : "Welcome to Yaqeen"}
          </h2>
          <p className="muted">
            {isArabic
              ? "أدخل بياناتك الصحيحة لتخصيص تجربتك والمشاركة في السحوبات"
              : "Enter your details to personalize your experience and join gift draws"}
          </p>
        </div>

        {/* Gift draw incentive banner */}
        <div
          style={{
            padding: "11px 13px",
            borderRadius: 14,
            border: "1px solid var(--gold-soft)",
            background: "var(--gold-bg)",
            fontSize: 12.5,
            lineHeight: 1.55,
            textAlign: "center",
          }}
        >
          <strong style={{ color: "var(--gold)", display: "block", marginBottom: 2 }}>
            {isArabic ? "🎁 سحوبات دورية على هدايا مميزة!" : "🎁 Regular Draws for Special Gifts!"}
          </strong>
          <span style={{ color: "var(--text)" }}>
            {isArabic
              ? "أكمل معلوماتك الصحيحة ليتم اختيار الهدية المناسبة لك والتواصل معك عند الفوز."
              : "Fill in your accurate info so we can pick the right gift and contact you if you win."}
          </span>
        </div>

        {isEditing && existingProfile?.firstName?.trim() ? (
          <div className="profile-modal-field">
            <span>{isArabic ? "الاسم المسجّل (ثابت)" : "Registered Name (locked)"}</span>
            <div
              style={{
                padding: "12px 14px",
                borderRadius: 12,
                border: "1px solid var(--border)",
                background: "var(--surface2)",
                color: "var(--heading)",
                fontWeight: 700,
                fontSize: 15,
              }}
            >
              🔒 {`${existingProfile.firstName} ${existingProfile.lastName}`.trim()}
            </div>
          </div>
        ) : (
          <label className="profile-modal-field">
            <span>{isArabic ? "الاسم الكامل *" : "Full Name *"}</span>
            <input
              type="text"
              autoComplete="name"
              enterKeyHint="next"
              value={name}
              onChange={(e) => setName(e.target.value)}
              placeholder={isArabic ? "أدخل اسمك الكامل…" : "Enter your full name…"}
              maxLength={60}
              autoFocus
              required
            />
          </label>
        )}

        <div className="profile-modal-field">
          <span>{isArabic ? "الجنس (للمساعدة في اختيار الهدايا)" : "Gender (helps pick suitable gifts)"}</span>
          <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: 8 }}>
            <button
              type="button"
              className={gender === "male" ? "primary-button" : "secondary-button"}
              onClick={() => setGender(gender === "male" ? "" : "male")}
              style={{ padding: "10px 12px" }}
            >
              {isArabic ? "ذكر" : "Male"}
            </button>
            <button
              type="button"
              className={gender === "female" ? "primary-button" : "secondary-button"}
              onClick={() => setGender(gender === "female" ? "" : "female")}
              style={{ padding: "10px 12px" }}
            >
              {isArabic ? "أنثى" : "Female"}
            </button>
          </div>
        </div>

        <div className="profile-modal-field">
          <span>{isArabic ? "الفئة العمرية" : "Age Group"}</span>
          <div style={{ display: "flex", flexWrap: "wrap", gap: 7 }}>
            {AGE_GROUPS.map((g) => (
              <button
                type="button"
                key={g.id}
                className={ageGroup === g.id ? "primary-button" : "secondary-button"}
                onClick={() => setAgeGroup(ageGroup === g.id ? "" : g.id)}
                style={{ padding: "8px 12px", fontSize: 13 }}
              >
                {isArabic ? g.ar : g.en}
              </button>
            ))}
          </div>
        </div>

        <label className="profile-modal-field">
          <span>
            {isArabic
              ? "رقم الهاتف / واتساب (اختياري — للتواصل عند الفوز بالهدايا)"
              : "Phone / WhatsApp (optional — for gift draw winners)"}
          </span>
          <input
            type="tel"
            inputMode="tel"
            dir="ltr"
            value={phone}
            onChange={(e) => setPhone(e.target.value)}
            placeholder="09xxxxxxxx"
            maxLength={32}
          />
        </label>

        <small className="muted" style={{ fontSize: 11.5, textAlign: "center", lineHeight: 1.5 }}>
          {isArabic
            ? "🔒 بياناتك محفوظة بسرية تامة ولا تُشارك مع أي جهة خارجية."
            : "🔒 Your information is kept private and never shared with third parties."}
        </small>

        <div className={isEditing && onClose ? "form-actions" : undefined}>
          {isEditing && onClose && (
            <button type="button" className="secondary-button" onClick={onClose}>
              {isArabic ? "لاحقاً" : "Later"}
            </button>
          )}
          <button
            type="submit"
            className="primary-button profile-modal-submit"
            disabled={!name.trim()}
          >
            {isEditing
              ? isArabic ? "حفظ والمشاركة في السحب" : "Save & Join Draw"
              : isArabic ? "دخول والمشاركة في السحوبات" : "Continue & Join Draws"}
          </button>
        </div>
      </form>
    </div>
  );
}
