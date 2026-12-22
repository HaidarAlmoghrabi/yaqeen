"use client";

import { FormEvent, useState } from "react";
import { SYRIA_ZONES } from "./lib/syria-zones";

export type UserProfile = {
  id: string;
  firstName: string;
  lastName: string;
  zoneId: string;
};

export function ProfileModal({
  open,
  isArabic,
  onSave,
}: {
  open: boolean;
  isArabic: boolean;
  onSave: (profile: UserProfile) => void;
}) {
  const [firstName, setFirstName] = useState("");
  const [lastName, setLastName] = useState("");
  const [zoneId, setZoneId] = useState("damascus");

  if (!open) return null;

  function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const fn = firstName.trim();
    const ln = lastName.trim();
    if (!fn || !ln) return;
    const id =
      typeof crypto !== "undefined" && typeof crypto.randomUUID === "function"
        ? crypto.randomUUID()
        : `u_${Date.now()}_${Math.random().toString(36).slice(2, 10)}`;
    onSave({ id, firstName: fn, lastName: ln, zoneId });
  }

  return (
    <div className="modal-backdrop">
      <form
        className="student-form profile-setup-modal"
        role="dialog"
        aria-modal="true"
        aria-labelledby="profile-modal-title"
        onSubmit={handleSubmit}
      >
        <h2 id="profile-modal-title">
          {isArabic ? "أهلاً بك في تطبيق يقين" : "Welcome to Yaqeen"}
        </h2>
        <p className="muted">
          {isArabic
            ? "يرجى إدخال اسمك وكنيتك واختيار محافظتك لنخصّص لك الإعلانات والخدمات حسب منطقتك."
            : "Please enter your name and governorate so we can tailor local announcements for your area."}
        </p>

        <label>
          {isArabic ? "الاسم" : "First Name"}
          <input
            type="text"
            value={firstName}
            onChange={(e) => setFirstName(e.target.value)}
            placeholder={isArabic ? "مثال: محمد" : "e.g. Ahmad"}
            maxLength={40}
            required
          />
        </label>

        <label>
          {isArabic ? "الكنية" : "Last Name"}
          <input
            type="text"
            value={lastName}
            onChange={(e) => setLastName(e.target.value)}
            placeholder={isArabic ? "مثال: العلي" : "e.g. Al-Ali"}
            maxLength={40}
            required
          />
        </label>

        <label>
          {isArabic ? "المحافظة / المنطقة (سوريا)" : "Governorate / Zone (Syria)"}
          <select value={zoneId} onChange={(e) => setZoneId(e.target.value)}>
            {SYRIA_ZONES.map((z) => (
              <option key={z.id} value={z.id}>
                {isArabic ? z.nameAr : z.nameEn}
              </option>
            ))}
          </select>
        </label>

        <button
          type="submit"
          className="primary-button"
          disabled={!firstName.trim() || !lastName.trim()}
        >
          {isArabic ? "حفظ والمتابعة" : "Save & Continue"}
        </button>
      </form>
    </div>
  );
}
