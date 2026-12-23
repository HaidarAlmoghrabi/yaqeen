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

function ageToGroup(rawAge: string): UserAgeGroup | undefined {
  const n = Number.parseInt(rawAge.trim(), 10);
  if (!Number.isFinite(n) || n < 5 || n > 120) return undefined;
  if (n < 18) return "under_18";
  if (n <= 24) return "18_24";
  if (n <= 34) return "25_34";
  if (n <= 44) return "35_44";
  return "45_plus";
}

function groupToDefaultAge(group?: UserAgeGroup): string {
  if (!group) return "";
  return "";
}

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
  const [age, setAge] = useState("");
  const isEditing = Boolean(existingProfile);

  useEffect(() => {
    if (open) {
      setName(existingProfile ? `${existingProfile.firstName} ${existingProfile.lastName}`.trim() : "");
      setPhone(existingProfile?.phone ?? "");
      setGender(existingProfile?.gender ?? "");
      setAge(groupToDefaultAge(existingProfile?.ageGroup));
    }
  }, [open, existingProfile]);

  if (!open) return null;

  function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const cleaned = name.trim();
    if (!cleaned) return;
    const cleanedPhone = phone.trim().slice(0, 32);
    const computedAgeGroup = ageToGroup(age) ?? existingProfile?.ageGroup;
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
      ...(computedAgeGroup ? { ageGroup: computedAgeGroup } : {}),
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
        style={{
          maxHeight: "92dvh",
          overflowY: "auto",
          gap: 14,
          padding: "20px 18px",
        }}
      >
        <div className="profile-modal-hero" style={{ gap: 6 }}>
          <div className="profile-modal-icon-wrap">
            <Image
              src="/yaqeen-emblem-512.png"
              width={56}
              height={56}
              alt="يقين"
              className="app-icon-rounded"
            />
          </div>
          <h2 id="profile-modal-title">
            {isArabic ? "🎁 سحوبات الهدايا" : "🎁 Gift Draws"}
          </h2>
          <p className="muted" style={{ fontSize: 13 }}>
            {isArabic
              ? "أدخل بياناتك الصحيحة لتكون مؤهلاً للفوز بهدايا مميزة"
              : "Enter your accurate details to qualify for special gifts"}
          </p>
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
              placeholder={isArabic ? "اكتب اسمك الكامل" : "Enter your full name"}
              maxLength={60}
              autoFocus
              required
              style={{ minHeight: 46, padding: "12px 14px" }}
            />
          </label>
        )}

        <div className="profile-modal-field">
          <span>{isArabic ? "الجنس" : "Gender"}</span>
          <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: 10 }}>
            <button
              type="button"
              className={gender === "male" ? "primary-button" : "secondary-button"}
              onClick={() => setGender(gender === "male" ? "" : "male")}
              style={{ minHeight: 46, fontSize: 15, fontWeight: 700 }}
            >
              {isArabic ? "ذكر" : "Male"}
            </button>
            <button
              type="button"
              className={gender === "female" ? "primary-button" : "secondary-button"}
              onClick={() => setGender(gender === "female" ? "" : "female")}
              style={{ minHeight: 46, fontSize: 15, fontWeight: 700 }}
            >
              {isArabic ? "أنثى" : "Female"}
            </button>
          </div>
        </div>

        <label className="profile-modal-field">
          <span>{isArabic ? "العمر" : "Age"}</span>
          <input
            type="number"
            inputMode="numeric"
            min={5}
            max={100}
            enterKeyHint="next"
            value={age}
            onChange={(e) => setAge(e.target.value.replace(/[^\d]/g, "").slice(0, 3))}
            placeholder={isArabic ? "مثال: 25" : "e.g. 25"}
            style={{ minHeight: 46, padding: "12px 14px" }}
          />
        </label>

        <label className="profile-modal-field">
          <span>
            {isArabic
              ? "رقم الهاتف / واتساب (للتواصل عند الفوز)"
              : "Phone / WhatsApp (for winners)"}
          </span>
          <input
            type="tel"
            inputMode="tel"
            autoComplete="tel"
            enterKeyHint="done"
            dir="ltr"
            value={phone}
            onChange={(e) => setPhone(e.target.value)}
            placeholder="09xxxxxxxx"
            maxLength={32}
            style={{ minHeight: 46, padding: "12px 14px", textAlign: "left" }}
          />
        </label>

        <small className="muted" style={{ fontSize: 11.5, textAlign: "center", lineHeight: 1.5 }}>
          {isArabic
            ? "🔒 بياناتك سرية وتُستخدم للسحوبات واختيار الهدايا المناسبة فقط."
            : "🔒 Your info is private and used only for gift draws."}
        </small>

        <div className={isEditing && onClose ? "form-actions" : undefined} style={{ gap: 10 }}>
          {isEditing && onClose && (
            <button
              type="button"
              className="secondary-button"
              onClick={onClose}
              style={{ minHeight: 46 }}
            >
              {isArabic ? "لاحقاً" : "Later"}
            </button>
          )}
          <button
            type="submit"
            className="primary-button profile-modal-submit"
            disabled={!name.trim()}
            style={{ minHeight: 48, fontSize: 15.5, fontWeight: 800 }}
          >
            {isEditing
              ? isArabic ? "حفظ والمشاركة في السحب" : "Save & Join Draw"
              : isArabic ? "دخول والمشاركة في السحب" : "Continue & Join Draw"}
          </button>
        </div>
      </form>
    </div>
  );
}
