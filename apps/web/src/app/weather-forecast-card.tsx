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
  currentKind: WeatherKind;
  currentCondition: string;
  days: WeatherDay[];
};

function describeWmoCode(code: number, isArabic: boolean): { kind: WeatherKind; condition: string } {
  if (code === 0) return { kind: "clear", condition: isArabic ? "صافٍ ومشمس" : "Clear" };
  if (code === 1 || code === 2) return { kind: "partly", condition: isArabic ? "غائم جزئياً" : "Partly cloudy" };
  if (code === 3) return { kind: "cloudy", condition: isArabic ? "غائم" : "Cloudy" };
  if (code === 45 || code === 48) return { kind: "fog", condition: isArabic ? "ضباب خفيف" : "Fog" };
  if ((code >= 51 && code <= 67) || (code >= 80 && code <= 82)) {
    return { kind: "rain", condition: isArabic ? "ممطر" : "Rain" };
  }
  if ((code >= 71 && code <= 77) || code === 85 || code === 86) {
    return { kind: "snow", condition: isArabic ? "ثلوج" : "Snow" };
  }
  if (code >= 95) return { kind: "storm", condition: isArabic ? "عاصفة رعدية" : "Storm" };
  return { kind: "partly", condition: isArabic ? "معتدل" : "Fair" };
}

function WeatherVectorIcon({ kind, size = 24 }: { kind: WeatherKind; size?: number }) {
  switch (kind) {
    case "clear":
      return (
        <svg viewBox="0 0 24 24" width={size} height={size} fill="none" aria-hidden="true">
          <circle cx="12" cy="12" r="4.8" fill="#F0C869" stroke="#D9A73E" strokeWidth="1.2" />
          <path
            d="M12 2.2v2.4M12 19.4v2.4M2.2 12h2.4M19.4 12h2.4M5.1 5.1l1.7 1.7M17.2 17.2l1.7 1.7M18.9 5.1l-1.7 1.7M6.8 17.2l-1.7 1.7"
            stroke="#E8BE5A"
            strokeWidth="1.75"
            strokeLinecap="round"
          />
        </svg>
      );
    case "partly":
      return (
        <svg viewBox="0 0 24 24" width={size} height={size} fill="none" aria-hidden="true">
          <circle cx="9.2" cy="9.2" r="3.6" fill="#F0C869" stroke="#D9A73E" strokeWidth="1.1" />
          <path d="M9.2 3v1.5M3 9.2h1.5M4.9 4.9l1.1 1.1" stroke="#E8BE5A" strokeWidth="1.5" strokeLinecap="round" />
          <path
            d="M8.5 18.6h8.2a3.3 3.3 0 0 0 .4-6.58A4.6 4.6 0 0 0 8.2 13.1a2.9 2.9 0 0 0 .3 5.5Z"
            fill="currentColor"
            fillOpacity="0.18"
            stroke="currentColor"
            strokeWidth="1.5"
            strokeLinejoin="round"
          />
        </svg>
      );
    case "cloudy":
      return (
        <svg viewBox="0 0 24 24" width={size} height={size} fill="none" aria-hidden="true">
          <path
            d="M6.8 18h10.5a3.7 3.7 0 0 0 .5-7.36A5.2 5.2 0 0 0 7.7 11.4 3.4 3.4 0 0 0 6.8 18Z"
            fill="currentColor"
            fillOpacity="0.18"
            stroke="currentColor"
            strokeWidth="1.55"
            strokeLinejoin="round"
          />
        </svg>
      );
    case "fog":
      return (
        <svg viewBox="0 0 24 24" width={size} height={size} fill="none" aria-hidden="true">
          <path d="M4.5 9h15M3.2 12.8h17.6M6 16.6h12" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeOpacity="0.85" />
        </svg>
      );
    case "rain":
      return (
        <svg viewBox="0 0 24 24" width={size} height={size} fill="none" aria-hidden="true">
          <path
            d="M6.8 14.5h10.5a3.4 3.4 0 0 0 .4-6.77A4.9 4.9 0 0 0 8 8.3a3.2 3.2 0 0 0-1.2 6.2Z"
            fill="currentColor"
            fillOpacity="0.18"
            stroke="currentColor"
            strokeWidth="1.5"
            strokeLinejoin="round"
          />
          <path d="M9 17.2l-1 2.7M13 17.2l-1 2.7M17 17.2l-1 2.7" stroke="#60C3F5" strokeWidth="1.7" strokeLinecap="round" />
        </svg>
      );
    case "snow":
      return (
        <svg viewBox="0 0 24 24" width={size} height={size} fill="none" aria-hidden="true">
          <path
            d="M6.8 14.5h10.5a3.4 3.4 0 0 0 .4-6.77A4.9 4.9 0 0 0 8 8.3a3.2 3.2 0 0 0-1.2 6.2Z"
            fill="currentColor"
            fillOpacity="0.18"
            stroke="currentColor"
            strokeWidth="1.5"
            strokeLinejoin="round"
          />
          <circle cx="9" cy="18.2" r="1.25" fill="#DCEEFF" />
          <circle cx="12.5" cy="19.8" r="1.25" fill="#DCEEFF" />
          <circle cx="16" cy="18.2" r="1.25" fill="#DCEEFF" />
        </svg>
      );
    case "storm":
      return (
        <svg viewBox="0 0 24 24" width={size} height={size} fill="none" aria-hidden="true">
          <path
            d="M6.8 14h10.5a3.3 3.3 0 0 0 .4-6.57A4.8 4.8 0 0 0 8 8a3.1 3.1 0 0 0-1.2 6Z"
            fill="currentColor"
            fillOpacity="0.18"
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
    return new Intl.DateTimeFormat(isArabic ? "ar-SY" : "en-US", { weekday: "long" }).format(d);
  } catch {
    return isArabic ? "بعد غد" : "Day 3";
  }
}

export const WeatherForecastCard = memo(function WeatherForecastCard({
  cityId,
  cityName,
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
    const cacheKey = `yaqeen:weather:v3:${cityId}:${isArabic ? "ar" : "en"}`;
    let hasFreshCache = false;
    try {
      const raw = localStorage.getItem(cacheKey);
      if (raw) {
        const parsed = JSON.parse(raw) as CachedWeather;
        if (parsed && Array.isArray(parsed.days) && parsed.days.length === 3 && parsed.currentKind) {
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
            current_weather?: { temperature?: number; weathercode?: number };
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
          const curDesc = describeWmoCode(
            payload.current_weather?.weathercode ?? payload.daily?.weathercode?.[0] ?? 0,
            isArabic,
          );
          const next: CachedWeather = {
            updatedAt: Date.now(),
            currentTemp:
              typeof payload.current_weather?.temperature === "number"
                ? Math.round(payload.current_weather.temperature)
                : days[0]?.max ?? null,
            currentKind: curDesc.kind,
            currentCondition: curDesc.condition,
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
    <section className="weather-pro-card" aria-label={isArabic ? "حالة الطقس لثلاثة أيام" : "3-day weather forecast"}>
      <div className="weather-pro-hero">
        <div className="weather-pro-title">
          <span className="weather-pro-orb">
            <WeatherVectorIcon kind={data.currentKind} size={28} />
          </span>
          <div>
            <strong>{cityName ? (isArabic ? `طقس ${cityName}` : `${cityName} Weather`) : (isArabic ? "حالة الطقس" : "Weather")}</strong>
            <small>{data.currentCondition}</small>
          </div>
        </div>
        {data.currentTemp !== null && (
          <div className="weather-pro-temp" dir="ltr">
            <b>{data.currentTemp}</b>
            <span>°C</span>
          </div>
        )}
      </div>

      <div className="weather-pro-days">
        {data.days.map((day, idx) => (
          <div key={day.date} className={`weather-pro-tile ${idx === 0 ? "is-today" : ""}`}>
            <span className="wp-day">{day.label}</span>
            <span className="wp-icon">
              <WeatherVectorIcon kind={day.kind} size={22} />
            </span>
            <span className="wp-cond">{day.condition}</span>
            <div className="wp-temps" dir="ltr">
              <b>{day.max}°</b>
              <small>{day.min}°</small>
            </div>
          </div>
        ))}
      </div>
    </section>
  );
});
