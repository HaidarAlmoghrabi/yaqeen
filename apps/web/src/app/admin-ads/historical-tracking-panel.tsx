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
  { value: 1, label: "1x" },
  { value: 2, label: "2x" },
  { value: 5, label: "5x" },
  { value: 10, label: "10x" },
];

type RangePreset = "1h" | "24h" | "72h" | "168h" | "all" | "custom";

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
      month: "2-digit",
      day: "2-digit",
      hour: "2-digit",
      minute: "2-digit",
    }).format(new Date(ms));
  } catch {
    return new Date(ms).toLocaleString();
  }
}

export function HistoricalTrackingPanel({ password, users, onRefreshUsers }: Props) {
  const [subView, setSubView] = useState<"route" | "access">("route");
  const [bgConfig, setBgConfig] = useState<BgTrackingConfig>({
    globalVisible: false,
    visibleUserIds: [],
    hiddenUserIds: [],
    enabledUserIds: [],
  });
  const [busyUserId, setBusyUserId] = useState<string | null>(null);
  const [accessSearch, setAccessSearch] = useState("");
  const [accessFilter, setAccessFilter] = useState<"all" | "visible" | "active">("all");

  const [selectedUserId, setSelectedUserId] = useState("");
  const [rangePreset, setRangePreset] = useState<RangePreset>("24h");
  const [fromLocal, setFromLocal] = useState(() =>
    toDatetimeLocalValue(Date.now() - 24 * 60 * 60_000),
  );
  const [toLocal, setToLocal] = useState(() => toDatetimeLocalValue(Date.now()));

  const [points, setPoints] = useState<LocationHistoryPoint[]>([]);
  const [loadingHistory, setLoadingHistory] = useState(false);
  const [historyError, setHistoryError] = useState("");
  const [showTimelineList, setShowTimelineList] = useState(false);

  const [playing, setPlaying] = useState(false);
  const [speed, setSpeed] = useState<number>(2);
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

  const isUserVisible = useCallback(
    (userId: string) => {
      if (!userId) return bgConfig.globalVisible;
      return bgConfig.globalVisible
        ? !bgConfig.hiddenUserIds.includes(userId)
        : bgConfig.visibleUserIds.includes(userId);
    },
    [bgConfig],
  );

  const visibleCount = useMemo(
    () => users.filter((u) => isUserVisible(u.id)).length,
    [users, isUserVisible],
  );

  const activeCount = useMemo(
    () => users.filter((u) => bgConfig.enabledUserIds.includes(u.id)).length,
    [users, bgConfig.enabledUserIds],
  );

  const filteredAccessUsers = useMemo(() => {
    const q = accessSearch.trim().toLowerCase();
    return users.filter((u) => {
      if (accessFilter === "visible" && !isUserVisible(u.id)) return false;
      if (accessFilter === "active" && !bgConfig.enabledUserIds.includes(u.id)) return false;
      if (!q) return true;
      const full = `${u.firstName} ${u.lastName} ${u.zoneNameAr} ${u.phone ?? ""}`.toLowerCase();
      return full.includes(q);
    });
  }, [users, accessSearch, accessFilter, isUserVisible, bgConfig.enabledUserIds]);

  const toggleUserVisibility = async (userId: string) => {
    if (busyUserId || !userId) return;
    setBusyUserId(userId);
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
      setBusyUserId(null);
    }
  };

  const toggleGlobalVisibility = async () => {
    if (busyUserId) return;
    setBusyUserId("__global__");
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
      setBusyUserId(null);
    }
  };

  const handleSelectPreset = (preset: RangePreset) => {
    setRangePreset(preset);
    const end = new Date().getTime();
    if (preset === "1h") {
      setFromLocal(toDatetimeLocalValue(end - 60 * 60_000));
      setToLocal(toDatetimeLocalValue(end));
    } else if (preset === "24h") {
      setFromLocal(toDatetimeLocalValue(end - 24 * 60 * 60_000));
      setToLocal(toDatetimeLocalValue(end));
    } else if (preset === "72h") {
      setFromLocal(toDatetimeLocalValue(end - 72 * 60 * 60_000));
      setToLocal(toDatetimeLocalValue(end));
    } else if (preset === "168h") {
      setFromLocal(toDatetimeLocalValue(end - 168 * 60 * 60_000));
      setToLocal(toDatetimeLocalValue(end));
    }
  };

  const fetchHistory = useCallback(
    async (targetIdOverride?: string) => {
      const targetId = targetIdOverride ?? selectedUserId;
      if (!targetId || !password.trim()) return;
      setLoadingHistory(true);
      setHistoryError("");
      setPlaying(false);
      setCurrentIdx(0);
      try {
        const isAll = rangePreset === "all";
        const fromMs = isAll ? undefined : new Date(fromLocal).getTime();
        const toMs = isAll ? undefined : new Date(toLocal).getTime();
        const res = await fetch("/api/presence", {
          method: "POST",
          cache: "no-store",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            action: "history",
            password: password.trim(),
            id: targetId,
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
        if (list.length === 0) {
          setHistoryError("لا توجد نقاط مسجلة في هذه الفترة الزمنية.");
        }
      } catch {
        setHistoryError("تعذر الاتصال بالخادم");
        setPoints([]);
      } finally {
        setLoadingHistory(false);
      }
    },
    [selectedUserId, password, rangePreset, fromLocal, toLocal],
  );

  // Initialize Leaflet map when in "route" subView
  useEffect(() => {
    if (subView !== "route") return;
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
  }, [subView]);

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
        color: "#eab308",
        weight: 4,
        opacity: 0.9,
      }).addTo(layer);
    }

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

    const first = points[0];
    const active = L.circleMarker([first.lat, first.lon], {
      radius: 10,
      color: "#ffffff",
      fillColor: "#f59e0b",
      fillOpacity: 1,
      weight: 3,
    }).addTo(layer);
    activeMarkerRef.current = active;

    if (latLngs.length === 1) {
      map.setView(latLngs[0], 15);
    } else {
      map.fitBounds(L.latLngBounds(latLngs), { padding: [36, 36], maxZoom: 16 });
    }
  }, [points, subView]);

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
    const intervalMs = Math.max(110, Math.round(900 / speed));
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
    <div className="ht-shell">
      {/* Top Sub-Navigation + Quick Summary */}
      <div className="admin-ads-card ht-header-card">
        <div className="ht-header-top">
          <div>
            <h1>📍 التتبع التاريخي والعمل في الخلفية</h1>
            <p className="muted">
              تحكّم بمن يظهر له زر العمل في الخلفية، وشاهد مسار تحركاته على الخريطة بدقة.
            </p>
          </div>
          <button type="button" className="secondary-button" onClick={onRefreshUsers}>
            🔄 تحديث
          </button>
        </div>

        <div className="ht-subtabs" role="tablist">
          <button
            type="button"
            role="tab"
            aria-selected={subView === "route"}
            className={subView === "route" ? "primary-button" : "secondary-button"}
            onClick={() => setSubView("route")}
          >
            🗺️ عرض مسار التحركات
          </button>
          <button
            type="button"
            role="tab"
            aria-selected={subView === "access"}
            className={subView === "access" ? "primary-button" : "secondary-button"}
            onClick={() => setSubView("access")}
          >
            👥 اختيار الأشخاص ({visibleCount} ظاهر / {activeCount} نشط)
          </button>
        </div>
      </div>

      {subView === "access" ? (
        /* TAB 2: Clean Visual User Picker for Background Button Visibility */
        <div className="admin-ads-card ht-access-card">
          <div className="ht-access-toolbar">
            <input
              type="text"
              className="ht-search-input"
              value={accessSearch}
              onChange={(e) => setAccessSearch(e.target.value)}
              placeholder="🔍 ابحث بالاسم أو المنطقة أو الهاتف…"
            />
            <button
              type="button"
              className={bgConfig.globalVisible ? "primary-button" : "secondary-button"}
              disabled={busyUserId !== null}
              onClick={() => void toggleGlobalVisibility()}
            >
              {bgConfig.globalVisible ? "✓ مفعّل للجميع (إلغاء)" : "👁️ إظهار للجميع"}
            </button>
          </div>

          <div className="ht-filter-chips">
            <button
              type="button"
              className={accessFilter === "all" ? "primary-button" : "secondary-button"}
              onClick={() => setAccessFilter("all")}
            >
              الكل ({users.length})
            </button>
            <button
              type="button"
              className={accessFilter === "visible" ? "primary-button" : "secondary-button"}
              onClick={() => setAccessFilter("visible")}
            >
              الظاهر لهم الزر ({visibleCount})
            </button>
            <button
              type="button"
              className={accessFilter === "active" ? "primary-button" : "secondary-button"}
              onClick={() => setAccessFilter("active")}
            >
              نشط بالخلفية ({activeCount})
            </button>
          </div>

          <div className="ht-user-list">
            {filteredAccessUsers.length === 0 ? (
              <p className="muted ht-empty">لا يوجد مستخدمون مطابقون لبحثك.</p>
            ) : (
              filteredAccessUsers.map((u) => {
                const visible = isUserVisible(u.id);
                const enabled = bgConfig.enabledUserIds.includes(u.id);
                const isBusy = busyUserId === u.id;
                return (
                  <div key={u.id} className={`ht-user-row ${visible ? "is-visible" : ""}`}>
                    <div className="ht-user-info">
                      <div className="ht-user-name-line">
                        <strong>
                          {u.firstName} {u.lastName}
                        </strong>
                        {enabled ? (
                          <span className="ht-pill-on">🟢 يتتبع بالخلفية</span>
                        ) : (
                          <span className="ht-pill-off">⚪ متوقف</span>
                        )}
                      </div>
                      <small className="muted">
                        {u.zoneNameAr}
                        {u.phone ? ` • ${u.phone}` : ""}
                      </small>
                    </div>

                    <div className="ht-user-actions">
                      <button
                        type="button"
                        className="secondary-button ht-mini-btn"
                        onClick={() => {
                          setSelectedUserId(u.id);
                          setSubView("route");
                          void fetchHistory(u.id);
                        }}
                      >
                        📍 مساره
                      </button>
                      <button
                        type="button"
                        role="switch"
                        aria-checked={visible}
                        disabled={isBusy}
                        className={`ht-switch-btn ${visible ? "on" : "off"}`}
                        onClick={() => void toggleUserVisibility(u.id)}
                      >
                        <span className="ht-switch-knob" />
                        <span>{visible ? "ظاهر" : "مخفي"}</span>
                      </button>
                    </div>
                  </div>
                );
              })
            )}
          </div>
        </div>
      ) : (
        /* TAB 1: Clean Historical Route Playback */
        <>
          <div className="admin-ads-card ht-query-card">
            <div className="ht-query-row">
              <label className="ht-field">
                <span>👤 اختر الزبون / المستخدم</span>
                <select
                  value={selectedUserId}
                  onChange={(e) => setSelectedUserId(e.target.value)}
                >
                  {users.length === 0 ? (
                    <option value="">لا يوجد مستخدمون</option>
                  ) : (
                    users.map((u) => (
                      <option key={u.id} value={u.id}>
                        {u.firstName} {u.lastName} — {u.zoneNameAr}
                        {bgConfig.enabledUserIds.includes(u.id) ? " 🟢" : ""}
                      </option>
                    ))
                  )}
                </select>
              </label>

              <div className="ht-field">
                <span>⏱️ الفترة الزمنية</span>
                <div className="ht-preset-pills">
                  {(
                    [
                      ["1h", "آخر ساعة"],
                      ["24h", "اليوم"],
                      ["72h", "3 أيام"],
                      ["168h", "أسبوع"],
                      ["all", "الكل"],
                      ["custom", "مخصص"],
                    ] as [RangePreset, string][]
                  ).map(([key, label]) => (
                    <button
                      key={key}
                      type="button"
                      className={rangePreset === key ? "primary-button" : "secondary-button"}
                      onClick={() => handleSelectPreset(key)}
                    >
                      {label}
                    </button>
                  ))}
                </div>
              </div>
            </div>

            {rangePreset === "custom" && (
              <div className="ht-custom-dates">
                <label className="ht-field">
                  <span>من تاريخ ووقت</span>
                  <input
                    type="datetime-local"
                    value={fromLocal}
                    onChange={(e) => setFromLocal(e.target.value)}
                  />
                </label>
                <label className="ht-field">
                  <span>إلى تاريخ ووقت</span>
                  <input
                    type="datetime-local"
                    value={toLocal}
                    onChange={(e) => setToLocal(e.target.value)}
                  />
                </label>
              </div>
            )}

            <div className="ht-query-actions">
              <button
                type="button"
                className="primary-button ht-go-btn"
                disabled={loadingHistory || !selectedUserId}
                onClick={() => void fetchHistory()}
              >
                {loadingHistory ? "جارٍ تحميل المسار…" : "▶ عرض المسار على الخريطة"}
              </button>
              {historyError && <span className="error-message">{historyError}</span>}
            </div>
          </div>

          <div className="admin-ads-card ht-map-card">
            <div ref={mapContainerRef} className="history-leaflet-box" />

            {points.length > 0 ? (
              <div className="ht-player">
                <div className="ht-player-bar">
                  <div className="ht-play-btns">
                    <button
                      type="button"
                      className="primary-button"
                      disabled={points.length <= 1}
                      onClick={() => {
                        if (currentIdx >= points.length - 1) setCurrentIdx(0);
                        setPlaying((p) => !p);
                      }}
                    >
                      {playing ? "⏸ إيقاف" : "▶ تشغيل"}
                    </button>
                    <button
                      type="button"
                      className="secondary-button"
                      onClick={() => {
                        setPlaying(false);
                        setCurrentIdx(0);
                      }}
                    >
                      ⏮
                    </button>
                  </div>

                  <div className="ht-speed-pills" role="group" aria-label="سرعة التحرك">
                    <span className="muted">السرعة:</span>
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

                <div className="ht-metrics-grid">
                  <div className="ht-metric">
                    <small>التوقيت</small>
                    <strong>{currentPoint ? formatArabicDateTime(currentPoint.recordedAt) : "—"}</strong>
                  </div>
                  <div className="ht-metric">
                    <small>الموقع</small>
                    <strong>{currentPoint?.address || currentPoint?.zoneNameAr || "—"}</strong>
                  </div>
                  <div className="ht-metric">
                    <small>المسافة / النقاط</small>
                    <strong>
                      {totalDistanceKm.toFixed(2)} كم ({points.length} نقطة)
                    </strong>
                  </div>
                </div>

                <button
                  type="button"
                  className="secondary-button ht-toggle-list-btn"
                  onClick={() => setShowTimelineList((v) => !v)}
                >
                  {showTimelineList ? "▲ إخفاء سجل النقاط" : `▼ عرض سجل النقاط (${points.length})`}
                </button>

                {showTimelineList && (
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
                        <span className="history-row-addr">{p.address || p.zoneNameAr}</span>
                      </button>
                    ))}
                  </div>
                )}
              </div>
            ) : (
              <p className="muted history-empty-note">
                اختر المستخدم والفترة الزمنية ثم اضغط «عرض المسار على الخريطة».
              </p>
            )}
          </div>
        </>
      )}
    </div>
  );
}
