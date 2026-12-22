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
    setDownloadUrl(`${window.location.origin}/download?v=5`);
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
        { icon: "۞", title: "المصحف المزخرف", desc: "114 سورة و30 جزءاً مع 5 قرّاء وعلامة قراءة" },
        { icon: "🧭", title: "بوصلة القبلة", desc: "تحديد دقيق لاتجاه الكعبة عبر موقعك" },
        { icon: "🕌", title: "مواقيت الصلاة", desc: "عدّاد مباشر وتنبيهات أذان دون إنترنت" },
        { icon: "📿", title: "الأذكار والمسبحة", desc: "أذكار الصباح والمساء ومسبحة إلكترونية" },
      ]
    : [
        { icon: "۞", title: "Ornate Mushaf", desc: "114 Surahs, 30 Ajza, 5 reciters & bookmarks" },
        { icon: "🧭", title: "Live Qibla", desc: "Accurate Kaaba compass via GPS" },
        { icon: "🕌", title: "Prayer Times", desc: "Live countdown & offline calculation" },
        { icon: "📿", title: "Adhkar & Tasbih", desc: "Daily remembrance & digital counter" },
      ];

  return (
    <main className={`download-shell ${dark ? "dark" : "light"}`} dir={isArabic ? "rtl" : "ltr"}>
      <article className="install-showcase-card ornament-surface">
        <CardRosetteOrnament position="corner-start" size={172} />
        <CardRosetteOrnament position="corner-end" size={172} />
        <div className="download-header-bar">
          <Link href="/" className="secondary-button">
            {isArabic ? `→ ${t.backToApp}` : `← ${t.backToApp}`}
          </Link>
          <div className="download-controls">
            <ThemeToggleButton dark={dark} label={themeToggleLabel} compact onToggle={toggleTheme} />
            <button type="button" className="language-button" onClick={() => setLocale(isArabic ? "en" : "ar")}>
              {isArabic ? t.englishShort : t.arabicShort}
            </button>
          </div>
        </div>

        <div className="install-hero-arch">
          <div className="install-icon-halo">
            <Image src="/yaqeen-emblem-512.png" width={116} height={116} alt={t.downloadPageTitle} className="app-icon-rounded" priority />
          </div>
          <span className="install-badge-pill">
            {isArabic ? "تطبيق إسلامي متكامل • مجاني • يعمل دون إنترنت" : "Complete Islamic PWA • Free • Offline-ready"}
          </span>
          <h1>{t.downloadPageTitle}</h1>
          <p>{isArabic ? "القرآن الكريم المزخرف، اتجاه القبلة، مواقيت الصلاة، والأذكار" : "Ornate Quran, Live Qibla, Prayer Times & Adhkar"}</p>

          <div className="install-cta-stack">
            {isInstalled ? (
              <Link href="/" className="primary-button install-main-cta">
                {isArabic ? "التطبيق مثبّت بالفعل — افتح يقين ✓" : "Already installed — Open Yaqeen ✓"}
              </Link>
            ) : (
              <>
                {platform !== "ios" && apkUrl && (
                  <>
                    <a className="primary-button install-main-cta" href={apkUrl} download="yaqeen.apk">
                      ⬇ {isArabic ? "تحميل تطبيق يقين للأندرويد (APK)" : "Download Yaqeen Android App (APK)"}
                    </a>
                    <small className="muted">
                      {isArabic
                        ? "بعد التحميل خلال ثانية، اضغط «فتح» ثم «تثبيت» ليظهر يقين على شاشتك الرئيسية (0.8 ميجا • ألوان ثابتة 100%)."
                        : "After the 1-second download, tap “Open” then “Install” (0.8 MB • 100% locked colors)."}
                    </small>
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
                        ? "ملاحظة للآيفون: نظام iOS لا ينزّل ملفات APK، بل يُثبّت التطبيق مباشرة من متصفح Safari عبر «إضافة إلى الشاشة الرئيسية»."
                        : "iPhone note: iOS installs Yaqeen directly from Safari via “Add to Home Screen” (no APK file needed)."}
                    </small>
                    <ol>
                      <li><span>1</span><p>{t.iosStepOne}</p></li>
                      <li><span>2</span><p>{t.iosStepTwo}</p></li>
                      <li><span>3</span><p>{t.iosStepThree}</p></li>
                    </ol>
                    <Link href="/?preview=1" className="primary-button install-main-cta">
                      {isArabic ? "تشغيل التطبيق الآن في Safari" : "Launch Yaqeen Now in Safari"}
                    </Link>
                  </div>
                )}
              </>
            )}
          </div>
        </div>

        <div className="install-features-grid">
          {features.map((feat) => (
            <div className="install-feature-tile" key={feat.title}>
              <span aria-hidden="true">{feat.icon}</span>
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
              <QRCodeSVG value={downloadUrl} size={184} level="M" includeMargin bgColor="#FBF8EE" fgColor="#061A15" aria-label={t.downloadQr} />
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
