"use client";

import { useEffect, useState } from "react";
import Image from "next/image";
import { QRCodeSVG } from "qrcode.react";
import type { InstallPrompt } from "./lib/install-prompt";
import { ANDROID_APK_URL } from "./lib/native-bridge";
import { AmbientBackdrop } from "./ambient-backdrop";
import { CardRosetteOrnament } from "./prayer-art";
import { ThemeToggleButton } from "./theme-toggle";

type Props = {
  dark: boolean;
  isArabic: boolean;
  installPrompt: InstallPrompt | null;
  onInstall: () => Promise<void>;
  onContinueInBrowser?: () => void;
  onToggleTheme: () => void;
  onToggleLocale: () => void;
};

type Platform = "android" | "ios" | "other";

export function InstallGate({
  dark,
  isArabic,
  installPrompt,
  onInstall,
  onContinueInBrowser,
  onToggleTheme,
  onToggleLocale,
}: Props) {
  const [platform, setPlatform] = useState<Platform>("other");
  const [iosInAppBrowser, setIosInAppBrowser] = useState(false);
  const [shareUrl, setShareUrl] = useState("https://yaqeen-44xu.onrender.com/download?v=5");
  const [statusNote, setStatusNote] = useState("");

  useEffect(() => {
    const ua = navigator.userAgent;
    setShareUrl(`${window.location.origin}/download?v=5`);
    const isIos =
      /iPhone|iPad|iPod/i.test(ua) ||
      (navigator.platform === "MacIntel" && navigator.maxTouchPoints > 1);
    setPlatform(
      /android/i.test(ua)
        ? "android"
        : isIos
          ? "ios"
          : "other",
    );
    if (isIos) {
      setIosInAppBrowser(/CriOS|FxiOS|EdgiOS|WhatsApp|FBAN|FBAV|Instagram|Telegram/i.test(ua));
    }
  }, []);

  async function handleShare() {
    const text = isArabic
      ? `ثبّت تطبيق «يقين» — القرآن الكريم، القبلة، مواقيت الصلاة والأذكار:\n${shareUrl}`
      : `Install Yaqeen App — Noble Quran, Qibla, Prayer Times & Adhkar:\n${shareUrl}`;
    if (navigator.share) {
      try {
        await navigator.share({ title: isArabic ? "تطبيق يقين" : "Yaqeen App", text, url: shareUrl });
        return;
      } catch {
        // Ignore cancel.
      }
    }
    try {
      await navigator.clipboard.writeText(shareUrl);
      setStatusNote(isArabic ? "تم نسخ رابط التثبيت ✓" : "Install link copied ✓");
    } catch {}
  }

  const L = isArabic
    ? {
        badge: "تطبيق مخصص للعمل بعد التثبيت",
        title: "ثبّت تطبيق يقين على جهازك",
        subtitle:
          "لأفضل تجربة بملء الشاشة مع صوت الأذان، تنبيه ربع الساعة، البوصلة، والعمل دون إنترنت — يعمل يقين حصراً بعد تثبيته على الشاشة الرئيسية.",
        installNow: "تثبيت تطبيق يقين الآن",
        androidManual: "من قائمة المتصفح (⋮) في الأعلى اختر «تثبيت التطبيق / Install app»",
        androidTip: "اختر «تثبيت التطبيق» (وليس إضافة اختصار) ليفتح يقين بملء الشاشة دون شريط المتصفح.",
        iosTitle: "خطوات التثبيت على آيفون (Safari):",
        iosWarn: "تأكد من فتح الرابط في متصفح Safari (سفاري) وليس داخل واتساب أو تيليجرام.",
        ios1: "اضغط زر المشاركة (⬆️) أسفل متصفح Safari.",
        ios2: "اختر «إضافة إلى الشاشة الرئيسية» (Add to Home Screen).",
        ios3: "اضغط «إضافة» ثم افتح تطبيق «يقين» من شاشتك الرئيسية.",
        qrTitle: "أو امسح الرمز بهاتفك للتثبيت المباشر",
        shareBtn: "مشاركة رابط التطبيق",
        themeLabel: dark ? "الوضع النهاري" : "الوضع الليلي",
      }
    : {
        badge: "Installed App Experience Only",
        title: "Install Yaqeen on Your Device",
        subtitle:
          "For full-screen immersion, Adhan alerts, 15-minute reminders, Qibla compass, and offline access — Yaqeen runs exclusively as an installed app.",
        installNow: "Install Yaqeen App Now",
        androidManual: "Open browser menu (⋮) and choose “Install app”",
        androidTip: "Choose “Install app” (not “Add shortcut”) for full-screen standalone mode.",
        iosTitle: "How to install on iPhone (Safari):",
        iosWarn: "Make sure you open this link in Safari (not inside WhatsApp or Telegram).",
        ios1: "Tap the Share icon (⬆️) at the bottom of Safari.",
        ios2: "Scroll down and tap “Add to Home Screen”.",
        ios3: "Tap “Add”, then launch Yaqeen from your Home Screen.",
        qrTitle: "Or scan with your phone to install",
        shareBtn: "Share App Link",
        themeLabel: dark ? "Light mode" : "Dark mode",
      };

  const features = isArabic
    ? [
        { icon: "۞", title: "المصحف المزخرف", desc: "114 سورة و30 جزءاً و5 قرّاء" },
        { icon: "🧭", title: "القبلة الدقيقة", desc: "بوصلة حية عبر GPS" },
        { icon: "🔔", title: "الأذان وتنبيه ربع ساعة", desc: "إشعارات وتنبيه هادئ قبل الصلاة" },
        { icon: "📿", title: "الأذكار والختمة", desc: "أذكار ومسبحة وبطاقات للمشاركة" },
      ]
    : [
        { icon: "۞", title: "Ornate Mushaf", desc: "114 Surahs, 30 Ajza & 5 reciters" },
        { icon: "🧭", title: "Live Qibla", desc: "Precision GPS compass" },
        { icon: "🔔", title: "Adhan & 15m Alert", desc: "Gentle chime & prayer alerts" },
        { icon: "📿", title: "Adhkar & Khatma", desc: "Daily wird & shareable cards" },
      ];

  return (
    <main className={`download-shell install-gate-shell ${dark ? "dark" : "light"}`} dir={isArabic ? "rtl" : "ltr"}>
      <AmbientBackdrop />
      <article className="install-showcase-card install-gate-card ornament-surface">
        <CardRosetteOrnament position="corner-start" size={172} />
        <CardRosetteOrnament position="corner-end" size={172} />
        <div className="download-header-bar">
          <span className="install-gate-lock-pill">🔒 {L.badge}</span>
          <div className="download-controls">
            <ThemeToggleButton dark={dark} label={L.themeLabel} compact onToggle={onToggleTheme} />
            <button type="button" className="language-button" onClick={onToggleLocale}>
              {isArabic ? "EN" : "ع"}
            </button>
          </div>
        </div>

        <div className="install-hero-arch">
          <div className="install-icon-halo">
            <Image
              src="/yaqeen-emblem-512.png"
              width={116}
              height={116}
              alt="يقين"
              className="app-icon-rounded"
              priority
            />
          </div>
          <h1>{L.title}</h1>
          <p>{L.subtitle}</p>

          <div className="install-cta-stack">
            {platform !== "ios" && (
              <>
                <a className="primary-button install-main-cta" href={ANDROID_APK_URL} download="yaqeen.apk">
                  ⬇ {isArabic ? "تحميل تطبيق يقين للأندرويد (APK)" : "Download Yaqeen Android App (APK)"}
                </a>
                <small className="muted">
                  {isArabic
                    ? "بعد التحميل خلال ثانية، اضغط «فتح» ثم «تثبيت» ليظهر يقين على شاشتك الرئيسية (0.8 ميجا • ألوان ثابتة 100%)."
                    : "After the 1-second download, tap “Open” then “Install” (0.8 MB • 100% locked colors)."}
                </small>
                {installPrompt && (
                  <button
                    type="button"
                    className="secondary-button install-main-cta"
                    onClick={() => void onInstall()}
                  >
                    {isArabic ? "أو التثبيت عبر المتصفح (PWA)" : L.installNow}
                  </button>
                )}
              </>
            )}

            {platform === "ios" && (
              <div className="ios-visual-steps">
                <h2>{L.iosTitle}</h2>
                <small className="muted">
                  {iosInAppBrowser
                    ? isArabic
                      ? "أنت تفتح الرابط من متصفح غير Safari! انسخ الرابط أدناه وافتحه في متصفح Safari لتثبيت التطبيق."
                      : "You are not in Safari! Copy the link below and open it in Safari to install Yaqeen."
                    : L.iosWarn}
                </small>
                <ol>
                  <li><span>1</span><p>{L.ios1}</p></li>
                  <li><span>2</span><p>{L.ios2}</p></li>
                  <li><span>3</span><p>{L.ios3}</p></li>
                </ol>
                {iosInAppBrowser && (
                  <button
                    type="button"
                    className="secondary-button install-main-cta"
                    onClick={() => {
                      void navigator.clipboard.writeText(window.location.origin).then(() => {
                        setStatusNote(isArabic ? "تم نسخ الرابط — الصقه في Safari ✓" : "Link copied — paste in Safari ✓");
                      }).catch(() => {});
                    }}
                  >
                    {isArabic ? "نسخ الرابط لفتحه في Safari" : "Copy link to open in Safari"}
                  </button>
                )}
                {onContinueInBrowser && (
                  <button
                    type="button"
                    className="primary-button install-main-cta"
                    onClick={onContinueInBrowser}
                  >
                    {isArabic ? "فتح التطبيق الآن في Safari" : "Open Yaqeen Now in Safari"}
                  </button>
                )}
              </div>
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

        {platform === "other" && (
          <section className="download-qr-card">
            <div className="download-qr-copy">
              <h2>{L.qrTitle}</h2>
            </div>
            <div className="download-qr-frame">
              <QRCodeSVG
                value={shareUrl}
                size={168}
                level="M"
                includeMargin
                bgColor="#FBF8EE"
                fgColor="#061A15"
                aria-label={L.qrTitle}
              />
            </div>
          </section>
        )}

        <div className="install-gate-footer">
          <button type="button" className="secondary-button" onClick={() => void handleShare()}>
            {L.shareBtn}
          </button>
          {statusNote && <small className="muted">{statusNote}</small>}
        </div>
      </article>
    </main>
  );
}
