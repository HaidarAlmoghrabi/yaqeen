"use client";

import { useEffect, useRef, useState } from "react";

type SectionId = "home" | "quran" | "qibla" | "settings";

function TasbihBeadsIcon({ size = 28 }: { size?: number }) {
  return (
    <svg
      viewBox="0 0 36 36"
      width={size}
      height={size}
      fill="none"
      stroke="currentColor"
      strokeWidth="1.9"
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
    >
      {/* Circular beads loop */}
      <circle cx="18" cy="7" r="2.2" fill="currentColor" />
      <circle cx="24.2" cy="9.4" r="2" />
      <circle cx="27.2" cy="15.2" r="2" fill="currentColor" />
      <circle cx="25.2" cy="21.4" r="2" />
      <circle cx="10.8" cy="21.4" r="2" />
      <circle cx="8.8" cy="15.2" r="2" fill="currentColor" />
      <circle cx="11.8" cy="9.4" r="2" />
      {/* Imam bead & tassel */}
      <path d="M15.2 24.4L18 22.8l2.8 1.6-1.2 3.2h-3.2l-1.2-3.2Z" fill="currentColor" />
      <path d="M18 27.6v4.6" />
      <path d="M15.8 31.8l2.2-1.8 2.2 1.8" />
    </svg>
  );
}

export function RadialTasbihNav({
  section,
  isArabic,
  navItems,
  onSelectSection,
  onOpenAdhkar,
  onOpenTasbih,
  onOpenNames,
  onOpenKursi,
  renderIcon,
}: {
  section: SectionId;
  isArabic: boolean;
  navItems: { id: SectionId; label: string }[];
  onSelectSection: (id: SectionId) => void;
  onOpenAdhkar: () => void;
  onOpenTasbih: () => void;
  onOpenNames: () => void;
  onOpenKursi: () => void;
  renderIcon: (id: SectionId) => React.ReactNode;
}) {
  const [open, setOpen] = useState(false);
  const [mounted, setMounted] = useState(false);
  const closeTimerRef = useRef<number | null>(null);

  const firstPair = navItems.slice(0, 2);
  const secondPair = navItems.slice(2, 4);

  useEffect(() => {
    return () => {
      if (closeTimerRef.current !== null) {
        window.clearTimeout(closeTimerRef.current);
      }
    };
  }, []);

  const toggleMenu = (nextState?: boolean) => {
    const target = typeof nextState === "boolean" ? nextState : !open;
    if (closeTimerRef.current !== null) {
      window.clearTimeout(closeTimerRef.current);
      closeTimerRef.current = null;
    }
    if (target) {
      setMounted(true);
      // Wait a frame so the CSS transition triggers cleanly
      window.requestAnimationFrame(() => {
        setOpen(true);
      });
    } else {
      setOpen(false);
      // Keep mounted during the smooth reverse fan-sweep closing animation
      closeTimerRef.current = window.setTimeout(() => {
        setMounted(false);
        closeTimerRef.current = null;
      }, 360);
    }
  };

  const handleAction = (fn: () => void) => {
    try {
      if ("vibrate" in navigator) navigator.vibrate(20);
    } catch {}
    toggleMenu(false);
    fn();
  };

  return (
    <>
      {mounted && (
        <div
          className={`radial-backdrop ${open ? "is-open" : "is-closing"}`}
          aria-hidden="true"
          onClick={() => toggleMenu(false)}
        />
      )}

      {mounted && (
        <div
          className="radial-fan-shell"
          role="dialog"
          aria-label={isArabic ? "اختصارات الذكر والمسبحة" : "Dhikr & Tasbih Shortcuts"}
        >
          <div className={`radial-fan-arc ${open ? "is-open" : "is-closing"}`}>
            {/* Subtle alternating radial wedge shading like a real folding fan */}
            <div className="radial-wedge-bg" aria-hidden="true" />
            <span className="radial-divider radial-divider-v" aria-hidden="true" />
            <span className="radial-divider radial-divider-l" aria-hidden="true" />
            <span className="radial-divider radial-divider-r" aria-hidden="true" />

            {/* Top-left wedge: Adhkar */}
            <button
              type="button"
              className="radial-item radial-pos-1"
              onClick={() => handleAction(onOpenAdhkar)}
            >
              <span className="radial-item-orb">
                <svg viewBox="0 0 24 24" width="22" height="22" fill="none" stroke="currentColor" strokeWidth="1.9">
                  <path d="M12 3 4 6.5v5.5c0 5 3.4 8.5 8 10 4.6-1.5 8-5 8-10V6.5L12 3Z" />
                  <path d="M12 8v5M9.5 10.5h5" />
                </svg>
              </span>
              <strong>{isArabic ? "الأذكار" : "Adhkar"}</strong>
            </button>

            {/* Top-right wedge: Electronic Tasbih */}
            <button
              type="button"
              className="radial-item radial-pos-2"
              onClick={() => handleAction(onOpenTasbih)}
            >
              <span className="radial-item-orb">
                <TasbihBeadsIcon size={22} />
              </span>
              <strong>{isArabic ? "المسبحة" : "Tasbih"}</strong>
            </button>

            {/* Bottom-left wedge: 99 Names */}
            <button
              type="button"
              className="radial-item radial-pos-3"
              onClick={() => handleAction(onOpenNames)}
            >
              <span className="radial-item-orb">
                <svg viewBox="0 0 24 24" width="22" height="22" fill="none" stroke="currentColor" strokeWidth="1.9">
                  <path d="M12 3l2.2 4.6L19 9l-3.6 3.5.9 5L12 15.1 7.7 17.5l.9-5L5 9l4.8-1.4L12 3Z" />
                </svg>
              </span>
              <strong>{isArabic ? "الأسماء" : "99 Names"}</strong>
            </button>

            {/* Bottom-right wedge: Ayat al-Kursi */}
            <button
              type="button"
              className="radial-item radial-pos-4"
              onClick={() => handleAction(onOpenKursi)}
            >
              <span className="radial-item-orb">
                <svg viewBox="0 0 24 24" width="22" height="22" fill="none" stroke="currentColor" strokeWidth="1.9">
                  <path d="M4 19.5A2.5 2.5 0 0 1 6.5 17H20" />
                  <path d="M6.5 2H20v20H6.5A2.5 2.5 0 0 1 4 19.5v-15A2.5 2.5 0 0 1 6.5 2Z" />
                  <path d="M9 8h6M9 12h4" />
                </svg>
              </span>
              <strong>{isArabic ? "آية الكرسي" : "Al-Kursi"}</strong>
            </button>
          </div>
        </div>
      )}

      <nav className="mobile-radial-dock" aria-label={isArabic ? "التنقل الرئيسي" : "Main navigation"}>
        {firstPair.map((item) => (
          <button
            type="button"
            key={item.id}
            className={`dock-tab ${section === item.id ? "active" : ""}`}
            onClick={() => {
              toggleMenu(false);
              onSelectSection(item.id);
            }}
          >
            {renderIcon(item.id)}
            <span>{item.label}</span>
          </button>
        ))}

        {/* Elevated Center Glowing Tasbih Button — stays a Tasbih and animates (NO X icon!) */}
        <div className="dock-center-slot">
          <button
            type="button"
            className={`dock-tasbih-fab ${open ? "open" : ""}`}
            aria-expanded={open}
            aria-label={isArabic ? "فتح قائمة الأذكار والمسبحة" : "Open Dhikr & Tasbih menu"}
            onClick={() => {
              try {
                if ("vibrate" in navigator) navigator.vibrate(25);
              } catch {}
              toggleMenu();
            }}
          >
            <span className="dock-tasbih-icon-wrap">
              <TasbihBeadsIcon size={30} />
            </span>
          </button>
        </div>

        {secondPair.map((item) => (
          <button
            type="button"
            key={item.id}
            className={`dock-tab ${section === item.id ? "active" : ""}`}
            onClick={() => {
              toggleMenu(false);
              onSelectSection(item.id);
            }}
          >
            {renderIcon(item.id)}
            <span>{item.label}</span>
          </button>
        ))}
      </nav>
    </>
  );
}
