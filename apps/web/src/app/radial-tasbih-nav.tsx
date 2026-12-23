"use client";

import { useEffect, useRef, useState } from "react";

type SectionId = "home" | "quran" | "qibla" | "settings";

function TasbihBeadsIcon({ size = 30 }: { size?: number }) {
  return (
    <svg
      viewBox="0 0 40 40"
      width={size}
      height={size}
      fill="none"
      aria-hidden="true"
    >
      {/* Delicate cord connecting the beads loop */}
      <path
        d="M20 6.5 C27.5 6.5, 31.5 12.2, 30.2 18.8 C29.3 23.2, 25.6 25.6, 20 26.8 C14.4 25.6, 10.7 23.2, 9.8 18.8 C8.5 12.2, 12.5 6.5, 20 6.5 Z"
        stroke="currentColor"
        strokeWidth="1.2"
        strokeOpacity="0.65"
      />
      {/* Symmetrical teardrop loop of polished beads */}
      <circle cx="20" cy="6.6" r="2.35" fill="currentColor" />
      <circle cx="25.2" cy="8.1" r="2.15" fill="currentColor" />
      <circle cx="28.8" cy="11.9" r="2.15" fill="currentColor" />
      <circle cx="30.2" cy="17.0" r="2.15" fill="currentColor" />
      <circle cx="28.6" cy="21.9" r="2.1" fill="currentColor" />
      <circle cx="24.8" cy="25.0" r="2.0" fill="currentColor" />
      <circle cx="15.2" cy="25.0" r="2.0" fill="currentColor" />
      <circle cx="11.4" cy="21.9" r="2.1" fill="currentColor" />
      <circle cx="9.8" cy="17.0" r="2.15" fill="currentColor" />
      <circle cx="11.2" cy="11.9" r="2.15" fill="currentColor" />
      <circle cx="14.8" cy="8.1" r="2.15" fill="currentColor" />
      {/* Carved Imam bead (الشاهد) */}
      <rect x="18.1" y="25.6" width="3.8" height="4.8" rx="1.9" fill="currentColor" />
      <circle cx="20" cy="31.5" r="1.35" fill="currentColor" />
      {/* Flowing 3-strand silk tassel (الشرّابة) */}
      <path d="M20 32.8 V37.2" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" />
      <path d="M18.6 32.8 L16.6 36.8" stroke="currentColor" strokeWidth="1.35" strokeLinecap="round" />
      <path d="M21.4 32.8 L23.4 36.8" stroke="currentColor" strokeWidth="1.35" strokeLinecap="round" />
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
      // Double RAF ensures initial stacked frame renders before staggering open
      window.requestAnimationFrame(() => {
        window.requestAnimationFrame(() => {
          setOpen(true);
        });
      });
    } else {
      setOpen(false);
      closeTimerRef.current = window.setTimeout(() => {
        setMounted(false);
        closeTimerRef.current = null;
      }, 650);
    }
  };

  const handleAction = (fn: () => void) => {
    try {
      if ("vibrate" in navigator) navigator.vibrate(20);
    } catch {}
    toggleMenu(false);
    fn();
  };

  // 4 true individual 45° folding fan blades radiating from bottom-center pivot
  const blades = [
    {
      id: "names",
      className: "fan-blade fan-blade-1",
      angleDeg: -67.5,
      onClick: onOpenNames,
      label: isArabic ? (
        <>
          أسماء الله
          <br />
          الحسنى
        </>
      ) : (
        "99 Names"
      ),
      icon: (
        <svg viewBox="0 0 24 24" width="21" height="21" fill="none" stroke="currentColor" strokeWidth="1.9">
          <path d="M12 3l2.2 4.6L19 9l-3.6 3.5.9 5L12 15.1 7.7 17.5l.9-5L5 9l4.8-1.4L12 3Z" />
        </svg>
      ),
    },
    {
      id: "adhkar",
      className: "fan-blade fan-blade-2",
      angleDeg: -22.5,
      onClick: onOpenAdhkar,
      label: isArabic ? "الأذكار" : "Adhkar",
      icon: (
        <svg viewBox="0 0 24 24" width="21" height="21" fill="none" stroke="currentColor" strokeWidth="1.9">
          <path d="M12 3 4 6.5v5.5c0 5 3.4 8.5 8 10 4.6-1.5 8-5 8-10V6.5L12 3Z" />
          <path d="M12 8v5M9.5 10.5h5" />
        </svg>
      ),
    },
    {
      id: "tasbih",
      className: "fan-blade fan-blade-3",
      angleDeg: 22.5,
      onClick: onOpenTasbih,
      label: isArabic ? "المسبحة" : "Tasbih",
      icon: <TasbihBeadsIcon size={23} />,
    },
    {
      id: "kursi",
      className: "fan-blade fan-blade-4",
      angleDeg: 67.5,
      onClick: onOpenKursi,
      label: isArabic ? "آية الكرسي" : "Al-Kursi",
      icon: (
        <svg viewBox="0 0 24 24" width="21" height="21" fill="none" stroke="currentColor" strokeWidth="1.9">
          <path d="M4 19.5A2.5 2.5 0 0 1 6.5 17H20" />
          <path d="M6.5 2H20v20H6.5A2.5 2.5 0 0 1 4 19.5v-15A2.5 2.5 0 0 1 6.5 2Z" />
          <path d="M9 8h6M9 12h4" />
        </svg>
      ),
    },
  ];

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
          className="fan-stage"
          role="dialog"
          aria-label={isArabic ? "اختصارات الذكر والمسبحة" : "Dhikr & Tasbih Shortcuts"}
        >
          <div className="fan-pivot-box">
            {/* Layer 1: Clipped wedge backgrounds only (no text inside clip-path) */}
            <div className="fan-blades-layer" aria-hidden="true">
              {blades.map((b) => (
                <div
                  key={`bg-${b.id}`}
                  className={`${b.className} ${open ? "is-open" : "is-closing"}`}
                />
              ))}
            </div>

            {/* Layer 2: Unclipped interactive buttons traveling above the blades */}
            <div className="fan-items-layer">
              {blades.map((b, idx) => (
                <div
                  key={b.id}
                  className={`fan-item-arm fan-item-arm-${idx + 1} ${open ? "is-open" : "is-closing"}`}
                >
                  <button
                    type="button"
                    className={`fan-item-btn fan-item-btn-${idx + 1}`}
                    onClick={() => handleAction(b.onClick)}
                  >
                    <span className="radial-item-orb">{b.icon}</span>
                    <strong>{b.label}</strong>
                  </button>
                </div>
              ))}
            </div>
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

        {/* Elevated Center Glowing Tasbih Button — stays a Tasbih and rotates smoothly */}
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
              <TasbihBeadsIcon size={34} />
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
