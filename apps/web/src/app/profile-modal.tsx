"use client";

import { FormEvent, useEffect, useState } from "react";
import Image from "next/image";

export type UserProfile = {
  id: string;
  firstName: string;
  lastName: string;
  zoneId: string;
};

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
  const isEditing = Boolean(existingProfile);

  useEffect(() => {
    if (open) {
      setName(existingProfile ? `${existingProfile.firstName} ${existingProfile.lastName}`.trim() : "");
    }
  }, [open, existingProfile]);

  if (!open) return null;

  function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const cleaned = name.trim();
    if (!cleaned) return;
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
      >
        <div className="profile-modal-hero">
          <div className="profile-modal-icon-wrap">
            <Image
              src="/yaqeen-emblem-512.png"
              width={72}
              height={72}
              alt="يقين"
              className="app-icon-rounded"
            />
          </div>
          <h2 id="profile-modal-title">
            {isEditing
              ? isArabic ? "تعديل اسمك" : "Edit Your Name"
              : isArabic ? "أهلاً بك في يقين" : "Welcome to Yaqeen"}
          </h2>
          <p className="muted">
            {isEditing
              ? isArabic ? "سيتم تحديث اسمك مباشرة داخل التطبيق" : "Your name will update immediately"
              : isArabic ? "اكتب اسمك للبدء وتخصيص تجربتك داخل التطبيق" : "Enter your name to get started"}
          </p>
        </div>

        <label className="profile-modal-field">
          <span>{isArabic ? "اسمك" : "Your Name"}</span>
          <input
            type="text"
            value={name}
            onChange={(e) => setName(e.target.value)}
            placeholder={isArabic ? "أدخل اسمك هنا…" : "Enter your name…"}
            maxLength={60}
            autoFocus
            required
          />
        </label>

        <div className={isEditing ? "form-actions" : undefined}>
          {isEditing && onClose && (
            <button type="button" className="secondary-button" onClick={onClose}>
              {isArabic ? "إلغاء" : "Cancel"}
            </button>
          )}
          <button
            type="submit"
            className="primary-button profile-modal-submit"
            disabled={!name.trim()}
          >
            {isEditing
              ? isArabic ? "حفظ التعديل" : "Save Changes"
              : isArabic ? "دخول إلى التطبيق" : "Continue to App"}
          </button>
        </div>
      </form>
    </div>
  );
}
