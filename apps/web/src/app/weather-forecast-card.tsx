"use client";

import { memo, useEffect, useState } from "react";

type WeatherKind = "clear" | "partly" | "cloudy" | "fog" | "rain" | "snow" | "storm";

type WeatherDay = {
  date: string;
  label: string;
  kind: WeatherKind;
  condition: string;
  max: number;
  min: number;
};

type CachedWeather = {
  updatedAt: number;
  currentTemp: number | null;
  days: WeatherDay[];
};

function describeWmoCode(code: number, isArabic: boolean): { kind: WeatherKind; condition: string } {
  if (code === 0) return { kind: "clear", condition: isArabic ? "صافٍ" : "Clear" };
  if (code === 1 || code === 2) return { kind: "partly", condition: isArabic ? "غائم جزئياً" : "Partly" };
  if (code === 3) return { kind: "cloudy", condition: isArabic ? "غائم" : "Cloudy" };
  if (code === 45 || code === 48) return { kind: "fog", condition: isArabic ? "ضباب" : "Fog" };
  if ((code >= 51 && code <= 67) || (code >= 80 && code <= 82)) {
    return { kind: "rain", condition: isArabic ? "ممطر" : "Rain" };
  }
  if ((code >= 71 && code <= 77) || code === 85 || code === 86) {
    return { kind: "snow", condition: isArabic ? "ثلوج" : "Snow" };
  }
  if (code >= 95) return { kind: "storm", condition: isArabic ? "عاصفة" : "Storm" };
  return { kind: "partly", condition: isArabic ? "معتدل" : "Fair" };
}

function WeatherVectorIcon({ kind }: { kind: WeatherKind }) {
  switch (kind) {
    case "clear":
      return (
        <svg viewBox="0 0 24 24" width="18" height="18" fill="none" aria-hidden="true">
          <circle cx="12" cy="12" r="4.5" fill="#F0C869" stroke="#D9A73E" strokeWidth="1.2" />
          <path
            d="M12 2.5v2.2M12 19.3v2.2M2.5 12h2.2M19.3 12h2.2M5.3 5.3l1.6 1.6M17.1 17.1l1.6 1.6M18.7 5.3l-1.6 1.6M6.9 17.1l-1.6 1.6"
            stroke="#E8BE5A"
            strokeWidth="1.7"
            strokeLinecap="round"
          />
        </svg>
      );
    case "partly":
      return (
        <svg viewBox="0 0 24 24" width="18" height="18" fill="none" aria-hidden="true">
          <circle cx="9.2" cy="9.2" r="3.4" fill="#F0C869" stroke="#D9A73E" strokeWidth="1.1" />
          <path d="M9.2 3.2v1.4M3.2 9.2h1.4M5 5l1 1" stroke="#E8BE5A" strokeWidth="1.4" strokeLinecap="round" />
          <path
            d="M8.5 18.5h8.2a3.3 3.3 0 0 0 .4-6.58A4.6 4.6 0 0 0 8.2 13a2.9 2.9 0 0 0 .3 5.5Z"
            fill="currentColor"
            fillOpacity="0.16"
            stroke="currentColor"
            strokeWidth="1.5"
            strokeLinejoin="round"
          />
        </svg>
      );
    case "cloudy":
      return (
        <svg viewBox="0 0 24 24" width="18" height="18" fill="none" aria-hidden="true">
          <path
            d="M6.8 18h10.5a3.7 3.7 0 0 0 .5-7.36A5.2 5.2 0 0 0 7.7 11.4 3.4 3.4 0 0 0 6.8 18Z"
            fill="currentColor"
            fillOpacity="0.16"
            stroke="currentColor"
            strokeWidth="1.55"
            strokeLinejoin="round"
          />
        </svg>
      );
    case "fog":
      return (
        <svg viewBox="0 0 24 24" width="18" height="18" fill="none" aria-hidden="true">
          <path d="M4.5 9.5h15M3.5 13h17M6 16.5h12" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" strokeOpacity="0.82" />
        </svg>
      );
    case "rain":
      return (
        <svg viewBox="0 0 24 24" width="18" height="18" fill="none" aria-hidden="true">
          <path
            d="M6.8 14.5h10.5a3.4 3.4 0 0 0 .4-6.77A4.9 4.9 0 0 0 8 8.3a3.2 3.2 0 0 0-1.2 6.2Z"
            fill="currentColor"
            fillOpacity="0.16"
            stroke="currentColor"
            strokeWidth="1.5"
            strokeLinejoin="round"
          />
          <path d="M9 17.2l-1 2.6M13 17.2l-1 2.6M17 17.2l-1 2.6" stroke="#60C3F5" strokeWidth="1.65" strokeLinecap="round" />
        </svg>
      );
    case "snow":
      return (
        <svg viewBox="0 0 24 24" width="18" height="18" fill="none" aria-hidden="true">
          <path
            d="M6.8 14.5h10.5a3.4 3.4 0 0 0 .4-6.77A4.9 4.9 0 0 0 8 8.3a3.2 3.2 0 0 0-1.2 6.2Z"
            fill="currentColor"
            fillOpacity="0.16"
            stroke="currentColor"
            strokeWidth="1.5"
            strokeLinejoin="round"
          />
          <circle cx="9" cy="18.2" r="1.2" fill="#DCEEFF" />
          <circle cx="12.5" cy="19.6" r="1.2" fill="#DCEEFF" />
          <circle cx="16" cy="18.2" r="1.2" fill="#DCEEFF" />
        </svg>
      );
    case "storm":
      return (
        <svg viewBox="0 0 24 24" width="18" height="18" fill="none" aria-hidden="true">
          <path
            d="M6.8 14h10.5a3.3 3.3 0 0 0 .4-6.57A4.8 4.8 0 0 0 8 8a3.1 3.1 0 0 0-1.2 6Z"
            fill="currentColor"
            fillOpacity="0.16"
            stroke="currentColor"
            strokeWidth="1.5"
            strokeLinejoin="round"
          />
          <path d="M12.6 13.8l-2.1 4h2.2l-1.1 3.4 3.5-4.8h-2.3l1.1-2.6h-1.3Z" fill="#F0C869" />
        </svg>
      );
  }
}

function formatDayLabel(dateStr: string, index: number, isArabic: boolean): string {
  if (index === 0) return isArabic ? "اليوم" : "Today";
  if (index === 1) return isArabic ? "غداً" : "Tomorrow";
  try {
    const d = new Date(`${dateStr}T12:00:00`);
    return new Intl.DateTimeFormat(isArabic ? "ar-SY" : "en-US", { weekday: "short" }).format(d);
  } catch {
    return isArabic ? "بعد غد" : "Day 3";
  }
}

export const WeatherForecastCard = memo(function WeatherForecastCard({
  cityId,
  lat,
  lon,
  isArabic,
}: {
  cityId: string;
  cityName?: string;
  lat: number;
  lon: number;
  isArabic: boolean;
}) {
  const [data, setData] = useState<CachedWeather | null>(null);

  useEffect(() => {
    const cacheKey = `yaqeen:weather:v2:${cityId}:${isArabic ? "ar" : "en"}`;
    let hasFreshCache = false;
    try {
      const raw = localStorage.getItem(cacheKey);
      if (raw) {
        const parsed = JSON.parse(raw) as CachedWeather;
        if (parsed && Array.isArray(parsed.days) && parsed.days.length === 3 && parsed.days[0]?.kind) {
          setData(parsed);
          if (Date.now() - parsed.updatedAt < 30 * 60 * 1000) {
            hasFreshCache = true;
          }
        }
      }
    } catch {}

    if (hasFreshCache || !navigator.onLine) return;

    let cancelled = false;
    const url = `https://api.open-meteo.com/v1/forecast?latitude=${lat.toFixed(4)}&longitude=${lon.toFixed(4)}&daily=weathercode,temperature_2m_max,temperature_2m_min&current_weather=true&timezone=auto&forecast_days=3`;

    void fetch(url)
      .then((res) => (res.ok ? res.json() : null))
      .then(
        (
          payload: {
            current_weather?: { temperature?: number };
            daily?: {
              time?: string[];
              weathercode?: number[];
              temperature_2m_max?: number[];
              temperature_2m_min?: number[];
            };
          } | null,
        ) => {
          if (cancelled || !payload?.daily?.time || payload.daily.time.length < 3) return;
          const days: WeatherDay[] = payload.daily.time.slice(0, 3).map((date, idx) => {
            const code = payload.daily?.weathercode?.[idx] ?? 0;
            const desc = describeWmoCode(code, isArabic);
            return {
              date,
              label: formatDayLabel(date, idx, isArabic),
              kind: desc.kind,
              condition: desc.condition,
              max: Math.round(payload.daily?.temperature_2m_max?.[idx] ?? 0),
              min: Math.round(payload.daily?.temperature_2m_min?.[idx] ?? 0),
            };
          });
          const next: CachedWeather = {
            updatedAt: Date.now(),
            currentTemp:
              typeof payload.current_weather?.temperature === "number"
                ? Math.round(payload.current_weather.temperature)
                : days[0]?.max ?? null,
            days,
          };
          setData(next);
          try {
            localStorage.setItem(cacheKey, JSON.stringify(next));
          } catch {}
        },
      )
      .catch(() => {});

    return () => {
      cancelled = true;
    };
  }, [cityId, lat, lon, isArabic]);

  if (!data) return null;

  return (
    <div className="roznama-weather-strip" aria-label={isArabic ? "حالة الطقس لثلاثة أيام" : "3-day weather forecast"}>
      {data.days.map((day, idx) => (
        <div key={day.date} className={`roznama-weather-item ${idx === 0 ? "is-today" : ""}`} title={day.condition}>
          <span className="rw-label">{day.label}</span>
          <span className="rw-icon">
            <WeatherVectorIcon kind={day.kind} />
          </span>
          <span className="rw-temps" dir="ltr">
            <b>{day.max}°</b>
            <small>/{day.min}°</small>
          </span>
        </div>
      ))}
    </div>
  );
});
