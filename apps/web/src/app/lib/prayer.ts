import { CalculationMethod, Coordinates, Madhab, PrayerTimes } from "adhan";

export type PrayerKey = "fajr" | "sunrise" | "dhuhr" | "asr" | "maghrib" | "isha";

export type PrayerDay = Record<PrayerKey, Date>;

export type PrayerCity = {
  id: string;
  nameAr: string;
  nameEn: string;
  countryAr: string;
  countryEn: string;
  latitude: number;
  longitude: number;
  timeZone: string;
  method: "mwl" | "ummAlQura" | "egyptian" | "turkey";
};

export const PRAYER_CITIES: PrayerCity[] = [
  { id: "damascus", nameAr: "دمشق", nameEn: "Damascus", countryAr: "سوريا", countryEn: "Syria", latitude: 33.5102, longitude: 36.29128, timeZone: "Asia/Damascus", method: "mwl" },
  { id: "aleppo", nameAr: "حلب", nameEn: "Aleppo", countryAr: "سوريا", countryEn: "Syria", latitude: 36.2021, longitude: 37.1343, timeZone: "Asia/Damascus", method: "mwl" },
  { id: "homs", nameAr: "حمص", nameEn: "Homs", countryAr: "سوريا", countryEn: "Syria", latitude: 34.7324, longitude: 36.7137, timeZone: "Asia/Damascus", method: "mwl" },
  { id: "latakia", nameAr: "اللاذقية", nameEn: "Latakia", countryAr: "سوريا", countryEn: "Syria", latitude: 35.5317, longitude: 35.7918, timeZone: "Asia/Damascus", method: "mwl" },
  { id: "makkah", nameAr: "مكة المكرمة", nameEn: "Makkah", countryAr: "السعودية", countryEn: "Saudi Arabia", latitude: 21.4225, longitude: 39.8262, timeZone: "Asia/Riyadh", method: "ummAlQura" },
  { id: "madinah", nameAr: "المدينة المنورة", nameEn: "Madinah", countryAr: "السعودية", countryEn: "Saudi Arabia", latitude: 24.4672, longitude: 39.6112, timeZone: "Asia/Riyadh", method: "ummAlQura" },
  { id: "riyadh", nameAr: "الرياض", nameEn: "Riyadh", countryAr: "السعودية", countryEn: "Saudi Arabia", latitude: 24.7136, longitude: 46.6753, timeZone: "Asia/Riyadh", method: "ummAlQura" },
  { id: "jerusalem", nameAr: "القدس", nameEn: "Jerusalem", countryAr: "فلسطين", countryEn: "Palestine", latitude: 31.7683, longitude: 35.2137, timeZone: "Asia/Jerusalem", method: "mwl" },
  { id: "amman", nameAr: "عمّان", nameEn: "Amman", countryAr: "الأردن", countryEn: "Jordan", latitude: 31.9539, longitude: 35.9106, timeZone: "Asia/Amman", method: "mwl" },
  { id: "beirut", nameAr: "بيروت", nameEn: "Beirut", countryAr: "لبنان", countryEn: "Lebanon", latitude: 33.8938, longitude: 35.5018, timeZone: "Asia/Beirut", method: "mwl" },
  { id: "cairo", nameAr: "القاهرة", nameEn: "Cairo", countryAr: "مصر", countryEn: "Egypt", latitude: 30.0444, longitude: 31.2357, timeZone: "Africa/Cairo", method: "egyptian" },
  { id: "istanbul", nameAr: "إسطنبول", nameEn: "Istanbul", countryAr: "تركيا", countryEn: "Turkey", latitude: 41.0082, longitude: 28.9784, timeZone: "Europe/Istanbul", method: "turkey" },
];

export const DEFAULT_CITY = PRAYER_CITIES[0];

// Module-level caches eliminate repeated ICU Intl.DateTimeFormat & astronomical recalculations on every tick
const formatterCache = new Map<string, Intl.DateTimeFormat>();
const prayerDayCache = new Map<string, PrayerDay>();

export function getCachedFormatter(
  locale: string,
  options: Intl.DateTimeFormatOptions,
): Intl.DateTimeFormat {
  const key = `${locale}|${options.timeZone ?? ""}|${options.year ?? ""}|${options.month ?? ""}|${options.day ?? ""}|${options.weekday ?? ""}|${options.hour ?? ""}|${options.minute ?? ""}|${options.hour12 ?? ""}|${options.numberingSystem ?? ""}`;
  let fmt = formatterCache.get(key);
  if (!fmt) {
    fmt = new Intl.DateTimeFormat(locale, options);
    formatterCache.set(key, fmt);
  }
  return fmt;
}

export function getCityById(id: string | null | undefined): PrayerCity {
  return PRAYER_CITIES.find((city) => city.id === id) ?? DEFAULT_CITY;
}

function getCalculationParameters(method: PrayerCity["method"]) {
  const params =
    method === "ummAlQura"
      ? CalculationMethod.UmmAlQura()
      : method === "egyptian"
        ? CalculationMethod.Egyptian()
        : method === "turkey"
          ? CalculationMethod.Turkey()
          : CalculationMethod.MuslimWorldLeague();
  params.madhab = Madhab.Shafi;
  return params;
}

export function getCityDateParts(date: Date, timeZone: string) {
  const parts = getCachedFormatter("en-CA", {
    timeZone,
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).formatToParts(date);
  const value = (type: Intl.DateTimeFormatPartTypes) =>
    Number(parts.find((part) => part.type === type)?.value);
  return { year: value("year"), month: value("month"), day: value("day") };
}

function snapToExactMinute(date: Date): Date {
  // Snap prayer time cleanly to :00.000 seconds matching the displayed minute (nearest minute)
  const ms = date.getTime();
  return new Date(Math.floor((ms + 30_000) / 60_000) * 60_000);
}

export function getPrayerDay(date: Date, city: PrayerCity = DEFAULT_CITY): PrayerDay {
  const { year, month, day } = getCityDateParts(date, city.timeZone);
  const cacheKey = `${city.id}:${year}-${month}-${day}`;
  const cached = prayerDayCache.get(cacheKey);
  if (cached) return cached;

  const coordinates = new Coordinates(city.latitude, city.longitude);
  const parameters = getCalculationParameters(city.method);
  const calendarDate = new Date(Date.UTC(year, month - 1, day, 12));
  const times = new PrayerTimes(coordinates, calendarDate, parameters);
  const result: PrayerDay = {
    fajr: snapToExactMinute(times.fajr),
    sunrise: snapToExactMinute(times.sunrise),
    dhuhr: snapToExactMinute(times.dhuhr),
    asr: snapToExactMinute(times.asr),
    maghrib: snapToExactMinute(times.maghrib),
    isha: snapToExactMinute(times.isha),
  };

  if (prayerDayCache.size > 96) {
    prayerDayCache.clear();
  }
  prayerDayCache.set(cacheKey, result);
  return result;
}

export function getNextPrayer(
  date: Date,
  prayers: PrayerDay,
  city: PrayerCity = DEFAULT_CITY,
): { key: PrayerKey; time: Date } {
  const keys: PrayerKey[] = ["fajr", "dhuhr", "asr", "maghrib", "isha"];
  const upcoming = keys.find((key) => prayers[key].getTime() > date.getTime());
  if (upcoming) return { key: upcoming, time: prayers[upcoming] };
  const { year, month, day } = getCityDateParts(date, city.timeZone);
  const tomorrow = new Date(Date.UTC(year, month - 1, day + 1, 12));
  const nextDay = getPrayerDay(tomorrow, city);
  return { key: "fajr", time: nextDay.fajr };
}

export type CalendarDayCell = {
  date: Date;
  dayNumber: number;
  isFriday: boolean;
  isToday: boolean;
  hijriDay: string;
  hijriMonth: string;
  prayers: PrayerDay;
};

export function getMonthCalendarCells(
  year: number,
  monthIndex: number,
  city: PrayerCity,
  today: Date,
  isArabic: boolean,
): (CalendarDayCell | null)[] {
  const firstDay = new Date(year, monthIndex, 1, 12);
  const daysInMonth = new Date(year, monthIndex + 1, 0).getDate();
  // Week starts on Saturday (index 0) for Arabic Islamic calendar elegance
  const startOffset = (firstDay.getDay() + 1) % 7;
  const cells: (CalendarDayCell | null)[] = Array.from({ length: startOffset }, () => null);
  const todayParts = getCityDateParts(today, city.timeZone);
  const hijriFormatter = getCachedFormatter(
    isArabic ? "ar-SY-u-ca-islamic" : "en-US-u-ca-islamic",
    { day: "numeric", month: "short", timeZone: city.timeZone },
  );

  for (let day = 1; day <= daysInMonth; day += 1) {
    const date = new Date(year, monthIndex, day, 12);
    const hijriParts = hijriFormatter.formatToParts(date);
    const hijriDay = hijriParts.find((p) => p.type === "day")?.value ?? "";
    const hijriMonth = hijriParts.find((p) => p.type === "month")?.value ?? "";
    cells.push({
      date,
      dayNumber: day,
      isFriday: date.getDay() === 5,
      isToday:
        todayParts.year === year &&
        todayParts.month === monthIndex + 1 &&
        todayParts.day === day,
      hijriDay,
      hijriMonth,
      prayers: getPrayerDay(date, city),
    });
  }

  return cells;
}
