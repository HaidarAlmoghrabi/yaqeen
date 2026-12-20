"use client";

import { useEffect, useState } from "react";
import Image from "next/image";
import Link from "next/link";
import { QRCodeSVG } from "qrcode.react";
import arabicMessages from "../../../messages/ar.json";
import englishMessages from "../../../messages/en.json";
import type { InstallPrompt } from "../lib/install-prompt";
import { useThemeMode } from "../lib/use-theme-mode";
import { ThemeToggleButton } from "../theme-toggle";

type Locale = "ar" | "en";
type Platform = "android" | "ios" | "other";

const translations = { ar: arabicMessages, en: englishMessages } satisfies Record<Locale, Record<string, string>>;
const apkUrl = process.env.NEXT_PUBLIC_ANDROID_APK_URL?.trim();

export default function DownloadPage() {
  const [locale, setLocale] = useState<Locale>("ar");
  const [platform, setPlatform] = useState<Platform>("other");
  const [installPrompt, setInstallPrompt] = useState<InstallPrompt | null>(null);
  const [downloadUrl, setDownloadUrl] = useState("");
  const [message, setMessage] = useState("");
  const { dark, toggleTheme } = useThemeMode();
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

    const onPromptAvailable = () => {
      if (window.__deferredPrompt) setInstallPrompt(window.__deferredPrompt);
    };
    window.addEventListener("yaqeen-install-prompt", onPromptAvailable);
    onPromptAvailable();
    return () => window.removeEventListener("yaqeen-install-prompt", onPromptAvailable);
  }, []);

  async function installPwa() {
    if (!installPrompt) return;
    try {
      await installPrompt.prompt();
      await installPrompt.userChoice;
      window.__deferredPrompt = undefined;
      setInstallPrompt(null);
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

  return (
    <main className={`download-shell ${dark ? "dark" : "light"}`} dir={locale === "ar" ? "rtl" : "ltr"}>
      <article className="download-card">
        <div className="download-header-bar">
          <Link href="/" className="secondary-button">
            {t.backToApp}
          </Link>
          <div className="download-controls">
            <ThemeToggleButton dark={dark} label={themeToggleLabel} compact onToggle={toggleTheme} />
            <button type="button" className="language-button" onClick={() => setLocale(locale === "ar" ? "en" : "ar")}>
              {locale === "ar" ? t.englishShort : t.arabicShort}
            </button>
          </div>
        </div>
        <Image src="/logo.png" width={112} height={112} alt={t.downloadPageTitle} className="download-logo app-icon-rounded" priority />
        <h1>{t.downloadPageTitle}</h1>
        <p>{t.downloadPageSubtitle}</p>
        <div className="download-actions">
          {platform === "android" && apkUrl && (
            <a className="primary-button" href={apkUrl} download>{t.downloadApk}</a>
          )}
          {platform === "ios" && (
            <section className="download-steps">
              <h2>{t.installIos}</h2>
              <p>{t.iosStepOne}</p>
              <p>{t.iosStepTwo}</p>
              <p>{t.iosStepThree}</p>
            </section>
          )}
          {platform !== "ios" && (
            <>
              <button type="button" className="primary-button" onClick={() => void installPwa()} disabled={!installPrompt}>
                {t.installPwa}
              </button>
              <p>{installPrompt ? t.installPwaHint : t.installHint}</p>
            </>
          )}
        </div>
        <section className="download-qr-card" aria-labelledby="download-qr-title">
          <h2 id="download-qr-title">{t.downloadQr}</h2>
          <p>{t.downloadQrHint}</p>
          {downloadUrl && (
            <div className="download-qr-frame">
              <QRCodeSVG value={downloadUrl} size={208} level="M" includeMargin bgColor="#FBF8EE" fgColor="#08261F" aria-label={t.downloadQr} />
            </div>
          )}
          {downloadUrl && <code className="download-url">{downloadUrl}</code>}
          <div className="download-share-actions">
            <button type="button" className="secondary-button" onClick={() => void copyDownloadLink()} disabled={!downloadUrl}>
              {t.copyDownloadLink}
            </button>
            <button type="button" className="secondary-button" onClick={() => void shareDownloadLink()} disabled={!downloadUrl}>
              {t.shareDownloadLink}
            </button>
          </div>
        </section>
        {message && <p className="download-message" role="status">{message}</p>}
      </article>
    </main>
  );
}
