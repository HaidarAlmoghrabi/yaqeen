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
  address?: string;
};

function ageToGroup(rawAge: string): UserAgeGroup | undefined {
  const n = Number.parseInt(rawAge.trim(), 10);
  if (!Number.isFinite(n) || n < 5 || n > 100) return undefined;
  if (n < 18) return "under_18";
  if (n <= 24) return "18_24";
  if (n <= 34) return "25_34";
  if (n <= 44) return "35_44";
  return "45_plus";
}

function normalizePhoneDigits(raw: string): string {
  // Convert Arabic-Indic digits (٠-٩) to Latin (0-9) and keep digits only (max 10)
  return raw
    .replace(/[٠-٩]/g, (d) => String("٠١٢٣٤٥٦٧٨٩".indexOf(d)))
    .replace(/[^\d]/g, "")
    .slice(0, 10);
}

export function ProfileModal({
  open,
  isArabic,
  existingProfile,
  onSave,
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
  const [address, setAddress] = useState("");
  const [error, setError] = useState("");
  const isEditing = Boolean(existingProfile);

  useEffect(() => {
    if (open) {
      setName(existingProfile ? `${existingProfile.firstName} ${existingProfile.lastName}`.trim() : "");
      setPhone(normalizePhoneDigits(existingProfile?.phone ?? ""));
      setGender(existingProfile?.gender ?? "");
      setAge("");
      setAddress(existingProfile?.address ?? "");
      setError("");
    }
  }, [open, existingProfile]);

  if (!open) return null;

  const phoneDigits = normalizePhoneDigits(phone);
  const phoneValid = phoneDigits.length === 10;

  function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setError("");

    const cleanedName = name.trim();
    if (cleanedName.length < 2) {
      setError(isArabic ? "يرجى إدخال الاسم الكامل بشكل صحيح." : "Please enter your full name.");
      return;
    }

    if (gender !== "male" && gender !== "female") {
      setError(isArabic ? "يرجى اختيار الجنس (ذكر أو أنثى)." : "Please select your gender.");
      return;
    }

    const computedAgeGroup = ageToGroup(age) ?? existingProfile?.ageGroup;
    if (!computedAgeGroup) {
      setError(
        isArabic
          ? "يرجى إدخال عمر صحيح (من 5 إلى 100 سنة)."
          : "Please enter a valid age (5–100).",
      );
      return;
    }

    if (phoneDigits.length !== 10) {
      setError(
        isArabic
          ? `رقم الهاتف غير صحيح — يجب أن يتكون من 10 أرقام (أدخلت ${phoneDigits.length} أرقام).`
          : `Invalid phone number — must be exactly 10 digits (entered ${phoneDigits.length}).`,
      );
      return;
    }

    const cleanedAddress = address.trim().slice(0, 200);
    if (cleanedAddress.length < 3) {
      setError(
        isArabic
          ? "يرجى كتابة معلومات الموقع (الشارع / المعلم القريب)."
          : "Please enter your location details (street / nearby landmark).",
      );
      return;
    }

    const id =
      existingProfile?.id ||
      (typeof crypto !== "undefined" && typeof crypto.randomUUID === "function"
        ? crypto.randomUUID()
        : `u_${Date.now()}_${Math.random().toString(36).slice(2, 10)}`);

    onSave({
      id,
      firstName: cleanedName,
      lastName: "",
      zoneId: existingProfile?.zoneId || "damascus",
      phone: phoneDigits,
      gender,
      ageGroup: computedAgeGroup,
      address: cleanedAddress,
    });
  }

  return (
    <div className="modal-backdrop">
      <form
        className="student-form profile-setup-modal"
        role="dialog"
        aria-modal="true"
        aria-labelledby="profile-modal-title"
        onSubmit={handleSubmit}
        noValidate
        style={{
          maxHeight: "92dvh",
          overflowY: "auto",
          gap: 13,
          padding: "22px 18px 20px",
          borderRadius: 24,
          border: "1.5px solid var(--gold-soft)",
          boxShadow: "0 24px 64px rgba(0, 0, 0, 0.58), 0 0 0 1px rgba(226, 194, 117, 0.14)",
          background:
            "radial-gradient(circle at 50% -10%, rgba(226, 194, 117, 0.18), transparent 46%), var(--surface)",
        }}
      >
        {/* Decorative Luxury Gift Draw Header */}
        <div className="profile-modal-hero" style={{ gap: 8, marginBottom: 2 }}>
          <div
            style={{
              display: "inline-flex",
              alignItems: "center",
              gap: 6,
              padding: "5px 14px",
              borderRadius: 99,
              border: "1px solid var(--gold-soft)",
              background: "var(--gold-bg)",
              color: "var(--gold)",
              fontSize: 12,
              fontWeight: 800,
              letterSpacing: 0.2,
            }}
          >
            <span>🎁</span>
            <span>{isArabic ? "سحب دوري على هدايا مميزة" : "Special Gift Draws"}</span>
          </div>

          <div
            className="profile-modal-icon-wrap"
            style={{
              padding: 4,
              borderRadius: "26%",
              border: "1.5px solid var(--gold-soft)",
              boxShadow: "0 10px 26px rgba(226, 194, 117, 0.2)",
              background: "var(--surface-card)",
            }}
          >
            <Image
              src="/yaqeen-emblem-512.png"
              width={56}
              height={56}
              alt="يقين"
              className="app-icon-rounded"
            />
          </div>

          <h2
            id="profile-modal-title"
            style={{ fontSize: 20, margin: 0, color: "var(--heading)" }}
          >
            {isArabic ? "سجّل بياناتك للدخول في السحب" : "Register to Join the Gift Draw"}
          </h2>
          <p className="muted" style={{ fontSize: 12.5, margin: 0, lineHeight: 1.55 }}>
            {isArabic
              ? "أكمل معلوماتك الصحيحة ليُضاف اسمك تلقائياً إلى السحب ونختار لك الهدية المناسبة."
              : "Complete all fields accurately to automatically enter our gift draws."}
          </p>
        </div>

        {/* Full Name */}
        <label className="profile-modal-field">
          <span style={{ display: "flex", alignItems: "center", gap: 6 }}>
            <span>👤</span>
            <span>{isArabic ? "الاسم الكامل *" : "Full Name *"}</span>
          </span>
          <input
            type="text"
            autoComplete="name"
            enterKeyHint="next"
            value={name}
            onChange={(e) => {
              setName(e.target.value);
              if (error) setError("");
            }}
            placeholder={isArabic ? "اكتب اسمك الكامل" : "Enter your full name"}
            maxLength={60}
            autoFocus={!isEditing}
            required
            style={{ minHeight: 46, padding: "12px 14px", borderRadius: 13 }}
          />
        </label>

        {/* Gender */}
        <div className="profile-modal-field">
          <span style={{ display: "flex", alignItems: "center", gap: 6 }}>
            <span>⚧</span>
            <span>{isArabic ? "الجنس *" : "Gender *"}</span>
          </span>
          <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: 10 }}>
            <button
              type="button"
              className={gender === "male" ? "primary-button" : "secondary-button"}
              onClick={() => {
                setGender("male");
                if (error) setError("");
              }}
              style={{
                minHeight: 46,
                fontSize: 15,
                fontWeight: 700,
                borderRadius: 13,
                boxShadow: gender === "male" ? "0 6px 18px rgba(226, 194, 117, 0.28)" : undefined,
              }}
            >
              {isArabic ? "👨 ذكر" : "👨 Male"}
            </button>
            <button
              type="button"
              className={gender === "female" ? "primary-button" : "secondary-button"}
              onClick={() => {
                setGender("female");
                if (error) setError("");
              }}
              style={{
                minHeight: 46,
                fontSize: 15,
                fontWeight: 700,
                borderRadius: 13,
                boxShadow: gender === "female" ? "0 6px 18px rgba(226, 194, 117, 0.28)" : undefined,
              }}
            >
              {isArabic ? "👩 أنثى" : "👩 Female"}
            </button>
          </div>
        </div>

        {/* Age */}
        <label className="profile-modal-field">
          <span style={{ display: "flex", alignItems: "center", gap: 6 }}>
            <span>🎂</span>
            <span>
              {isArabic
                ? existingProfile?.ageGroup
                  ? "العمر (أعد الإدخال للتحديث)"
                  : "العمر *"
                : "Age *"}
            </span>
          </span>
          <input
            type="number"
            inputMode="numeric"
            min={5}
            max={100}
            enterKeyHint="next"
            value={age}
            onChange={(e) => {
              const cleaned = e.target.value
                .replace(/[٠-٩]/g, (d) => String("٠١٢٣٤٥٦٧٨٩".indexOf(d)))
                .replace(/[^\d]/g, "")
                .slice(0, 3);
              setAge(cleaned);
              if (error) setError("");
            }}
            placeholder={isArabic ? "مثال: 25" : "e.g. 25"}
            style={{ minHeight: 46, padding: "12px 14px", borderRadius: 13 }}
          />
        </label>

        {/* Phone (exactly 10 digits required) */}
        <label className="profile-modal-field">
          <span
            style={{
              display: "flex",
              alignItems: "center",
              justifyContent: "space-between",
              gap: 8,
            }}
          >
            <span style={{ display: "inline-flex", alignItems: "center", gap: 6 }}>
              <span>📞</span>
              <span>
                {isArabic ? "رقم الهاتف / واتساب (10 أرقام) *" : "Phone / WhatsApp (10 digits) *"}
              </span>
            </span>
            <small
              style={{
                fontWeight: 800,
                color: phoneValid ? "var(--green)" : phoneDigits.length > 0 ? "var(--danger)" : "var(--muted)",
                direction: "ltr",
              }}
            >
              {phoneDigits.length}/10
            </small>
          </span>
          <input
            type="tel"
            inputMode="numeric"
            autoComplete="tel"
            enterKeyHint="done"
            dir="ltr"
            value={phoneDigits}
            onChange={(e) => {
              setPhone(normalizePhoneDigits(e.target.value));
              if (error) setError("");
            }}
            placeholder="09xxxxxxxx"
            maxLength={10}
            required
            style={{
              minHeight: 46,
              padding: "12px 14px",
              textAlign: "left",
              borderRadius: 13,
              letterSpacing: 1,
              borderColor:
                phoneDigits.length === 0
                  ? undefined
                  : phoneValid
                    ? "var(--green)"
                    : "var(--danger)",
            }}
          />
          {phoneDigits.length > 0 && !phoneValid && (
            <small style={{ color: "var(--danger)", fontSize: 11.5, fontWeight: 700 }}>
              {isArabic
                ? `الرقم غير مكتمل — يجب إدخال 10 أرقام (${10 - phoneDigits.length} متبقية)`
                : `Incomplete — enter 10 digits (${10 - phoneDigits.length} left)`}
            </small>
          )}
        </label>

        {/* Detailed Location / Address */}
        <label className="profile-modal-field">
          <span style={{ display: "flex", alignItems: "center", gap: 6 }}>
            <span>📍</span>
            <span>{isArabic ? "معلومات الموقع (الشارع / جانب / خلف) *" : "Location Details (street / landmark) *"}</span>
          </span>
          <input
            type="text"
            autoComplete="street-address"
            enterKeyHint="done"
            value={address}
            onChange={(e) => {
              setAddress(e.target.value);
              if (error) setError("");
            }}
            placeholder={isArabic ? "مثال: شارع الحمرا، جانب كذا، خلف كذا" : "e.g. Main St, next to..., behind..."}
            maxLength={200}
            required
            style={{ minHeight: 46, padding: "12px 14px", borderRadius: 13 }}
          />
        </label>

        {/* Inline Validation Error Banner */}
        {error && (
          <div
            role="alert"
            style={{
              padding: "10px 12px",
              borderRadius: 12,
              border: "1px solid var(--danger)",
              background: "rgba(255, 140, 140, 0.12)",
              color: "var(--danger)",
              fontSize: 12.5,
              fontWeight: 700,
              textAlign: "center",
            }}
          >
            ⚠️ {error}
          </div>
        )}

        <small className="muted" style={{ fontSize: 11.5, textAlign: "center", lineHeight: 1.5 }}>
          {isArabic
            ? "🔒 بياناتك محفوظة بسرية تامة وتُستخدم للسحوبات واختيار الهدايا المناسبة فقط."
            : "🔒 Your info is kept private and used only for gift draws."}
        </small>

        <button
          type="submit"
          className="primary-button profile-modal-submit"
          style={{
            minHeight: 50,
            fontSize: 15.5,
            fontWeight: 800,
            borderRadius: 14,
            boxShadow: "0 10px 24px rgba(226, 194, 117, 0.32)",
          }}
        >
          {isArabic ? "✨ حفظ ودخول السحب الآن" : "✨ Save & Enter the Draw"}
        </button>
      </form>
    </div>
  );
}
