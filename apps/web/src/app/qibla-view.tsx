"use client";

import { memo, useCallback, useEffect, useRef, useState } from "react";
import type { PrayerCity } from "./lib/prayer";
import { angleDifference, calculateDistanceToKaabaKm, calculateQiblaDirection } from "./lib/qibla";
import { CardRosetteOrnament } from "./prayer-art";

type Props = {
  city: PrayerCity;
  isArabic: boolean;
  onLocationResolved?: (coords: { latitude: number; longitude: number; label: string }) => void;
};

type DeviceOrientationWithWebkit = DeviceOrientationEvent & {
  webkitCompassHeading?: number;
  webkitCompassAccuracy?: number;
};

type DeviceOrientationEventCtor = typeof DeviceOrientationEvent & {
  requestPermission?: () => Promise<"granted" | "denied">;
};

/**
 * Standard W3C tilt-compensated compass heading (0..360 clockwise from North)
 * using Z-X'-Y'' Euler angles (alpha, beta, gamma) plus screen orientation angle.
 * - When phone is held flat (|beta| < 45°), uses the device's top edge (+Y).
 * - When phone is held upright (|beta| >= 45°), uses the back of the device (-Z)
 *   so atan2(0,0) never occurs on a flat table.
 */
export function computeTiltCompensatedHeading(alpha: number, beta: number, gamma: number): number {
  const rad = Math.PI / 180;
  const a = alpha * rad;
  const b = beta * rad;
  const g = gamma * rad;

  const cA = Math.cos(a);
  const sA = Math.sin(a);
  const cB = Math.cos(b);
  const sB = Math.sin(b);
  const cG = Math.cos(g);
  const sG = Math.sin(g);

  let east: number;
  let north: number;

  if (Math.abs(beta) < 45) {
    // Phone is flat or gently tilted: project device +Y (top edge) onto world East/North
    east = -sA * cB;
    north = cA * cB;
  } else {
    // Phone is upright: project device -Z (back camera) onto world East/North
    east = -cA * sG - sA * sB * cG;
    north = -sA * sG + cA * sB * cG;
  }

  let heading = Math.atan2(east, north) * (180 / Math.PI);
  if (heading < 0) heading += 360;

  const screenAngle =
    typeof window !== "undefined" && typeof window.screen?.orientation?.angle === "number"
      ? window.screen.orientation.angle
      : 0;

  return (heading + screenAngle + 360) % 360;
}

const COMPASS_TICKS = Array.from({ length: 72 }, (_, idx) => idx * 5);
const DEGREE_LABELS = [
  { deg: 0, text: "N", cardinal: true },
  { deg: 30, text: "30", cardinal: false },
  { deg: 60, text: "60", cardinal: false },
  { deg: 90, text: "E", cardinal: true },
  { deg: 120, text: "120", cardinal: false },
  { deg: 150, text: "150", cardinal: false },
  { deg: 180, text: "S", cardinal: true },
  { deg: 210, text: "210", cardinal: false },
  { deg: 240, text: "240", cardinal: false },
  { deg: 270, text: "W", cardinal: true },
  { deg: 300, text: "300", cardinal: false },
  { deg: 330, text: "330", cardinal: false },
];

const StaticCompassDialFace = memo(function StaticCompassDialFace() {
  return (
    <>
      <circle cx="160" cy="160" r="144" className="dial-outer-ring" />
      <circle cx="160" cy="160" r="126" className="dial-inner-ring" />
      {COMPASS_TICKS.map((deg) => {
        const major = deg % 30 === 0;
        const medium = deg % 15 === 0;
        const r1 = major ? 127 : medium ? 132 : 137;
        return (
          <line
            key={deg}
            x1="160"
            y1={160 - 143}
            x2="160"
            y2={160 - r1}
            transform={`rotate(${deg} 160 160)`}
            className={major ? "dial-tick major" : "dial-tick"}
          />
        );
      })}
      {DEGREE_LABELS.map((item) => (
        <text
          key={item.deg}
          x="160"
          y={item.cardinal ? "49" : "53"}
          textAnchor="middle"
          transform={`rotate(${item.deg} 160 160)`}
          className={item.cardinal ? "dial-cardinal" : "dial-degree"}
        >
          {item.text}
        </text>
      ))}
    </>
  );
});

export const QiblaView = memo(function QiblaView({ city, isArabic, onLocationResolved }: Props) {
  const [coords, setCoords] = useState<{ latitude: number; longitude: number }>({
    latitude: city.latitude,
    longitude: city.longitude,
  });
  const [locationLabel, setLocationLabel] = useState(
    isArabic ? `${city.nameAr}، ${city.countryAr}` : `${city.nameEn}, ${city.countryEn}`,
  );
  const [gpsActive, setGpsActive] = useState(false);
  const [locating, setLocating] = useState(false);
  const [locationError, setLocationError] = useState("");
  const [heading, setHeading] = useState<number | null>(null);
  const [sensorSource, setSensorSource] = useState<"none" | "absolute" | "relative">("none");
  const [compassNeedsPermission, setCompassNeedsPermission] = useState(false);

  const alignedRef = useRef(false);
  const hasAbsoluteRef = useRef(false);
  const hasNativeCompassRef = useRef(false);
  const smoothedHeadingRef = useRef<number | null>(null);
  const unwrappedRotationRef = useRef(0);
  const dialGroupRef = useRef<SVGGElement>(null);
  const rafIdRef = useRef<number | null>(null);
  const lastStateSyncMsRef = useRef(0);
  const orientationCleanupRef = useRef<(() => void) | null>(null);

  const qiblaAngle = calculateQiblaDirection(coords.latitude, coords.longitude);
  const distanceKm = calculateDistanceToKaabaKm(coords.latitude, coords.longitude);
  const diff = heading !== null ? Math.abs(angleDifference(qiblaAngle, heading)) : null;
  const isAligned = diff !== null && diff <= 6;

  useEffect(() => {
    if (!gpsActive) {
      setCoords({ latitude: city.latitude, longitude: city.longitude });
      setLocationLabel(isArabic ? `${city.nameAr}، ${city.countryAr}` : `${city.nameEn}, ${city.countryEn}`);
    }
  }, [city, gpsActive, isArabic]);

  useEffect(() => {
    if (isAligned && !alignedRef.current && typeof navigator !== "undefined" && "vibrate" in navigator) {
      navigator.vibrate(35);
    }
    alignedRef.current = isAligned;
  }, [isAligned]);

  const requestLocation = useCallback(() => {
    const applyCoords = (latitude: number, longitude: number) => {
      const label = isArabic
        ? `موقعك الحالي (${latitude.toFixed(3)}°، ${longitude.toFixed(3)}°)`
        : `Your GPS (${latitude.toFixed(3)}°, ${longitude.toFixed(3)}°)`;
      setCoords({ latitude, longitude });
      setLocationLabel(label);
      setGpsActive(true);
      setLocating(false);
      setLocationError("");
      onLocationResolved?.({ latitude, longitude, label });
    };

    const tryNativeFallback = () => {
      try {
        const raw = window.YaqeenNative?.getLastKnownLocationJson?.();
        if (raw) {
          const parsed = JSON.parse(raw) as { lat?: number; lon?: number };
          if (typeof parsed.lat === "number" && typeof parsed.lon === "number") {
            applyCoords(parsed.lat, parsed.lon);
            return true;
          }
        }
      } catch {}
      return false;
    };

    if (typeof navigator === "undefined" || !("geolocation" in navigator)) {
      if (!tryNativeFallback()) {
        setLocationError(
          isArabic
            ? "المتصفح لا يدعم تحديد الموقع؛ تم استخدام إحداثيات المدينة المختارة."
            : "Geolocation is unavailable; using selected city coordinates.",
        );
      }
      return;
    }

    setLocating(true);
    setLocationError("");

    const onFail = (error: GeolocationPositionError) => {
      if (tryNativeFallback()) return;
      setLocating(false);
      setLocationError(
        error.code === error.PERMISSION_DENIED
          ? isArabic
            ? "لم يتم منح إذن الموقع؛ يتم حساب القبلة حسب المدينة المختارة. امنح الإذن ثم اضغط «تحديث»."
            : "Location permission denied; using selected city coordinates."
          : isArabic
            ? "تعذر تحديد موقعك الآن؛ يتم الحساب حسب المدينة المختارة."
            : "Could not read GPS now; using selected city coordinates.",
      );
    };

    navigator.geolocation.getCurrentPosition(
      (position) => applyCoords(position.coords.latitude, position.coords.longitude),
      (error) => {
        if (error.code === error.PERMISSION_DENIED) {
          onFail(error);
          return;
        }
        // Fallback to network/approximate location indoors when high-accuracy GPS times out
        navigator.geolocation.getCurrentPosition(
          (position) => applyCoords(position.coords.latitude, position.coords.longitude),
          onFail,
          { enableHighAccuracy: false, timeout: 8_000, maximumAge: 120_000 },
        );
      },
      { enableHighAccuracy: true, timeout: 10_000, maximumAge: 30_000 },
    );
  }, [isArabic, onLocationResolved]);

  const applyNewRawHeading = useCallback((rawHeading: number, isAbsolute: boolean) => {
    const normalized = ((rawHeading % 360) + 360) % 360;
    const prev = smoothedHeadingRef.current;

    let smoothed: number;
    if (prev === null) {
      smoothed = normalized;
      unwrappedRotationRef.current = -normalized;
    } else {
      const shortestDelta = ((normalized - prev + 540) % 360) - 180;
      smoothed = ((prev + shortestDelta * 0.25) % 360 + 360) % 360;
      unwrappedRotationRef.current -= shortestDelta * 0.25;
    }

    smoothedHeadingRef.current = smoothed;
    if (rafIdRef.current === null) {
      rafIdRef.current = window.requestAnimationFrame(() => {
        rafIdRef.current = null;
        if (dialGroupRef.current) {
          dialGroupRef.current.style.transform = `rotate(${unwrappedRotationRef.current.toFixed(2)}deg)`;
        }
      });
    }

    const nowMs = performance.now();
    const rounded = Math.round(smoothed);
    if (nowMs - lastStateSyncMsRef.current >= 90) {
      lastStateSyncMsRef.current = nowMs;
      setHeading((prevH) => (prevH === rounded ? prevH : rounded));
      const nextSource = isAbsolute ? "absolute" : "relative";
      setSensorSource((prevS) => (prevS === nextSource ? prevS : nextSource));
    }
  }, []);

  const attachOrientationListeners = useCallback(() => {
    const onAbsoluteOrientation = (event: Event) => {
      if (hasNativeCompassRef.current) return;
      const e = event as DeviceOrientationWithWebkit;
      if (typeof e.alpha !== "number" || Number.isNaN(e.alpha)) return;
      hasAbsoluteRef.current = true;
      const raw =
        typeof e.beta === "number" && typeof e.gamma === "number" && !Number.isNaN(e.beta) && !Number.isNaN(e.gamma)
          ? computeTiltCompensatedHeading(e.alpha, e.beta, e.gamma)
          : (360 - e.alpha) % 360;
      applyNewRawHeading(raw, true);
    };

    const onStandardOrientation = (event: Event) => {
      if (hasNativeCompassRef.current) return;
      const e = event as DeviceOrientationWithWebkit;
      // iOS Safari provides accurate magnetic heading via webkitCompassHeading
      if (typeof e.webkitCompassHeading === "number" && !Number.isNaN(e.webkitCompassHeading)) {
        hasAbsoluteRef.current = true;
        applyNewRawHeading(e.webkitCompassHeading, true);
        return;
      }
      // Only trust deviceorientation when e.absolute === true (true North);
      // relative gyroscope events (e.absolute === false) use an arbitrary 0° and would point to a wrong Qibla!
      if (!e.absolute) {
        if (!hasAbsoluteRef.current) {
          setSensorSource((prev) => (prev === "none" ? "relative" : prev));
        }
        return;
      }
      if (typeof e.alpha !== "number" || Number.isNaN(e.alpha)) return;

      hasAbsoluteRef.current = true;
      const raw =
        typeof e.beta === "number" && typeof e.gamma === "number" && !Number.isNaN(e.beta) && !Number.isNaN(e.gamma)
          ? computeTiltCompensatedHeading(e.alpha, e.beta, e.gamma)
          : (360 - e.alpha) % 360;
      applyNewRawHeading(raw, true);
    };

    window.addEventListener("deviceorientationabsolute", onAbsoluteOrientation, true);
    window.addEventListener("deviceorientation", onStandardOrientation, true);
    return () => {
      window.removeEventListener("deviceorientationabsolute", onAbsoluteOrientation, true);
      window.removeEventListener("deviceorientation", onStandardOrientation, true);
    };
  }, [applyNewRawHeading]);

  useEffect(() => {
    window.__yaqeenNativeCompass = (headingDeg: number) => {
      if (!Number.isFinite(headingDeg)) return;
      hasNativeCompassRef.current = true;
      hasAbsoluteRef.current = true;
      applyNewRawHeading(headingDeg, true);
    };

    try {
      window.YaqeenNative?.startCompass?.(coords.latitude, coords.longitude);
    } catch {}

    return () => {
      delete window.__yaqeenNativeCompass;
      try {
        window.YaqeenNative?.stopCompass?.();
      } catch {}
    };
  }, [applyNewRawHeading, coords.latitude, coords.longitude]);

  useEffect(() => {
    requestLocation();
    if (typeof window === "undefined" || typeof DeviceOrientationEvent === "undefined") return;
    const ctor = DeviceOrientationEvent as DeviceOrientationEventCtor;
    if (typeof ctor.requestPermission === "function") {
      setCompassNeedsPermission(true);
      return () => {
        orientationCleanupRef.current?.();
        orientationCleanupRef.current = null;
      };
    }
    const cleanup = attachOrientationListeners();
    orientationCleanupRef.current = cleanup;
    return () => {
      if (rafIdRef.current !== null) {
        window.cancelAnimationFrame(rafIdRef.current);
        rafIdRef.current = null;
      }
      orientationCleanupRef.current?.();
      orientationCleanupRef.current = null;
    };
  }, [attachOrientationListeners, requestLocation]);

  async function enableIosCompass() {
    const ctor = DeviceOrientationEvent as DeviceOrientationEventCtor;
    if (typeof ctor.requestPermission !== "function") return;
    try {
      const result = await ctor.requestPermission();
      if (result === "granted") {
        setCompassNeedsPermission(false);
        orientationCleanupRef.current?.();
        orientationCleanupRef.current = attachOrientationListeners();
      }
    } catch {
      // Ignore rejection.
    }
  }

  const L = isArabic
    ? {
        title: "القبلة",
        subtitle: "اتجاه الكعبة المشرفة بدقة عبر موقعك وبوصلة الهاتف",
        qibla: "القبلة",
        aligned: "أنت باتجاه القبلة تماماً ✓",
        turnHint: "أدر هاتفك حتى تصبح الكعبة أسفل المؤشر الذهبي في الأعلى",
        calibrateHint: "حرّك هاتفك بشكل رقم 8 لمعايرة البوصلة بدقة أعلى",
        location: "الموقع",
        refresh: "تحديث الموقع",
        locating: "جارٍ التحديد…",
        compassHeading: "اتجاه البوصلة",
        distance: "المسافة إلى الكعبة",
        km: "كم",
        enableCompass: "تفعيل بوصلة الهاتف",
        staticCompass: "زاوية القبلة محسوبة بدقة من الشمال (افتح الصفحة من الهاتف لتدوير البوصلة تلقائياً)",
      }
    : {
        title: "Qibla",
        subtitle: "Exact Kaaba direction using GPS and live compass",
        qibla: "Qibla",
        aligned: "Aligned with Qibla ✓",
        turnHint: "Rotate your phone until the Kaaba aligns with the top golden marker",
        calibrateHint: "Move your phone in a figure-8 motion to calibrate the magnetic sensor",
        location: "Location",
        refresh: "Update GPS",
        locating: "Locating…",
        compassHeading: "Compass heading",
        distance: "Distance to Kaaba",
        km: "km",
        enableCompass: "Enable compass sensor",
        staticCompass: "Qibla angle from true North (open on mobile for live compass rotation)",
      };

  const statusText = isAligned
    ? L.aligned
    : sensorSource === "absolute"
      ? L.turnHint
      : sensorSource === "relative"
        ? L.calibrateHint
        : L.staticCompass;

  return (
    <section className="qibla-panel section-enter">
      <div className="qibla-head">
        <div>
          <h2>{L.title}</h2>
          <p className="muted">{L.subtitle}</p>
        </div>
        {compassNeedsPermission && (
          <button type="button" className="primary-button" onClick={() => void enableIosCompass()}>
            {L.enableCompass}
          </button>
        )}
      </div>

      <div className={`qibla-compass-stage ornament-surface ${isAligned ? "aligned" : ""}`}>
        <CardRosetteOrnament position="corner-start" size={150} />
        <CardRosetteOrnament position="corner-end" size={150} />
        <div className="qibla-top-pointer" aria-hidden="true">
          <svg viewBox="0 0 28 24" width="26" height="22">
            <path d="M14 2L25 22L14 17.5L3 22Z" fill="var(--gold)" stroke="var(--surface)" strokeWidth="1.4" />
          </svg>
        </div>

        <svg
          viewBox="0 0 320 320"
          className="qibla-dial-svg"
          role="img"
          aria-label={`${L.qibla} ${Math.round(qiblaAngle)}°`}
        >
          <g
            ref={dialGroupRef}
            style={{
              transform: "rotate(0deg)",
              transformOrigin: "160px 160px",
            }}
          >
            <StaticCompassDialFace />

            {/* Qibla Bearing Needle & Kaaba Icon */}
            <g transform={`rotate(${qiblaAngle} 160 160)`}>
              <line x1="160" y1="104" x2="160" y2="38" className="qibla-needle" />
              <g transform="translate(146, 12)">
                <rect x="2" y="4" width="24" height="22" rx="3" fill="#181611" stroke="#E4C05A" strokeWidth="1.8" />
                <rect x="2" y="9" width="24" height="4" fill="#E4C05A" />
                <rect x="11" y="16" width="6" height="10" rx="1" fill="#C4961E" />
              </g>
            </g>
          </g>

          {/* Center Readout Circle */}
          <circle cx="160" cy="160" r="56" className={`dial-center ${isAligned ? "aligned" : ""}`} />
          <text x="160" y="148" textAnchor="middle" className="dial-center-label">{L.qibla}</text>
          <text x="160" y="179" textAnchor="middle" className="dial-center-value">{Math.round(qiblaAngle)}°</text>
        </svg>

        <p className={`qibla-status-pill ${isAligned ? "aligned" : ""}`}>{statusText}</p>
      </div>

      {locationError && <p className="qibla-warning">{locationError}</p>}

      <div className="qibla-info-card">
        <div className="qibla-info-row">
          <div className="qibla-info-main">
            <span className="qibla-info-icon" aria-hidden="true">
              <svg viewBox="0 0 24 24" width="20" height="20" fill="none" stroke="currentColor" strokeWidth="1.9">
                <path d="M12 21s-6-5.3-6-10a6 6 0 1 1 12 0c0 4.7-6 10-6 10Z" />
                <circle cx="12" cy="11" r="2.2" />
              </svg>
            </span>
            <div>
              <strong>{L.location}</strong>
              <small>{locationLabel}</small>
            </div>
          </div>
          <button type="button" className="secondary-button qibla-refresh-btn" onClick={requestLocation} disabled={locating}>
            {locating ? L.locating : L.refresh}
          </button>
        </div>

        <div className="qibla-info-row">
          <div className="qibla-info-main">
            <span className="qibla-info-icon" aria-hidden="true">
              <svg viewBox="0 0 24 24" width="20" height="20" fill="none" stroke="currentColor" strokeWidth="1.9">
                <circle cx="12" cy="12" r="9" />
                <polygon points="15.5 8.5 13.5 13.5 8.5 15.5 10.5 10.5" fill="currentColor" />
              </svg>
            </span>
            <div>
              <strong>{L.compassHeading}</strong>
              <small>{heading !== null ? `${heading}°` : `${Math.round(qiblaAngle)}° (${L.qibla})`}</small>
            </div>
          </div>
          <span className="qibla-distance-badge">
            {L.distance}: <b>{distanceKm.toLocaleString()} {L.km}</b>
          </span>
        </div>
      </div>
    </section>
  );
});
