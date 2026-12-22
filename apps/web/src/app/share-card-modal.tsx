"use client";

import { useEffect, useState } from "react";
import { renderShareCardDataUrl, type CardStyle } from "./lib/share-card";

type Props = {
  open: boolean;
  eyebrow: string;
  text: string;
  subtitle: string;
  isArabic: boolean;
  onClose: () => void;
};

export function ShareCardModal({ open, eyebrow, text, subtitle, isArabic, onClose }: Props) {
  const [style, setStyle] = useState<CardStyle>("emerald");
  const [previewUrl, setPreviewUrl] = useState("");
  const [busy, setBusy] = useState(false);
  const [status, setStatus] = useState("");
  const [error, setError] = useState("");

  useEffect(() => {
    if (!open) return;
    let active = true;
    setStatus("");
    setError("");
    void renderShareCardDataUrl({ text, subtitle, eyebrow, style })
      .then((url) => {
        if (active) setPreviewUrl(url);
      })
      .catch(() => {
        if (active) {
          setError(isArabic ? "تعذر تجهيز البطاقة الآن، يرجى المحاولة مرة أخرى." : "Could not render card image.");
        }
      });
    return () => {
      active = false;
    };
  }, [open, text, subtitle, eyebrow, style, isArabic]);

  if (!open) return null;

  async function downloadPng() {
    if (!previewUrl) return;
    if (window.YaqeenNative?.saveImageToGallery) {
      const ok = window.YaqeenNative.saveImageToGallery(previewUrl, `yaqeen-card-${Date.now()}.png`);
      setStatus(
        ok
          ? isArabic ? "تم حفظ البطاقة في الاستديو (Pictures/Yaqeen) ✓" : "Saved to Gallery (Pictures/Yaqeen) ✓"
          : isArabic ? "تعذر حفظ الصورة في الاستديو" : "Could not save image to Gallery",
      );
      return;
    }
    const link = document.createElement("a");
    link.href = previewUrl;
    link.download = "yaqeen-card.png";
    link.click();
    setStatus(isArabic ? "تم حفظ البطاقة على جهازك ✓" : "Card saved to your device ✓");
  }

  async function sharePng() {
    if (!previewUrl) return;
    setBusy(true);
    try {
      const caption = `${text}\n— ${subtitle}`;
      if (window.YaqeenNative?.shareImageToWhatsApp) {
        window.YaqeenNative.shareImageToWhatsApp(previewUrl, eyebrow, caption);
        setStatus(isArabic ? "جارٍ فتح واتساب للمشاركة ✓" : "Opening WhatsApp to share ✓");
        return;
      }
      const response = await fetch(previewUrl);
      const blob = await response.blob();
      const file = new File([blob], "yaqeen-card.png", { type: "image/png" });
      if (navigator.canShare && navigator.canShare({ files: [file] }) && navigator.share) {
        await navigator.share({
          title: eyebrow,
          text: caption,
          files: [file],
        });
        setStatus(isArabic ? "تمت المشاركة ✓" : "Shared ✓");
      } else {
        await downloadPng();
        const waUrl = `https://wa.me/?text=${encodeURIComponent(caption)}`;
        window.open(waUrl, "_blank", "noopener,noreferrer");
      }
    } catch (error) {
      if (error instanceof DOMException && error.name === "AbortError") return;
      await downloadPng();
    } finally {
      setBusy(false);
    }
  }

  const L = isArabic
    ? {
        title: "بطاقة جاهزة للمشاركة",
        emerald: "زمردي ملكي",
        midnight: "ليلي ذهبي",
        ivory: "عاجي ناعم",
        share: "مشاركة كصورة (واتساب / حالة)",
        save: "حفظ الصورة",
        close: "إغلاق",
      }
    : {
        title: "Shareable Islamic Card",
        emerald: "Royal Emerald",
        midnight: "Midnight Gold",
        ivory: "Warm Ivory",
        share: "Share as Image",
        save: "Save PNG",
        close: "Close",
      };

  return (
    <div className="sheet-backdrop" onClick={onClose}>
      <section
        className="sheet share-card-sheet"
        role="dialog"
        aria-modal="true"
        aria-label={L.title}
        onClick={(event) => event.stopPropagation()}
      >
        <span className="sheet-grip" aria-hidden="true" />
        <header className="sheet-head">
          <h3>{L.title}</h3>
          <button type="button" className="sheet-close" aria-label={L.close} onClick={onClose}>✕</button>
        </header>

        <div className="sheet-filter-pills" role="group">
          {(["emerald", "midnight", "ivory"] as CardStyle[]).map((opt) => (
            <button key={opt} type="button" className={style === opt ? "active" : ""} onClick={() => setStyle(opt)}>
              {opt === "emerald" ? L.emerald : opt === "midnight" ? L.midnight : L.ivory}
            </button>
          ))}
        </div>

        <div className="share-card-preview-box">
          {previewUrl ? (
            // eslint-disable-next-line @next/next/no-img-element
            <img src={previewUrl} alt={eyebrow} className="share-card-preview-img" />
          ) : error ? (
            <p className="error-message">{error}</p>
          ) : (
            <div className="quran-loading">…</div>
          )}
        </div>

        {status && <p className="download-message">{status}</p>}

        <div className="download-share-actions">
          <button type="button" className="primary-button" disabled={busy || !previewUrl} onClick={() => void sharePng()}>
            {L.share}
          </button>
          <button type="button" className="secondary-button" disabled={!previewUrl} onClick={() => void downloadPng()}>
            {L.save}
          </button>
        </div>
      </section>
    </div>
  );
}
