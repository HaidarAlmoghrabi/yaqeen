"use client";

import { memo, useEffect, useState } from "react";

type WeatherDay = {
  date: string;
  label: string;
  icon: string;
  condition: string;
  max: number;
  min: number;
};

type CachedWeather = {
  updatedAt: number;
  currentTemp: number | null;
  days: WeatherDay[];
};

function describeWmoCode(code: number, isArabic: boolean): { icon: string; condition: string } {
  if (code === 0) return { icon: "☀️", condition: isArabic ? "صافٍ ومشمس" : "Clear" };
  if (code === 1 || code === 2) return { icon: "⛅", condition: isArabic ? "غائم جزئياً" : "Partly cloudy" };
  if (code === 3) return { icon: "☁️", condition: isArabic ? "غائم" : "Cloudy" };
  if (code === 45 || code === 48) return { icon: "🌫️", condition: isArabic ? "ضباب" : "Fog" };
  if (code >= 51 && code <= 57) return { icon: "🌦️", condition: isArabic ? "رذاذ خفيف" : "Drizzle" };
  if ((code >= 61 && code <= 67) || (code >= 80 && code <= 82)) {
    return { icon: "🌧️", condition: isArabic ? "أمطار" : "Rain" };
  }
  if ((code >= 71 && code <= 77) || code === 85 || code === 86) {
    return { icon: "❄️", condition: isArabic ? "ثلوج" : "Snow" };
  }
  if (code >= 95) return { icon: "⛈️", condition: isArabic ? "عاصفة رعدية" : "Storm" };
  return { icon: "🌤️", condition: isArabic ? "معتدل" : "Fair" };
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
  cityName: string;
  lat: number;
  lon: number;
  isArabic: boolean;
}) {
  const [data, setData] = useState<CachedWeather | null>(null);

  useEffect(() => {
    const cacheKey = `yaqeen:weather:v1:${cityId}:${isArabic ? "ar" : "en"}`;
    let hasFreshCache = false;
    try {
      const raw = localStorage.getItem(cacheKey);
      if (raw) {
        const parsed = JSON.parse(raw) as CachedWeather;
        if (parsed && Array.isArray(parsed.days) && parsed.days.length === 3) {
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
              icon: desc.icon,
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
    <section className="weather-card" aria-label={isArabic ? "حالة الطقس لثلاثة أيام" : "3-day weather forecast"}>
      <div className="weather-card-head">
        <div>
          <strong>{isArabic ? "🌤️ حالة الطقس" : "🌤️ Weather"}</strong>
          <small>{cityName}</small>
        </div>
        {data.currentTemp !== null && (
          <span className="weather-now-pill" dir="ltr">
            {data.currentTemp}°C
          </span>
        )}
      </div>

      <div className="weather-days-grid">
        {data.days.map((day, idx) => (
          <div key={day.date} className={`weather-day-tile ${idx === 0 ? "is-today" : ""}`}>
            <span className="weather-day-label">{day.label}</span>
            <span className="weather-day-icon" aria-hidden="true">{day.icon}</span>
            <span className="weather-day-cond">{day.condition}</span>
            <div className="weather-day-temps" dir="ltr">
              <b>{day.max}°</b>
              <small>{day.min}°</small>
            </div>
          </div>
        ))}
      </div>
    </section>
  );
});
