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
import { CardRosetteOrnament } from "../prayer-art";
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
        { icon: "۞", title: "المصحف المزخرف", desc: "114 سورة و30 جزءاً مع 5 قرّاء" },
        { icon: "🧭", title: "بوصلة القبلة", desc: "تحديد دقيق لاتجاه الكعبة" },
        { icon: "🕌", title: "مواقيت الصلاة", desc: "روزنامة وأذان دون إنترنت" },
        { icon: "📿", title: "الأذكار والمسبحة", desc: "حصن المسلم ومسبحة رقمية" },
      ]
    : [
        { icon: "۞", title: "Ornate Mushaf", desc: "114 Surahs, 30 Ajza & 5 reciters" },
        { icon: "🧭", title: "Live Qibla", desc: "Accurate Kaaba compass via GPS" },
        { icon: "🕌", title: "Prayer Times", desc: "Offline calendar & Adhan alerts" },
        { icon: "📿", title: "Adhkar & Tasbih", desc: "Daily remembrance & counter" },
      ];

  const metaChips = isArabic
    ? ["الإصدار v2.3.1", "خفيف وسريع", "مجاني تماماً"]
    : ["Version v2.3.1", "Fast & Light", "100% Free"];

  return (
    <main className={`download-shell ${dark ? "dark" : "light"}`} dir={isArabic ? "rtl" : "ltr"}>
      <article className="install-showcase-card ornament-surface">
        <CardRosetteOrnament position="corner-start" size={160} />
        <CardRosetteOrnament position="corner-end" size={160} />

        <div className="download-header-bar">
          <Link href="/" className="secondary-button download-back-btn">
            {isArabic ? `→ ${t.backToApp}` : `← ${t.backToApp}`}
          </Link>
          <div className="download-controls">
            <ThemeToggleButton dark={dark} label={themeToggleLabel} compact onToggle={toggleTheme} />
            <button type="button" className="language-button" onClick={() => setLocale(isArabic ? "en" : "ar")}>
              {isArabic ? t.englishShort : t.arabicShort}
            </button>
          </div>
        </div>

        <section className="install-hero-arch">
          <div className="install-icon-glow">
            <Image
              src="/yaqeen-emblem-512.png"
              width={96}
              height={96}
              alt={t.downloadPageTitle}
              className="app-icon-rounded install-app-logo"
              priority
            />
          </div>

          <span className="install-badge-pill">
            {isArabic ? "التطبيق الرسمي • يعمل دون إنترنت" : "Official App • Works Offline"}
          </span>

          <h1 className="install-hero-title">{t.downloadPageTitle}</h1>
          <p className="install-hero-subtitle">
            {isArabic
              ? "القرآن الكريم المزخرف، الروزنامة الهجرية، بوصلة القبلة، ومواقيت الصلاة في تطبيق واحد أنيق."
              : "Ornate Noble Quran, Hijri calendar, Qibla compass, and prayer times in one refined app."}
          </p>

          <div className="install-cta-stack">
            {isInstalled ? (
              <Link href="/" className="primary-button install-main-cta">
                <span className="install-cta-label">
                  {isArabic ? "التطبيق مثبّت بالفعل — افتح يقين ✓" : "Already installed — Open Yaqeen ✓"}
                </span>
              </Link>
            ) : (
              <>
                {platform !== "ios" && apkUrl && (
                  <>
                    <a className="primary-button install-main-cta" href={apkUrl} download="yaqeen.apk">
                      <svg viewBox="0 0 24 24" width="20" height="20" fill="none" stroke="currentColor" strokeWidth="2.3" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
                        <path d="M12 3v12m0 0-4.5-4.5M12 15l4.5-4.5" />
                        <path d="M4 19h16" />
                      </svg>
                      <span className="install-cta-label">
                        {isArabic ? "تحميل تطبيق يقين للأندرويد (APK)" : "Download Yaqeen for Android (APK)"}
                      </span>
                    </a>
                    <div className="install-meta-chips" aria-label={isArabic ? "مزايا النسخة" : "Release highlights"}>
                      {metaChips.map((chip) => (
                        <span key={chip} className="install-meta-chip">
                          <span aria-hidden="true">✓</span> {chip}
                        </span>
                      ))}
                    </div>
                  </>
                )}
                {platform !== "ios" && installPrompt && (
                  <button
                    type="button"
                    className="secondary-button install-main-cta"
                    onClick={() => void installPwa()}
                  >
                    {isArabic ? "أو التثبيت السريع عبر المتصفح (PWA)" : `Or Quick Web Install (${t.installPwa})`}
                  </button>
                )}
                {platform === "ios" && (
                  <div className="ios-visual-steps">
                    <h2>{t.installIos}</h2>
                    <small className="muted">
                      {isArabic
                        ? "ملاحظة للآيفون: ثبّت التطبيق مباشرة من متصفح Safari عبر «إضافة إلى الشاشة الرئيسية»."
                        : "iPhone note: Install directly from Safari via “Add to Home Screen”."}
                    </small>
                    <ol>
                      <li><span>1</span><p>{t.iosStepOne}</p></li>
                      <li><span>2</span><p>{t.iosStepTwo}</p></li>
                      <li><span>3</span><p>{t.iosStepThree}</p></li>
                    </ol>
                    <Link href="/?preview=1" className="primary-button install-main-cta">
                      <span className="install-cta-label">
                        {isArabic ? "تشغيل التطبيق الآن في Safari" : "Launch Yaqeen Now in Safari"}
                      </span>
                    </Link>
                  </div>
                )}
              </>
            )}
          </div>
        </section>

        <div className="install-features-grid compact-two-col">
          {features.map((feat) => (
            <div className="install-feature-tile" key={feat.title}>
              <span className="install-feature-icon" aria-hidden="true">{feat.icon}</span>
              <div>
                <strong>{feat.title}</strong>
                <small>{feat.desc}</small>
              </div>
            </div>
          ))}
        </div>

        <section className="download-qr-card" aria-labelledby="download-qr-title">
          <div className="download-qr-copy">
            <h2 id="download-qr-title">{t.downloadQr}</h2>
            <p>{t.downloadQrHint}</p>
          </div>
          {downloadUrl && (
            <div className="download-qr-frame">
              <QRCodeSVG value={downloadUrl} size={160} level="M" includeMargin bgColor="#FBF8EE" fgColor="#061A15" aria-label={t.downloadQr} />
            </div>
          )}
          <div className="download-share-actions">
            <button type="button" className="secondary-button" onClick={() => void copyDownloadLink()} disabled={!downloadUrl}>
              {t.copyDownloadLink}
            </button>
            <button type="button" className="primary-button" onClick={() => void shareDownloadLink()} disabled={!downloadUrl}>
              {t.shareDownloadLink}
            </button>
          </div>
        </section>

        {message && <p className="download-message" role="status">{message}</p>}
      </article>
    </main>
  );
}
