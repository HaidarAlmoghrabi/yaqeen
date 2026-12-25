"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import type * as LeafletTypes from "leaflet";
import "leaflet/dist/leaflet.css";
import type { LocationHistoryPoint, MapUserItem } from "./syria-map";

type BgTrackingConfig = {
  globalVisible: boolean;
  visibleUserIds: string[];
  hiddenUserIds: string[];
  enabledUserIds: string[];
};

type Props = {
  password: string;
  users: MapUserItem[];
  onRefreshUsers: () => void;
};

const SPEED_OPTIONS = [
  { value: 0.5, label: "0.5x" },
  { value: 1, label: "1x" },
  { value: 2, label: "2x" },
  { value: 5, label: "5x" },
  { value: 10, label: "10x" },
];

function toDatetimeLocalValue(ms: number): string {
  const d = new Date(ms);
  const pad = (n: number) => String(n).padStart(2, "0");
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}T${pad(d.getHours())}:${pad(d.getMinutes())}`;
}

function haversineKm(aLat: number, aLon: number, bLat: number, bLon: number): number {
  const toRad = (deg: number) => (deg * Math.PI) / 180;
  const dLat = toRad(bLat - aLat);
  const dLon = toRad(bLon - aLon);
  const a =
    Math.sin(dLat / 2) ** 2 +
    Math.cos(toRad(aLat)) * Math.cos(toRad(bLat)) * Math.sin(dLon / 2) ** 2;
  return 6371 * 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
}

function formatArabicDateTime(ms: number): string {
  try {
    return new Intl.DateTimeFormat("ar-SY", {
      year: "numeric",
      month: "2-digit",
      day: "2-digit",
      hour: "2-digit",
      minute: "2-digit",
      second: "2-digit",
    }).format(new Date(ms));
  } catch {
    return new Date(ms).toLocaleString();
  }
}

export function HistoricalTrackingPanel({ password, users, onRefreshUsers }: Props) {
  const [bgConfig, setBgConfig] = useState<BgTrackingConfig>({
    globalVisible: false,
    visibleUserIds: [],
    hiddenUserIds: [],
    enabledUserIds: [],
  });
  const [configBusy, setConfigBusy] = useState(false);

  const [userSearch, setUserSearch] = useState("");
  const [selectedUserId, setSelectedUserId] = useState("");

  const [fromLocal, setFromLocal] = useState(() =>
    toDatetimeLocalValue(Date.now() - 24 * 60 * 60_000),
  );
  const [toLocal, setToLocal] = useState(() => toDatetimeLocalValue(Date.now()));
  const [useAllRange, setUseAllRange] = useState(false);

  const [points, setPoints] = useState<LocationHistoryPoint[]>([]);
  const [loadingHistory, setLoadingHistory] = useState(false);
  const [historyError, setHistoryError] = useState("");

  const [playing, setPlaying] = useState(false);
  const [speed, setSpeed] = useState<number>(1);
  const [currentIdx, setCurrentIdx] = useState(0);

  const mapContainerRef = useRef<HTMLDivElement | null>(null);
  const leafletMapRef = useRef<LeafletTypes.Map | null>(null);
  const leafletLibRef = useRef<typeof LeafletTypes | null>(null);
  const routeLayerRef = useRef<LeafletTypes.LayerGroup | null>(null);
  const activeMarkerRef = useRef<LeafletTypes.CircleMarker | null>(null);

  const loadBgConfig = useCallback(async () => {
    if (!password.trim()) return;
    try {
      const res = await fetch("/api/presence", {
        method: "POST",
        cache: "no-store",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ action: "bg_config_admin_get", password: password.trim() }),
      });
      if (!res.ok) return;
      const data = (await res.json()) as { ok?: boolean; config?: BgTrackingConfig };
      if (data.ok && data.config) {
        setBgConfig(data.config);
      }
    } catch {}
  }, [password]);

  useEffect(() => {
    void loadBgConfig();
  }, [loadBgConfig]);

  useEffect(() => {
    if (!selectedUserId && users.length > 0) {
      setSelectedUserId(users[0].id);
    }
  }, [users, selectedUserId]);

  const filteredUsers = useMemo(() => {
    const q = userSearch.trim().toLowerCase();
    if (!q) return users;
    return users.filter((u) => {
      const full = `${u.firstName} ${u.lastName} ${u.zoneNameAr} ${u.phone ?? ""}`.toLowerCase();
      return full.includes(q);
    });
  }, [users, userSearch]);

  const selectedUser = useMemo(
    () => users.find((u) => u.id === selectedUserId) ?? null,
    [users, selectedUserId],
  );

  const isUserVisible = (userId: string) => {
    if (!userId) return bgConfig.globalVisible;
    return bgConfig.globalVisible
      ? !bgConfig.hiddenUserIds.includes(userId)
      : bgConfig.visibleUserIds.includes(userId);
  };

  const toggleGlobalVisibility = async () => {
    if (configBusy) return;
    setConfigBusy(true);
    try {
      const res = await fetch("/api/presence", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          action: "bg_config_admin",
          password: password.trim(),
          mode: "global",
          visible: !bgConfig.globalVisible,
        }),
      });
      const data = (await res.json()) as { ok?: boolean; config?: BgTrackingConfig };
      if (res.ok && data.config) setBgConfig(data.config);
    } finally {
      setConfigBusy(false);
    }
  };

  const toggleUserVisibility = async (userId: string) => {
    if (configBusy || !userId) return;
    setConfigBusy(true);
    try {
      const nextVisible = !isUserVisible(userId);
      const res = await fetch("/api/presence", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          action: "bg_config_admin",
          password: password.trim(),
          mode: "user",
          userId,
          visible: nextVisible,
        }),
      });
      const data = (await res.json()) as { ok?: boolean; config?: BgTrackingConfig };
      if (res.ok && data.config) setBgConfig(data.config);
    } finally {
      setConfigBusy(false);
    }
  };

  const applyPreset = (hoursBack: number | "all") => {
    const end = Date.now();
    if (hoursBack === "all") {
      setUseAllRange(true);
      setToLocal(toDatetimeLocalValue(end));
      return;
    }
    setUseAllRange(false);
    setFromLocal(toDatetimeLocalValue(end - hoursBack * 60 * 60_000));
    setToLocal(toDatetimeLocalValue(end));
  };

  const fetchHistory = useCallback(async () => {
    if (!selectedUserId || !password.trim()) return;
    setLoadingHistory(true);
    setHistoryError("");
    setPlaying(false);
    setCurrentIdx(0);
    try {
      const fromMs = useAllRange ? undefined : new Date(fromLocal).getTime();
      const toMs = useAllRange ? undefined : new Date(toLocal).getTime();
      const res = await fetch("/api/presence", {
        method: "POST",
        cache: "no-store",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          action: "history",
          password: password.trim(),
          id: selectedUserId,
          limit: 1000,
          order: "asc",
          ...(fromMs && Number.isFinite(fromMs) ? { fromMs } : {}),
          ...(toMs && Number.isFinite(toMs) ? { toMs } : {}),
        }),
      });
      const data = (await res.json()) as { items?: LocationHistoryPoint[]; error?: string };
      if (!res.ok) {
        setHistoryError(data.error ?? "تعذر جلب سجل التحركات");
        setPoints([]);
        return;
      }
      const list = (data.items ?? []).filter(
        (p) => Number.isFinite(p.lat) && Number.isFinite(p.lon),
      );
      setPoints(list);
      setCurrentIdx(0);
    } catch {
      setHistoryError("تعذر الاتصال بالخادم");
      setPoints([]);
    } finally {
      setLoadingHistory(false);
    }
  }, [selectedUserId, password, useAllRange, fromLocal, toLocal]);

  // Initialize Leaflet map once
  useEffect(() => {
    let cancelled = false;
    const initMap = async () => {
      if (!mapContainerRef.current || leafletMapRef.current) return;
      const L = await import("leaflet");
      if (cancelled || !mapContainerRef.current) return;
      leafletLibRef.current = L;
      const map = L.map(mapContainerRef.current, {
        center: [33.5138, 36.2765],
        zoom: 12,
        zoomControl: true,
      });
      L.tileLayer("https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png", {
        attribution: "© OpenStreetMap",
        maxZoom: 19,
      }).addTo(map);
      const routeLayer = L.layerGroup().addTo(map);
      leafletMapRef.current = map;
      routeLayerRef.current = routeLayer;
    };
    void initMap();
    return () => {
      cancelled = true;
      if (leafletMapRef.current) {
        leafletMapRef.current.remove();
        leafletMapRef.current = null;
      }
      routeLayerRef.current = null;
      activeMarkerRef.current = null;
    };
  }, []);

  // Draw route polyline & markers whenever points change
  useEffect(() => {
    const map = leafletMapRef.current;
    const L = leafletLibRef.current;
    const layer = routeLayerRef.current;
    if (!map || !L || !layer) return;

    layer.clearLayers();
    activeMarkerRef.current = null;

    if (points.length === 0) return;

    const latLngs: [number, number][] = points.map((p) => [p.lat, p.lon]);

    if (latLngs.length > 1) {
      L.polyline(latLngs, {
        color: "#0ea5e9",
        weight: 4,
        opacity: 0.85,
      }).addTo(layer);
    }

    // Waypoint dots
    points.forEach((p, idx) => {
      const isStart = idx === 0;
      const isEnd = idx === points.length - 1;
      const marker = L.circleMarker([p.lat, p.lon], {
        radius: isStart || isEnd ? 8 : 4,
        color: isStart ? "#16a34a" : isEnd ? "#dc2626" : "#0f766e",
        fillColor: isStart ? "#22c55e" : isEnd ? "#ef4444" : "#14b8a6",
        fillOpacity: isStart || isEnd ? 0.95 : 0.75,
        weight: 2,
      });
      marker.bindPopup(
        `<div dir="rtl" style="font-family:sans-serif;font-size:12px;">
          <strong>${isStart ? "🟢 البداية" : isEnd ? "🔴 النهاية" : `نقطة #${idx + 1}`}</strong><br/>
          ${formatArabicDateTime(p.recordedAt)}<br/>
          ${p.address ? `${p.address}<br/>` : `${p.zoneNameAr}<br/>`}
          <span style="opacity:0.75">${p.lat.toFixed(5)}, ${p.lon.toFixed(5)}</span>
        </div>`,
      );
      marker.addTo(layer);
    });

    // Animated moving marker
    const first = points[0];
    const active = L.circleMarker([first.lat, first.lon], {
      radius: 10,
      color: "#f59e0b",
      fillColor: "#fbbf24",
      fillOpacity: 1,
      weight: 3,
    }).addTo(layer);
    activeMarkerRef.current = active;

    if (latLngs.length === 1) {
      map.setView(latLngs[0], 15);
    } else {
      map.fitBounds(L.latLngBounds(latLngs), { padding: [36, 36], maxZoom: 16 });
    }
  }, [points]);

  // Update active marker position when currentIdx changes
  useEffect(() => {
    const marker = activeMarkerRef.current;
    const map = leafletMapRef.current;
    const pt = points[currentIdx];
    if (!marker || !pt) return;
    marker.setLatLng([pt.lat, pt.lon]);
    if (playing && map) {
      map.panTo([pt.lat, pt.lon], { animate: true, duration: 0.35 });
    }
  }, [currentIdx, points, playing]);

  // Playback timer
  useEffect(() => {
    if (!playing || points.length <= 1) return;
    const intervalMs = Math.max(120, Math.round(900 / speed));
    const timer = window.setInterval(() => {
      setCurrentIdx((prev) => {
        if (prev + 1 >= points.length) {
          setPlaying(false);
          return prev;
        }
        return prev + 1;
      });
    }, intervalMs);
    return () => window.clearInterval(timer);
  }, [playing, speed, points.length]);

  const totalDistanceKm = useMemo(() => {
    let sum = 0;
    for (let i = 1; i < points.length; i++) {
      sum += haversineKm(points[i - 1].lat, points[i - 1].lon, points[i].lat, points[i].lon);
    }
    return sum;
  }, [points]);

  const currentPoint = points[currentIdx] ?? null;

  return (
    <div className="history-tracking-panel">
      {/* 1. Background Tracking Visibility Controls */}
      <div className="admin-ads-card history-control-card">
        <div className="history-card-head">
          <div>
            <h2>🛰️ التحكم بزر «العمل في الخلفية» للمستخدمين</h2>
            <p className="muted">
              أظهر أو أخفِ زر العمل في الخلفية داخل إعدادات المستخدمين. عند التفعيل، يستمر التطبيق
              بتسجيل تحركاتهم على الخريطة حتى عند إغلاقه.
            </p>
          </div>
          <div className="history-head-actions">
            <button
              type="button"
              className={bgConfig.globalVisible ? "primary-button" : "secondary-button"}
              disabled={configBusy}
              onClick={() => void toggleGlobalVisibility()}
            >
              {bgConfig.globalVisible
                ? "✓ ظاهر لجميع المستخدمين (اضغط للإخفاء)"
                : "👁️ إظهار الزر لجميع المستخدمين"}
            </button>
          </div>
        </div>

        <div className="history-stats-pills">
          <span className="history-pill">
            الوضع العام: <strong>{bgConfig.globalVisible ? "ظاهر للجميع" : "مخصص لمستخدمين محددين"}</strong>
          </span>
          <span className="history-pill">
            مفعّل لديهم الآن: <strong>{bgConfig.enabledUserIds.length}</strong> مستخدم
          </span>
        </div>
      </div>

      {/* 2. Subscriber, Date/Time Range & Fetch */}
      <div className="admin-ads-card history-filter-card">
        <div className="history-card-head">
          <h2>📍 التتبع التاريخي ومسار الحركة</h2>
          <button type="button" className="secondary-button" onClick={onRefreshUsers}>
            🔄 تحديث قائمة المستخدمين
          </button>
        </div>

        <div className="history-filter-grid">
          <label>
            ابحث عن المستخدم
            <input
              type="text"
              value={userSearch}
              onChange={(e) => setUserSearch(e.target.value)}
              placeholder="الاسم أو المنطقة أو الهاتف…"
            />
          </label>

          <label>
            اختر المستخدم (الزبون)
            <select
              value={selectedUserId}
              onChange={(e) => setSelectedUserId(e.target.value)}
            >
              {filteredUsers.length === 0 ? (
                <option value="">لا يوجد مستخدمون مطابقون</option>
              ) : (
                filteredUsers.map((u) => {
                  const isBgOn = bgConfig.enabledUserIds.includes(u.id);
                  return (
                    <option key={u.id} value={u.id}>
                      {u.firstName} {u.lastName} — {u.zoneNameAr}
                      {isBgOn ? " (خلفي نشط)" : ""}
                    </option>
                  );
                })
              )}
            </select>
          </label>
        </div>

        {selectedUser && (
          <div className="history-user-bar">
            <div className="history-user-meta">
              <strong>
                {selectedUser.firstName} {selectedUser.lastName}
              </strong>
              <span>• {selectedUser.zoneNameAr}</span>
              <span className="history-badge">
                {bgConfig.enabledUserIds.includes(selectedUser.id)
                  ? "🟢 العمل في الخلفية مفعّل"
                  : "⚪ العمل في الخلفية غير مفعّل"}
              </span>
            </div>
            <button
              type="button"
              className={isUserVisible(selectedUser.id) ? "primary-button" : "secondary-button"}
              disabled={configBusy}
              onClick={() => void toggleUserVisibility(selectedUser.id)}
            >
              {isUserVisible(selectedUser.id)
                ? "👁️ الزر ظاهر في إعداداته (اضغط للإخفاء)"
                : "🔒 الزر مخفي في إعداداته (اضغط للإظهار)"}
            </button>
          </div>
        )}

        <div className="history-presets-row">
          <button type="button" className="secondary-button" onClick={() => applyPreset(1)}>
            آخر ساعة
          </button>
          <button type="button" className="secondary-button" onClick={() => applyPreset(24)}>
            آخر 24 ساعة
          </button>
          <button type="button" className="secondary-button" onClick={() => applyPreset(72)}>
            آخر 3 أيام
          </button>
          <button type="button" className="secondary-button" onClick={() => applyPreset(168)}>
            آخر أسبوع
          </button>
          <button
            type="button"
            className={useAllRange ? "primary-button" : "secondary-button"}
            onClick={() => applyPreset("all")}
          >
            كل السجل
          </button>
        </div>

        <div className="history-filter-grid">
          <label>
            من التاريخ والوقت
            <input
              type="datetime-local"
              value={fromLocal}
              disabled={useAllRange}
              onChange={(e) => {
                setUseAllRange(false);
                setFromLocal(e.target.value);
              }}
            />
          </label>
          <label>
            إلى التاريخ والوقت
            <input
              type="datetime-local"
              value={toLocal}
              disabled={useAllRange}
              onChange={(e) => {
                setUseAllRange(false);
                setToLocal(e.target.value);
              }}
            />
          </label>
        </div>

        <div className="history-fetch-row">
          <button
            type="button"
            className="primary-button"
            disabled={loadingHistory || !selectedUserId}
            onClick={() => void fetchHistory()}
          >
            {loadingHistory ? "جارٍ تحميل المسار…" : "🗺️ عرض مسار الحركة"}
          </button>
          {historyError && <span className="error-message">{historyError}</span>}
        </div>
      </div>

      {/* 3. Map + Playback Controls */}
      <div className="admin-ads-card history-map-card">
        <div ref={mapContainerRef} className="history-leaflet-box" />

        {points.length > 0 ? (
          <div className="history-player-box">
            <div className="history-player-controls">
              <button
                type="button"
                className="primary-button"
                disabled={points.length <= 1}
                onClick={() => {
                  if (currentIdx >= points.length - 1) setCurrentIdx(0);
                  setPlaying((p) => !p);
                }}
              >
                {playing ? "⏸ إيقاف" : "▶ تشغيل الحركة"}
              </button>
              <button
                type="button"
                className="secondary-button"
                onClick={() => {
                  setPlaying(false);
                  setCurrentIdx(0);
                }}
              >
                ⏮ البداية
              </button>

              <div className="history-speed-group" role="group" aria-label="سرعة التحرك">
                <span>السرعة:</span>
                {SPEED_OPTIONS.map((opt) => (
                  <button
                    key={opt.value}
                    type="button"
                    className={speed === opt.value ? "primary-button" : "secondary-button"}
                    onClick={() => setSpeed(opt.value)}
                  >
                    {opt.label}
                  </button>
                ))}
              </div>
            </div>

            {points.length > 1 && (
              <div className="history-scrubber">
                <input
                  type="range"
                  min={0}
                  max={points.length - 1}
                  value={currentIdx}
                  onChange={(e) => {
                    setPlaying(false);
                    setCurrentIdx(Number(e.target.value));
                  }}
                />
                <span>
                  {currentIdx + 1} / {points.length}
                </span>
              </div>
            )}

            {currentPoint && (
              <div className="history-current-info">
                <div>
                  <strong>🕒 التوقيت:</strong> {formatArabicDateTime(currentPoint.recordedAt)}
                </div>
                <div>
                  <strong>📍 الموقع:</strong>{" "}
                  {currentPoint.address || currentPoint.zoneNameAr || "غير محدد"}
                </div>
                <div>
                  <strong>🧭 الإحداثيات:</strong>{" "}
                  <span dir="ltr">
                    {currentPoint.lat.toFixed(5)}, {currentPoint.lon.toFixed(5)}
                  </span>
                </div>
              </div>
            )}

            <div className="history-stats-pills">
              <span className="history-pill">
                النقاط المسجلة: <strong>{points.length}</strong>
              </span>
              <span className="history-pill">
                المسافة المقطوعة: <strong>{totalDistanceKm.toFixed(2)} كم</strong>
              </span>
            </div>

            <div className="history-timeline-list">
              {points.map((p, idx) => (
                <button
                  key={`${p.recordedAt}-${idx}`}
                  type="button"
                  className={`history-timeline-row ${idx === currentIdx ? "active" : ""}`}
                  onClick={() => {
                    setPlaying(false);
                    setCurrentIdx(idx);
                    leafletMapRef.current?.setView([p.lat, p.lon], 16);
                  }}
                >
                  <span className="history-row-index">#{idx + 1}</span>
                  <span className="history-row-time">{formatArabicDateTime(p.recordedAt)}</span>
                  <span className="history-row-addr">
                    {p.address || p.zoneNameAr}
                  </span>
                </button>
              ))}
            </div>
          </div>
        ) : (
          <p className="muted history-empty-note">
            اختر المستخدم والفترة الزمنية ثم اضغط «عرض مسار الحركة» لمشاهدة التحركات على الخريطة.
          </p>
        )}
      </div>
    </div>
  );
}
