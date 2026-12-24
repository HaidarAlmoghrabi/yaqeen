"use client";

import Image from "next/image";
import { InstagramIcon, SOCIAL_LINKS, TelegramIcon, WhatsAppIcon } from "./social-icons";

export function AppFooter({
  title,
  footerNote,
  isArabic,
  onShareApp,
  onOpenPrivacy,
  onTrackSocial,
}: {
  title: string;
  footerNote: string;
  isArabic: boolean;
  onShareApp: () => void;
  onOpenPrivacy: () => void;
  onTrackSocial: (platform: "instagram" | "whatsapp" | "telegram", source: "footer") => void;
}) {
  return (
    <footer className="public-footer">
      <div className="footer-top-row">
        <div className="footer-brand-row">
          <Image src="/yaqeen-emblem-512.png" width={36} height={36} alt={title} className="app-icon-rounded" />
          <div>
            <strong>{title}</strong>
            <small>{footerNote}</small>
          </div>
        </div>
        <button type="button" className="secondary-button footer-share-btn" onClick={onShareApp}>
          {isArabic ? "شارك الأجر وانشر التطبيق" : "Share Yaqeen App"}
        </button>
      </div>

      <div className="footer-trust-badges" aria-label={isArabic ? "شعارات الأمان والتوثيق" : "Security and verification badges"}>
        <span className="trust-badge trust-badge-safe">
          <svg viewBox="0 0 24 24" width="15" height="15" fill="none" stroke="currentColor" strokeWidth="2.1" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
            <path d="M12 2.5 4.5 5.8v5.7c0 5 3.3 8.8 7.5 10.2 4.2-1.4 7.5-5.2 7.5-10.2V5.8L12 2.5Z" />
            <path d="m9 12.2 2.1 2.1 4.2-4.3" />
          </svg>
          <span>{isArabic ? "آمن 100%" : "100% Safe"}</span>
        </span>
        <span className="trust-badge trust-badge-verified">
          <svg viewBox="0 0 24 24" width="15" height="15" fill="none" stroke="currentColor" strokeWidth="2.1" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
            <circle cx="12" cy="12" r="8.5" />
            <path d="m8.8 12.1 2.2 2.2 4.3-4.4" />
          </svg>
          <span>{isArabic ? "موثّق ومعتمد" : "Verified & Trusted"}</span>
        </span>
        <span className="trust-badge trust-badge-ssl">
          <svg viewBox="0 0 24 24" width="15" height="15" fill="none" stroke="currentColor" strokeWidth="2.1" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
            <rect x="5" y="11" width="14" height="9" rx="2.2" />
            <path d="M8.2 11V8a3.8 3.8 0 0 1 7.6 0v3" />
          </svg>
          <span>{isArabic ? "مشفّر SSL" : "SSL Secure"}</span>
        </span>
      </div>

      <div className="footer-social-row" aria-label={isArabic ? "روابط التواصل الاجتماعي" : "Social links"}>
        <a
          href={SOCIAL_LINKS.instagram}
          target="_blank"
          rel="noopener noreferrer"
          className="social-icon-btn instagram"
          aria-label="Instagram"
          onClick={() => onTrackSocial("instagram", "footer")}
        >
          <InstagramIcon size={18} />
        </a>
        <a
          href={SOCIAL_LINKS.whatsapp}
          target="_blank"
          rel="noopener noreferrer"
          className="social-icon-btn whatsapp"
          aria-label="WhatsApp"
          onClick={() => onTrackSocial("whatsapp", "footer")}
        >
          <WhatsAppIcon size={18} />
        </a>
        <a
          href={SOCIAL_LINKS.telegram}
          target="_blank"
          rel="noopener noreferrer"
          className="social-icon-btn telegram"
          aria-label="Telegram"
          onClick={() => onTrackSocial("telegram", "footer")}
        >
          <TelegramIcon size={18} />
        </a>
      </div>

      <div className="footer-links-row">
        <button
          type="button"
          style={{ background: "none", border: 0, padding: 0, color: "var(--gold)", font: "inherit", fontWeight: 700, cursor: "pointer" }}
          onClick={onOpenPrivacy}
        >
          {isArabic ? "سياسة الخصوصية وشروط الاستخدام" : "Privacy Policy & Terms"}
        </button>
      </div>

      <div className="footer-copyright">
        <span>
          {isArabic
            ? `© ${new Date().getFullYear()} تطبيق يقين — جميع الحقوق محفوظة`
            : `© ${new Date().getFullYear()} Yaqeen App — All Rights Reserved`}
        </span>
      </div>
    </footer>
  );
}
