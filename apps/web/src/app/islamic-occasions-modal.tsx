"use client";

import { memo, useMemo } from "react";

type HijriParts = { year: number; month: number; day: number };

function getHijriParts(date: Date): HijriParts {
  try {
    const fmt = new Intl.DateTimeFormat("en-u-ca-islamic-umalqura-nu-latn", {
      year: "numeric",
      month: "numeric",
      day: "numeric",
    });
    const parts = fmt.formatToParts(date);
    const year = Number(parts.find((p) => p.type === "year")?.value ?? 1448);
    const month = Number(parts.find((p) => p.type === "month")?.value ?? 1);
    const day = Number(parts.find((p) => p.type === "day")?.value ?? 1);
    return { year, month, day };
  } catch {
    return { year: 1448, month: 7, day: 14 };
  }
}

function getArabicHijriMonthName(month: number): string {
  const names = [
    "",
    "محرّم",
    "صفر",
    "ربيع الأول",
    "ربيع الآخر",
    "جمادى الأولى",
    "جمادى الآخرة",
    "رجب",
    "شعبان",
    "رمضان",
    "شوّال",
    "ذو القعدة",
    "ذو الحجة",
  ];
  return names[month] ?? "";
}

function findNextGregorianForHijri(targetMonth: number, targetDay: number, today: Date): { date: Date; daysLeft: number } {
  const start = new Date(today.getFullYear(), today.getMonth(), today.getDate());
  for (let i = 0; i <= 380; i++) {
    const d = new Date(start);
    d.setDate(start.getDate() + i);
    const h = getHijriParts(d);
    if (h.month === targetMonth && h.day === targetDay) {
      return { date: d, daysLeft: i };
    }
  }
  return { date: start, daysLeft: 0 };
}

function findNextWhiteDays(today: Date): { date: Date; daysLeft: number; monthName: string } {
  const start = new Date(today.getFullYear(), today.getMonth(), today.getDate());
  for (let i = 0; i <= 40; i++) {
    const d = new Date(start);
    d.setDate(start.getDate() + i);
    const h = getHijriParts(d);
    if (h.day === 13 || h.day === 14 || h.day === 15) {
      return { date: d, daysLeft: i, monthName: getArabicHijriMonthName(h.month) };
    }
  }
  return { date: start, daysLeft: 0, monthName: "" };
}

type Occasion = {
  id: string;
  icon: string;
  titleAr: string;
  titleEn: string;
  hijriLabelAr: string;
  hijriLabelEn: string;
  date: Date;
  daysLeft: number;
  highlight?: boolean;
};

export const IslamicOccasionsModal = memo(function IslamicOccasionsModal({
  open,
  isArabic,
  onClose,
}: {
  open: boolean;
  isArabic: boolean;
  onClose: () => void;
}) {
  const { todayHijri, occasions } = useMemo(() => {
    const now = new Date();
    const h = getHijriParts(now);

    const defs: { id: string; icon: string; month: number; day: number; titleAr: string; titleEn: string; highlight?: boolean }[] = [
      { id: "ramadan", icon: "🌙", month: 9, day: 1, titleAr: "بداية شهر رمضان المبارك", titleEn: "Start of Ramadan", highlight: true },
      { id: "qadr", icon: "✨", month: 9, day: 27, titleAr: "ليلة القدر (27 رمضان)", titleEn: "Laylat al-Qadr (27th)" },
      { id: "fitr", icon: "🎉", month: 10, day: 1, titleAr: "عيد الفطر السعيد", titleEn: "Eid al-Fitr", highlight: true },
      { id: "arafah", icon: "🕋", month: 12, day: 9, titleAr: "يوم عرفة", titleEn: "Day of Arafah" },
      { id: "adha", icon: "🐑", month: 12, day: 10, titleAr: "عيد الأضحى المبارك", titleEn: "Eid al-Adha", highlight: true },
      { id: "newyear", icon: "🕌", month: 1, day: 1, titleAr: "رأس السنة الهجرية", titleEn: "Islamic New Year" },
      { id: "ashura", icon: "🤲", month: 1, day: 10, titleAr: "يوم عاشوراء", titleEn: "Day of Ashura" },
      { id: "mawlid", icon: "🌟", month: 3, day: 12, titleAr: "المولد النبوي الشريف", titleEn: "Mawlid an-Nabi" },
    ];

    const list: Occasion[] = defs.map((def) => {
      const found = findNextGregorianForHijri(def.month, def.day, now);
      return {
        id: def.id,
        icon: def.icon,
        titleAr: def.titleAr,
        titleEn: def.titleEn,
        hijriLabelAr: `${def.day} ${getArabicHijriMonthName(def.month)}`,
        hijriLabelEn: `${def.day} / ${def.month} AH`,
        date: found.date,
        daysLeft: found.daysLeft,
        highlight: def.highlight,
      };
    });

    const white = findNextWhiteDays(now);
    list.push({
      id: "white-days",
      icon: "🌕",
      titleAr: "الأيام البيض القادمة (13-14-15)",
      titleEn: "Upcoming White Days (13-15)",
      hijriLabelAr: white.monthName,
      hijriLabelEn: "Sunnah fasting",
      date: white.date,
      daysLeft: white.daysLeft,
    });

    list.sort((a, b) => a.daysLeft - b.daysLeft);

    return { todayHijri: h, occasions: list };
  }, []);

  if (!open) return null;

  const formatGregorian = (d: Date) =>
    `${String(d.getDate()).padStart(2, "0")}/${String(d.getMonth() + 1).padStart(2, "0")}/${d.getFullYear()}`;

  return (
    <div className="modal-backdrop" role="presentation" onClick={onClose}>
      <section
        className="student-form occasions-modal"
        role="dialog"
        aria-modal="true"
        aria-labelledby="occasions-modal-title"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="sheet-head">
          <div>
            <h3 id="occasions-modal-title" style={{ margin: 0, color: "var(--gold)" }}>
              {isArabic ? "📅 التقويم الهجري والمناسبات" : "📅 Islamic Occasions"}
            </h3>
            <small className="muted">
              {isArabic
                ? `اليوم: ${todayHijri.day} ${getArabicHijriMonthName(todayHijri.month)} ${todayHijri.year} هـ`
                : `Today: ${todayHijri.day}/${todayHijri.month}/${todayHijri.year} AH`}
            </small>
          </div>
          <button type="button" className="sheet-close" aria-label={isArabic ? "إغلاق" : "Close"} onClick={onClose}>
            ✕
          </button>
        </div>

        <div className="occasions-list">
          {occasions.map((item) => (
            <div key={item.id} className={`occasion-row ${item.highlight ? "is-highlight" : ""}`}>
              <div className="occasion-info">
                <span className="occasion-icon" aria-hidden="true">{item.icon}</span>
                <div>
                  <strong>{isArabic ? item.titleAr : item.titleEn}</strong>
                  <small className="muted">
                    {isArabic ? item.hijriLabelAr : item.hijriLabelEn} • {formatGregorian(item.date)}
                  </small>
                </div>
              </div>
              <div className="occasion-countdown">
                {item.daysLeft === 0 ? (
                  <span className="occasion-today">{isArabic ? "اليوم" : "Today"}</span>
                ) : (
                  <>
                    <b>{item.daysLeft}</b>
                    <small>{isArabic ? (item.daysLeft === 1 ? "يوم" : item.daysLeft <= 10 ? "أيام" : "يوماً") : "days"}</small>
                  </>
                )}
              </div>
            </div>
          ))}
        </div>
      </section>
    </div>
  );
});
