"use client";

import { useEffect, useState } from "react";
import Image from "next/image";
import Link from "next/link";
import { QRCodeSVG } from "qrcode.react";
import arabicMessages from "../../../messages/ar.json";
import englishMessages from "../../../messages/en.json";
import type { InstallPrompt } from "../lib/install-prompt";
import { ANDROID_APK_URL } from "../lib/native-bridge";
import { useThemeMode } from "../lib/use-theme-mode";
import { ThemeToggleButton } from "../theme-toggle";

type Locale = "ar" | "en";
type Platform = "android" | "ios" | "other";

const translations = { ar: arabicMessages, en: englishMessages } satisfies Record<Locale, Record<string, string>>;
const apkUrl = ANDROID_APK_URL;

export default function DownloadPage() {
  const [locale, setLocale] = useState<Locale>("ar");
  const [platform, setPlatform] = useState<Platform>("other");
  const [installPrompt, setInstallPrompt] = useState<InstallPrompt | null>(null);
  const [isInstalled, setIsInstalled] = useState(false);
  const [downloadUrl, setDownloadUrl] = useState("");
  const [message, setMessage] = useState("");
  const { dark, toggleTheme } = useThemeMode();
  const isArabic = locale === "ar";
  const t = translations[locale];
  const themeToggleLabel = dark ? t.switchToLight : t.switchToDark;

  useEffect(() => {
    const userAgent = navigator.userAgent;
    setDownloadUrl(`${window.location.origin}/download`);
    setPlatform(
      /android/i.test(userAgent)
        ? "android"
        : /iPhone|iPad|iPod/i.test(userAgent) ||
            (navigator.platform === "MacIntel" && navigator.maxTouchPoints > 1)
          ? "ios"
          : "other",
    );

    const standalone =
      window.matchMedia("(display-mode: standalone)").matches ||
      Boolean((navigator as Navigator & { standalone?: boolean }).standalone);
    setIsInstalled(standalone);

    const onPromptAvailable = () => {
      if (window.__deferredPrompt) setInstallPrompt(window.__deferredPrompt);
    };
    const onInstalled = () => {
      setIsInstalled(true);
      setInstallPrompt(null);
    };
    window.addEventListener("yaqeen-install-prompt", onPromptAvailable);
    window.addEventListener("appinstalled", onInstalled);
    onPromptAvailable();
    return () => {
      window.removeEventListener("yaqeen-install-prompt", onPromptAvailable);
      window.removeEventListener("appinstalled", onInstalled);
    };
  }, []);

  async function installPwa() {
    if (!installPrompt) return;
    try {
      await installPrompt.prompt();
      const choice = await installPrompt.userChoice;
      window.__deferredPrompt = undefined;
      setInstallPrompt(null);
      if (choice.outcome === "accepted") setIsInstalled(true);
    } catch {
      setMessage(t.installError);
    }
  }

  async function copyDownloadLink() {
    try {
      await navigator.clipboard.writeText(downloadUrl);
      setMessage(t.downloadLinkCopied);
    } catch {
      setMessage(t.downloadLinkCopyFailed);
    }
  }

  async function shareDownloadLink() {
    if (!navigator.share) {
      await copyDownloadLink();
      return;
    }
    try {
      await navigator.share({ title: t.downloadPageTitle, text: t.downloadPageSubtitle, url: downloadUrl });
    } catch (error) {
      if (error instanceof Error && error.name === "AbortError") return;
      setMessage(t.shareError);
    }
  }

  const features = isArabic
    ? [
        { icon: "📖", title: "القرآن الكريم", desc: "114 سورة • 30 جزءاً • 5 قرّاء" },
        { icon: "🧭", title: "اتجاه القبلة", desc: "بوصلة دقيقة عبر الموقع" },
        { icon: "🕌", title: "مواقيت الصلاة", desc: "روزنامة وأذان بدون إنترنت" },
        { icon: "📿", title: "الأذكار والمسبحة", desc: "أذكار يومية ومسبحة رقمية" },
      ]
    : [
        { icon: "📖", title: "Noble Quran", desc: "114 Surahs • 30 Ajza • 5 reciters" },
        { icon: "🧭", title: "Qibla Compass", desc: "Accurate live GPS direction" },
        { icon: "🕌", title: "Prayer Times", desc: "Offline calendar & Adhan" },
        { icon: "📿", title: "Adhkar & Tasbih", desc: "Daily dhikr & counter" },
      ];

  const stats = isArabic
    ? [
        { label: "الإصدار", value: "2.3.1" },
        { label: "الحجم", value: "1.36 MB" },
        { label: "السعر", value: "مجاني" },
        { label: "بدون نت", value: "مدعوم" },
      ]
    : [
        { label: "Version", value: "2.3.1" },
        { label: "Size", value: "1.36 MB" },
        { label: "Price", value: "Free" },
        { label: "Offline", value: "Yes" },
      ];

  return (
    <main className={`dl-page ${dark ? "dl-dark" : "dl-light"}`} dir={isArabic ? "rtl" : "ltr"}>
      <div className="dl-container">
        {/* Minimal Top Navigation Bar */}
        <header className="dl-topbar">
          <Link href="/" className="dl-back-link">
            <span aria-hidden="true">{isArabic ? "→" : "←"}</span>
            <span>{t.backToApp}</span>
          </Link>
          <div className="dl-topbar-actions">
            <ThemeToggleButton dark={dark} label={themeToggleLabel} compact onToggle={toggleTheme} />
            <button type="button" className="dl-lang-btn" onClick={() => setLocale(isArabic ? "en" : "ar")}>
              {isArabic ? t.englishShort : t.arabicShort}
            </button>
          </div>
        </header>

        {/* Clean Modern App Store Hero */}
        <section className="dl-hero">
          <div className="dl-hero-ambient" aria-hidden="true" />
          <div className="dl-app-icon-wrap">
            <Image
              src="/yaqeen-emblem-512.png"
              width={88}
              height={88}
              alt={t.downloadPageTitle}
              className="dl-app-icon"
              priority
            />
          </div>

          <div className="dl-title-row">
            <h1 className="dl-title">{t.downloadPageTitle}</h1>
            <span className="dl-verified-badge" aria-label={isArabic ? "إصدار رسمي" : "Official"}>
              <svg viewBox="0 0 24 24" width="16" height="16" fill="currentColor" aria-hidden="true">
                <path d="M9 12.75 11.25 15 15 9.75M21 12c0 4.97-4.03 9-9 9s-9-4.03-9-9 4.03-9 9-9 9 4.03 9 9Z" stroke="currentColor" strokeWidth="1.8" fill="none" strokeLinecap="round" strokeLinejoin="round" />
              </svg>
            </span>
          </div>

          <p className="dl-subtitle">
            {isArabic
              ? "رفيقك الإسلامي اليومي — القرآن الكريم، الروزنامة الهجرية، بوصلة القبلة، ومواقيت الصلاة في تطبيق واحد سريع وأنيق."
              : "Your daily Islamic companion — Noble Quran, Hijri calendar, Qibla compass, and prayer times in one sleek, fast app."}
          </p>

          {/* Compact Stats Strip */}
          <div className="dl-stats-strip">
            {stats.map((s) => (
              <div className="dl-stat-cell" key={s.label}>
                <strong>{s.value}</strong>
                <span>{s.label}</span>
              </div>
            ))}
          </div>

          {/* Primary Download CTA */}
          <div className="dl-cta-group">
            {isInstalled ? (
              <Link href="/" className="dl-primary-btn">
                <span>{isArabic ? "التطبيق مثبّت — افتح يقين ✓" : "Already installed — Open Yaqeen ✓"}</span>
              </Link>
            ) : (
              <>
                {platform !== "ios" && apkUrl && (
                  <a className="dl-primary-btn" href={apkUrl} download="yaqeen.apk">
                    <svg viewBox="0 0 24 24" width="20" height="20" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
                      <path d="M12 3v12m0 0-4.5-4.5M12 15l4.5-4.5" />
                      <path d="M4 19h16" />
                    </svg>
                    <span>{isArabic ? "تحميل تطبيق يقين (APK)" : "Download Yaqeen (APK)"}</span>
                  </a>
                )}
                {platform !== "ios" && installPrompt && (
                  <button type="button" className="dl-secondary-btn" onClick={() => void installPwa()}>
                    {isArabic ? "أو التثبيت السريع عبر المتصفح" : "Or Quick Install via Browser"}
                  </button>
                )}
                {platform === "ios" && (
                  <div className="dl-ios-box">
                    <h2>{t.installIos}</h2>
                    <p>{isArabic ? "على آيفون، افتح الرابط في Safari واختر «إضافة إلى الشاشة الرئيسية»." : "On iPhone, open this page in Safari and tap “Add to Home Screen”."}</p>
                    <ol>
                      <li><span>1</span><p>{t.iosStepOne}</p></li>
                      <li><span>2</span><p>{t.iosStepTwo}</p></li>
                      <li><span>3</span><p>{t.iosStepThree}</p></li>
                    </ol>
                    <Link href="/?preview=1" className="dl-primary-btn">
                      <span>{isArabic ? "تشغيل التطبيق في Safari" : "Launch Yaqeen in Safari"}</span>
                    </Link>
                  </div>
                )}
              </>
            )}
          </div>
          {platform !== "ios" && !isInstalled && (
            <p className="dl-hint">
              {isArabic
                ? "بعد التحميل اضغط «فتح» ثم «تثبيت» — يعمل بسرعة فائقة وبدون إعلانات."
                : "After downloading, tap Open then Install — ultra fast & ad-free."}
            </p>
          )}
        </section>

        {/* Clean 2x2 Features Grid */}
        <section className="dl-features-grid" aria-label={isArabic ? "مميزات التطبيق" : "App features"}>
          {features.map((feat) => (
            <div className="dl-feature-card" key={feat.title}>
              <span className="dl-feature-emoji" aria-hidden="true">{feat.icon}</span>
              <strong>{feat.title}</strong>
              <small>{feat.desc}</small>
            </div>
          ))}
        </section>

        {/* QR & Share Card */}
        <section className="dl-qr-section" aria-labelledby="dl-qr-title">
          <div className="dl-qr-head">
            <h2 id="dl-qr-title">{t.downloadQr}</h2>
            <p>{t.downloadQrHint}</p>
          </div>
          {downloadUrl && (
            <div className="dl-qr-box">
              <QRCodeSVG value={downloadUrl} size={148} level="M" includeMargin bgColor="#FFFFFF" fgColor="#0F172A" aria-label={t.downloadQr} />
            </div>
          )}
          <div className="dl-qr-actions">
            <button type="button" className="dl-secondary-btn" onClick={() => void copyDownloadLink()} disabled={!downloadUrl}>
              {t.copyDownloadLink}
            </button>
            <button type="button" className="dl-primary-btn dl-btn-sm" onClick={() => void shareDownloadLink()} disabled={!downloadUrl}>
              {t.shareDownloadLink}
            </button>
          </div>
        </section>

        {message && <p className="dl-status-msg" role="status">{message}</p>}
      </div>
    </main>
  );
}
