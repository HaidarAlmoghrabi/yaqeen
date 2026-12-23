"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import type * as LeafletTypes from "leaflet";
import "leaflet/dist/leaflet.css";
import { SYRIA_ZONES } from "../lib/syria-zones";

export type MapUserItem = {
  id: string;
  firstName: string;
  lastName: string;
  zoneId: string;
  zoneNameAr: string;
  lat: number;
  lon: number;
  hasGps?: boolean;
  lastSeenAt: number;
  online: boolean;
  status?: "online" | "recent" | "inactive";
  phone?: string;
  gender?: "male" | "female";
  ageGroup?: "under_18" | "18_24" | "25_34" | "35_44" | "45_plus";
  address?: string;
  createdAt?: string;
};

const AGE_GROUP_LABELS: Record<string, string> = {
  under_18: "أقل من 18",
  "18_24": "18–24",
  "25_34": "25–34",
  "35_44": "35–44",
  "45_plus": "45+",
};

const AGE_GROUP_ORDER = ["under_18", "18_24", "25_34", "35_44", "45_plus"] as const;

function genderLabel(gender?: "male" | "female"): string {
  if (gender === "male") return "ذكر";
  if (gender === "female") return "أنثى";
  return "غير محدد";
}

function csvCell(value: string | number | undefined | null): string {
  const s = String(value ?? "");
  return `"${s.replace(/"/g, '""')}"`;
}

function getUserStatus(u: MapUserItem, serverTime: number): "online" | "recent" | "inactive" {
  if (u.status === "online" || u.status === "recent" || u.status === "inactive") return u.status;
  const diff = serverTime - u.lastSeenAt;
  if (diff <= 2 * 60_000) return "online";
  if (diff <= 24 * 60 * 60_000) return "recent";
  return "inactive";
}

function getStatusMeta(status: "online" | "recent" | "inactive", lastSeenAt: number, serverTime: number) {
  if (status === "online") {
    return { label: "متصل الآن", color: "#059669" };
  }
  if (status === "recent") {
    return { label: `خرج منذ قليل (${formatRelativeTime(lastSeenAt, serverTime)})`, color: "#d97706" };
  }
  return { label: `غائب منذ مدة (${formatRelativeTime(lastSeenAt, serverTime)})`, color: "#dc2626" };
}

type TileMode = "hybrid" | "osm" | "esri_streets";

const TILE_LAYERS: Record<
  TileMode,
  { url: string; overlayUrl?: string; attribution: string; label: string }
> = {
  hybrid: {
    url: "https://server.arcgisonline.com/ArcGIS/rest/services/World_Imagery/MapServer/tile/{z}/{y}/{x}",
    overlayUrl:
      "https://server.arcgisonline.com/ArcGIS/rest/services/Reference/World_Boundaries_and_Places/MapServer/tile/{z}/{y}/{x}",
    attribution: "Tiles &copy; Esri",
    label: "🛰️ واقعية + أسماء (Hybrid)",
  },
  osm: {
    url: "https://tile.openstreetmap.org/{z}/{x}/{y}.png",
    attribution: "&copy; OpenStreetMap",
    label: "🧭 أسماء الشوارع (OSM)",
  },
  esri_streets: {
    url: "https://server.arcgisonline.com/ArcGIS/rest/services/World_Street_Map/MapServer/tile/{z}/{y}/{x}",
    attribution: "Tiles &copy; Esri",
    label: "🗺️ خريطة الشوارع",
  },
};

function formatRelativeTime(ts: number, serverTime: number): string {
  const diffSec = Math.max(0, Math.round((serverTime - ts) / 1000));
  if (diffSec < 60) return "الآن";
  const mins = Math.round(diffSec / 60);
  if (mins < 60) return `منذ ${mins} د`;
  const hrs = Math.round(mins / 60);
  if (hrs < 24) return `منذ ${hrs} س`;
  const days = Math.round(hrs / 24);
  return `منذ ${days} ي`;
}

function formatExactTime(ts: number): string {
  try {
    const d = new Date(ts);
    const day = String(d.getDate()).padStart(2, "0");
    const month = String(d.getMonth() + 1).padStart(2, "0");
    const year = d.getFullYear();
    const timePart = new Intl.DateTimeFormat("ar-SY", {
      hour: "2-digit",
      minute: "2-digit",
      hour12: true,
      numberingSystem: "latn",
    }).format(d);
    return `${day}/${month}/${year} • ${timePart}`;
  } catch {
    return "";
  }
}

function escapeHtml(text: string): string {
  return text
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#039;");
}

// Keep exact GPS coordinates untouched; only nudge slightly (~30m) when two users share identical fallback coordinates
function computeExactDisplayCoords(users: MapUserItem[]): Map<string, { lat: number; lon: number }> {
  const buckets = new Map<string, MapUserItem[]>();
  for (const u of users) {
    const key = `${u.lat.toFixed(5)},${u.lon.toFixed(5)}`;
    const list = buckets.get(key) ?? [];
    list.push(u);
    buckets.set(key, list);
  }
  const result = new Map<string, { lat: number; lon: number }>();
  for (const list of buckets.values()) {
    if (list.length === 1) {
      result.set(list[0].id, { lat: list[0].lat, lon: list[0].lon });
    } else {
      list.forEach((u, idx) => {
        const angle = (idx / list.length) * Math.PI * 2;
        const offset = 0.00028; // ~30 meters only
        result.set(u.id, {
          lat: u.lat + Math.sin(angle) * offset,
          lon: u.lon + Math.cos(angle) * offset,
        });
      });
    }
  }
  return result;
}

export function SyriaLiveMap({
  users,
  serverTime,
  onRefresh,
  onDeleteUser,
  loading,
}: {
  users: MapUserItem[];
  serverTime: number;
  onRefresh: () => void;
  onDeleteUser: (id: string) => void;
  loading: boolean;
}) {
  const [selectedZoneId, setSelectedZoneId] = useState<string>("all");
  const [searchQuery, setSearchQuery] = useState("");
  const [selectedUserId, setSelectedUserId] = useState<string | null>(null);
  const [tileMode, setTileMode] = useState<TileMode>("hybrid");
  const mapElRef = useRef<HTMLDivElement>(null);
  const mapRef = useRef<LeafletTypes.Map | null>(null);
  const leafletRef = useRef<typeof LeafletTypes | null>(null);
  const tileLayerRef = useRef<LeafletTypes.TileLayer | null>(null);
  const overlayLayerRef = useRef<LeafletTypes.TileLayer | null>(null);
  const markersLayerRef = useRef<LeafletTypes.LayerGroup | null>(null);
  const markerMapRef = useRef<Map<string, LeafletTypes.Marker>>(new Map());

  const filteredUsers = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return users.filter((u) => {
      if (selectedZoneId !== "all" && u.zoneId !== selectedZoneId) return false;
      if (q) {
        const full = `${u.firstName} ${u.lastName}`.trim().toLowerCase();
        return full.includes(q);
      }
      return true;
    });
  }, [users, selectedZoneId, searchQuery]);

  const exactCoords = useMemo(() => computeExactDisplayCoords(filteredUsers), [filteredUsers]);

  const zoneCounts = useMemo(() => {
    const counts = new Map<string, { total: number; online: number }>();
    for (const u of users) {
      const prev = counts.get(u.zoneId) ?? { total: 0, online: 0 };
      counts.set(u.zoneId, {
        total: prev.total + 1,
        online: prev.online + (u.online ? 1 : 0),
      });
    }
    return counts;
  }, [users]);

  const selectedUser = useMemo(
    () => users.find((u) => u.id === selectedUserId) ?? null,
    [users, selectedUserId],
  );

  // Initialize Leaflet map bounded strictly to Syria
  useEffect(() => {
    let disposed = false;
    async function init() {
      if (!mapElRef.current || mapRef.current) return;
      const L = await import("leaflet");
      if (disposed || !mapElRef.current) return;
      leafletRef.current = L;

      const syriaBounds = L.latLngBounds([31.85, 35.15], [37.65, 42.85]);
      const map = L.map(mapElRef.current, {
        center: [34.85, 38.65],
        zoom: 6,
        minZoom: 6,
        maxZoom: 19,
        maxBounds: syriaBounds,
        maxBoundsViscosity: 0.9,
        zoomControl: true,
        attributionControl: true,
      });

      const cfg = TILE_LAYERS.hybrid;
      tileLayerRef.current = L.tileLayer(cfg.url, {
        attribution: cfg.attribution,
        maxZoom: 19,
      }).addTo(map);
      if (cfg.overlayUrl) {
        overlayLayerRef.current = L.tileLayer(cfg.overlayUrl, { maxZoom: 19 }).addTo(map);
      }

      markersLayerRef.current = L.layerGroup().addTo(map);
      mapRef.current = map;

      window.setTimeout(() => map.invalidateSize(), 150);
    }
    void init();
    return () => {
      disposed = true;
      if (mapRef.current) {
        mapRef.current.remove();
        mapRef.current = null;
        tileLayerRef.current = null;
        overlayLayerRef.current = null;
        markersLayerRef.current = null;
      }
    };
  }, []);

  // Switch tile layer cleanly (Realistic Hybrid / OSM Streets / Esri Streets)
  useEffect(() => {
    const L = leafletRef.current;
    const map = mapRef.current;
    if (!L || !map) return;
    if (tileLayerRef.current) {
      map.removeLayer(tileLayerRef.current);
      tileLayerRef.current = null;
    }
    if (overlayLayerRef.current) {
      map.removeLayer(overlayLayerRef.current);
      overlayLayerRef.current = null;
    }
    const cfg = TILE_LAYERS[tileMode];
    tileLayerRef.current = L.tileLayer(cfg.url, {
      attribution: cfg.attribution,
      maxZoom: 19,
    }).addTo(map);
    if (cfg.overlayUrl) {
      overlayLayerRef.current = L.tileLayer(cfg.overlayUrl, { maxZoom: 19 }).addTo(map);
    }
  }, [tileMode]);

  // Render exact user pins
  useEffect(() => {
    const L = leafletRef.current;
    const layer = markersLayerRef.current;
    if (!L || !layer) return;

    layer.clearLayers();
    const nextMap = new Map<string, LeafletTypes.Marker>();
    for (const u of filteredUsers) {
      const pos = exactCoords.get(u.id) ?? { lat: u.lat, lon: u.lon };
      const status = getUserStatus(u, serverTime);
      const statusMeta = getStatusMeta(status, u.lastSeenAt, serverTime);
      const isSelected = selectedUserId === u.id;
      const pinClass = `osm-user-pin ${status} ${isSelected ? "selected" : ""}`;

      const icon = L.divIcon({
        className: "osm-pin-wrapper",
        html: `<div class="${pinClass}"><span class="osm-pin-core"></span></div>`,
        iconSize: [24, 24],
        iconAnchor: [12, 12],
      });

      const fullName = escapeHtml(`${u.firstName} ${u.lastName}`.trim());
      const zoneName = escapeHtml(u.zoneNameAr);
      const statusText = statusMeta.label;
      const exactTime = formatExactTime(u.lastSeenAt);
      const gpsLabel = u.hasGps ? "📍 موقع GPS دقيق" : "🏙️ موقع تقريبي (مركز المحافظة)";
      const gmapsUrl = `https://www.google.com/maps?q=${u.lat.toFixed(6)},${u.lon.toFixed(6)}`;

      const marker = L.marker([pos.lat, pos.lon], { icon })
        .bindPopup(
          `<div dir="rtl" style="font-family:Cairo,sans-serif;text-align:right;min-width:170px;">
            <strong style="font-size:14px;color:#0f172a;display:block;">${fullName}</strong>
            <span style="font-size:12px;color:#475569;display:block;">${zoneName}</span>
            <span style="font-size:11px;color:${u.hasGps ? "#059669" : "#64748b"};display:block;margin-top:2px;">${gpsLabel}</span>
            <span style="font-size:11.5px;font-weight:700;color:${statusMeta.color};display:block;margin-top:3px;">${statusText}</span>
            ${exactTime ? `<span style="font-size:11px;color:#64748b;display:block;margin-top:2px;">آخر تحديث: ${exactTime}</span>` : ""}
            <a href="${gmapsUrl}" target="_blank" rel="noopener noreferrer" style="display:inline-block;margin-top:6px;padding:4px 8px;border-radius:6px;background:#0d5b46;color:#ffffff;font-size:11px;font-weight:700;text-decoration:none;">
              فتح في خرائط جوجل ↗
            </a>
          </div>`,
        )
        .on("click", () => {
          setSelectedUserId(u.id);
          mapRef.current?.flyTo([pos.lat, pos.lon], 17, { duration: 0.6 });
        });
      marker.addTo(layer);
      nextMap.set(u.id, marker);
    }
    markerMapRef.current = nextMap;
  }, [filteredUsers, exactCoords, selectedUserId, serverTime]);

  function handleSelectZone(zoneId: string) {
    setSelectedZoneId(zoneId);
    const map = mapRef.current;
    if (!map) return;
    if (zoneId === "all") {
      map.flyTo([34.85, 38.65], 6, { duration: 0.7 });
      return;
    }
    const zone = SYRIA_ZONES.find((z) => z.id === zoneId);
    if (zone) {
      map.flyTo([zone.lat, zone.lon], 12, { duration: 0.7 });
    }
  }

  function handleFocusUser(u: MapUserItem) {
    setSelectedUserId(u.id);
    const map = mapRef.current;
    const marker = markerMapRef.current.get(u.id);
    if (map) {
      const target = marker ? marker.getLatLng() : ([u.lat, u.lon] as [number, number]);
      map.flyTo(target, 17, { duration: 0.6 });
      if (marker) {
        window.setTimeout(() => marker.openPopup(), 320);
      }
    }
  }

  const onlineCount = users.filter((u) => getUserStatus(u, serverTime) === "online").length;
  const recentCount = users.filter((u) => getUserStatus(u, serverTime) === "recent").length;
  const inactiveCount = users.filter((u) => getUserStatus(u, serverTime) === "inactive").length;

  const audienceStats = useMemo(() => {
    const total = users.length;
    let male = 0;
    let female = 0;
    let withPhone = 0;
    const ages: Record<string, number> = {
      under_18: 0,
      "18_24": 0,
      "25_34": 0,
      "35_44": 0,
      "45_plus": 0,
    };
    const cities = new Map<string, number>();

    for (const u of users) {
      if (u.gender === "male") male += 1;
      else if (u.gender === "female") female += 1;
      if (u.phone && u.phone.trim()) withPhone += 1;
      if (u.ageGroup && u.ageGroup in ages) ages[u.ageGroup] += 1;
      cities.set(u.zoneNameAr, (cities.get(u.zoneNameAr) ?? 0) + 1);
    }

    const genderKnown = male + female;
    const malePct = genderKnown > 0 ? Math.round((male / genderKnown) * 100) : 0;
    const femalePct = genderKnown > 0 ? Math.round((female / genderKnown) * 100) : 0;
    const ageKnown = Object.values(ages).reduce((sum, n) => sum + n, 0);
    const topCities = Array.from(cities.entries())
      .sort((a, b) => b[1] - a[1])
      .slice(0, 5);

    return { total, male, female, malePct, femalePct, withPhone, ages, ageKnown, topCities };
  }, [users]);

  const exportCsv = () => {
    const header = [
      "الاسم الكامل",
      "الهاتف / واتساب",
      "الجنس",
      "الفئة العمرية",
      "المدينة",
      "تفاصيل الموقع / العنوان",
      "الحالة",
      "آخر ظهور",
      "خط العرض (Lat)",
      "خط الطول (Lon)",
      "نوع الموقع",
    ];
    const rows = users.map((u) => {
      const st = getUserStatus(u, serverTime);
      const stLabel = st === "online" ? "متصل الآن" : st === "recent" ? "خرج قريباً" : "غائب منذ مدة";
      return [
        csvCell(`${u.firstName} ${u.lastName}`.trim()),
        csvCell(u.phone ?? ""),
        csvCell(genderLabel(u.gender)),
        csvCell(u.ageGroup ? AGE_GROUP_LABELS[u.ageGroup] ?? "" : ""),
        csvCell(u.zoneNameAr),
        csvCell(u.address ?? ""),
        csvCell(stLabel),
        csvCell(formatExactTime(u.lastSeenAt)),
        csvCell(u.lat.toFixed(6)),
        csvCell(u.lon.toFixed(6)),
        csvCell(u.hasGps ? "GPS دقيق" : "مركز المحافظة"),
      ].join(",");
    });
    const bom = "\uFEFF";
    const csv = bom + [header.map(csvCell).join(","), ...rows].join("\r\n");
    const blob = new Blob([csv], { type: "text/csv;charset=utf-8;" });
    const url = URL.createObjectURL(blob);
    const link = document.createElement("a");
    link.href = url;
    const dateTag = new Date().toISOString().slice(0, 10);
    link.download = `yaqeen-users-${dateTag}.csv`;
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    URL.revokeObjectURL(url);
  };

  return (
    <div className="syria-map-panel">
      {/* Live 3-State Summary Stats */}
      <div className="syria-stats-row">
        <div className="syria-stat-box online">
          <span className="syria-live-dot online" aria-hidden="true" />
          <div>
            <strong>{onlineCount}</strong>
            <small>متصل الآن</small>
          </div>
        </div>
        <div className="syria-stat-box recent">
          <span className="syria-live-dot recent" aria-hidden="true" />
          <div>
            <strong>{recentCount}</strong>
            <small>خرج قريباً</small>
          </div>
        </div>
        <div className="syria-stat-box inactive">
          <span className="syria-live-dot inactive" aria-hidden="true" />
          <div>
            <strong>{inactiveCount}</strong>
            <small>منذ مدة</small>
          </div>
        </div>
        <button type="button" className="secondary-button syria-refresh-btn" onClick={onRefresh} disabled={loading}>
          {loading ? "تحديث…" : "↻ تحديث"}
        </button>
      </div>

      {/* Audience Analytics Cards + Excel/CSV Export */}
      <div
        style={{
          display: "grid",
          gap: 12,
          padding: 14,
          borderRadius: 18,
          border: "1px solid var(--border)",
          background: "var(--surface-card)",
        }}
      >
        <div
          style={{
            display: "flex",
            flexWrap: "wrap",
            alignItems: "center",
            justifyContent: "space-between",
            gap: 10,
          }}
        >
          <div>
            <strong style={{ color: "var(--gold)", fontSize: 15 }}>
              📊 إحصائيات الجمهور والسحوبات
            </strong>
            <small className="muted" style={{ display: "block", fontSize: 12 }}>
              إجمالي المستخدمين: {audienceStats.total} • مؤهّلون للسحب (لديهم هاتف): {audienceStats.withPhone}
            </small>
          </div>
          <button
            type="button"
            className="primary-button"
            onClick={exportCsv}
            disabled={users.length === 0}
            style={{ padding: "9px 14px", fontSize: 13 }}
          >
            ⬇ تصدير إلى Excel / CSV
          </button>
        </div>

        <div
          style={{
            display: "grid",
            gridTemplateColumns: "repeat(auto-fit, minmax(210px, 1fr))",
            gap: 10,
          }}
        >
          {/* Gender Ratio Card */}
          <div
            style={{
              padding: 12,
              borderRadius: 14,
              border: "1px solid var(--border)",
              background: "var(--surface2)",
              display: "grid",
              gap: 6,
            }}
          >
            <strong style={{ fontSize: 13, color: "var(--heading)" }}>نسبة الذكور والإناث</strong>
            <div style={{ display: "flex", justifyContent: "space-between", fontSize: 13 }}>
              <span>ذكر: <strong>{audienceStats.male}</strong> ({audienceStats.malePct}%)</span>
              <span>أنثى: <strong>{audienceStats.female}</strong> ({audienceStats.femalePct}%)</span>
            </div>
            <div
              style={{
                height: 8,
                borderRadius: 99,
                overflow: "hidden",
                background: "var(--input-bg)",
                display: "flex",
              }}
            >
              <div style={{ width: `${audienceStats.malePct}%`, background: "#3CD89C" }} />
              <div style={{ width: `${audienceStats.femalePct}%`, background: "#E2C275" }} />
            </div>
          </div>

          {/* Age Distribution Card */}
          <div
            style={{
              padding: 12,
              borderRadius: 14,
              border: "1px solid var(--border)",
              background: "var(--surface2)",
              display: "grid",
              gap: 5,
            }}
          >
            <strong style={{ fontSize: 13, color: "var(--heading)" }}>توزيع الفئات العمرية</strong>
            {AGE_GROUP_ORDER.map((ageKey) => {
              const count = audienceStats.ages[ageKey] ?? 0;
              const pct = audienceStats.ageKnown > 0 ? Math.round((count / audienceStats.ageKnown) * 100) : 0;
              return (
                <div
                  key={ageKey}
                  style={{
                    display: "grid",
                    gridTemplateColumns: "62px 1fr 48px",
                    alignItems: "center",
                    gap: 6,
                    fontSize: 11.5,
                  }}
                >
                  <span>{AGE_GROUP_LABELS[ageKey]}</span>
                  <div style={{ height: 6, borderRadius: 99, background: "var(--input-bg)", overflow: "hidden" }}>
                    <div style={{ width: `${pct}%`, height: "100%", background: "var(--gold)" }} />
                  </div>
                  <span style={{ textAlign: "end", color: "var(--muted)" }}>{count} ({pct}%)</span>
                </div>
              );
            })}
          </div>

          {/* Most Active Cities Card */}
          <div
            style={{
              padding: 12,
              borderRadius: 14,
              border: "1px solid var(--border)",
              background: "var(--surface2)",
              display: "grid",
              gap: 5,
              alignContent: "start",
            }}
          >
            <strong style={{ fontSize: 13, color: "var(--heading)" }}>المدن الأكثر نشاطاً</strong>
            {audienceStats.topCities.length === 0 ? (
              <small className="muted">لا توجد بيانات بعد.</small>
            ) : (
              audienceStats.topCities.map(([cityName, count]) => (
                <div
                  key={cityName}
                  style={{
                    display: "flex",
                    justifyContent: "space-between",
                    fontSize: 12.5,
                  }}
                >
                  <span>{cityName}</span>
                  <strong style={{ color: "var(--gold)" }}>{count}</strong>
                </div>
              ))
            )}
          </div>
        </div>
      </div>

      {/* Color Legend */}
      <div className="syria-legend" aria-label="دليل الألوان">
        <span><i className="syria-status-dot online" /> أخضر: داخل التطبيق الآن</span>
        <span><i className="syria-status-dot recent" /> أصفر: خرج منذ أقل من 24 ساعة</span>
        <span><i className="syria-status-dot inactive" /> أحمر: غائب منذ أكثر من يوم</span>
      </div>

      {/* Zone Filter Chips */}
      <div className="syria-zone-chips" role="tablist" aria-label="تصفية حسب المحافظة">
        <button
          type="button"
          className={selectedZoneId === "all" ? "active" : ""}
          onClick={() => handleSelectZone("all")}
        >
          الكل ({users.length})
        </button>
        {SYRIA_ZONES.map((z) => {
          const c = zoneCounts.get(z.id);
          return (
            <button
              type="button"
              key={z.id}
              className={selectedZoneId === z.id ? "active" : ""}
              onClick={() => handleSelectZone(z.id)}
            >
              {z.nameAr} {c ? `(${c.total})` : ""}
            </button>
          );
        })}
      </div>

      {/* Map Tile Style Switcher */}
      <div className="syria-zone-chips" role="tablist" aria-label="نوع الخريطة">
        {(Object.keys(TILE_LAYERS) as TileMode[]).map((mode) => (
          <button
            type="button"
            key={mode}
            className={tileMode === mode ? "active" : ""}
            onClick={() => setTileMode(mode)}
          >
            {TILE_LAYERS[mode].label}
          </button>
        ))}
      </div>

      {/* Interactive Realistic Map (Syria bounded, exact GPS, Google Maps link) */}
      <div className="syria-osm-frame">
        <div ref={mapElRef} className="syria-leaflet-container" aria-label="خريطة سوريا الواقعية" />

        {selectedUser && (
          <div className="syria-selected-card" role="status">
            <div>
              <strong>{`${selectedUser.firstName} ${selectedUser.lastName}`.trim()}</strong>
              <small>
                {selectedUser.zoneNameAr} •{" "}
                {getStatusMeta(getUserStatus(selectedUser, serverTime), selectedUser.lastSeenAt, serverTime).label}
                {` (${formatExactTime(selectedUser.lastSeenAt)})`}
              </small>
              {(selectedUser.phone || selectedUser.gender || selectedUser.ageGroup) && (
                <small style={{ color: "#E2C275", marginTop: 2 }}>
                  {[
                    selectedUser.phone ? `📞 ${selectedUser.phone}` : "",
                    selectedUser.gender ? genderLabel(selectedUser.gender) : "",
                    selectedUser.ageGroup ? AGE_GROUP_LABELS[selectedUser.ageGroup] : "",
                  ].filter(Boolean).join(" • ")}
                </small>
              )}
              {selectedUser.address && (
                <small style={{ color: "#f6f4ec", marginTop: 2 }}>
                  🏠 {selectedUser.address}
                </small>
              )}
              <div className="syria-selected-actions">
                <a
                  href={`https://www.google.com/maps?q=${selectedUser.lat.toFixed(6)},${selectedUser.lon.toFixed(6)}`}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="syria-gmaps-link"
                >
                  فتح في خرائط جوجل ↗
                </a>
                <button
                  type="button"
                  className="syria-delete-btn"
                  disabled={loading}
                  onClick={() => {
                    onDeleteUser(selectedUser.id);
                    setSelectedUserId(null);
                  }}
                >
                  حذف
                </button>
              </div>
            </div>
            <button type="button" className="sheet-close" onClick={() => setSelectedUserId(null)}>
              ✕
            </button>
          </div>
        )}
      </div>

      {/* Users Directory List + Name Search */}
      <div className="syria-users-list">
        <div className="syria-users-header">
          <h3>
            المستخدمون ({filteredUsers.length})
            {selectedZoneId !== "all" && ` — ${SYRIA_ZONES.find((z) => z.id === selectedZoneId)?.nameAr ?? ""}`}
          </h3>
          <input
            type="search"
            className="syria-search-input"
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            placeholder="🔍 ابحث حسب الاسم…"
            aria-label="ابحث حسب الاسم"
          />
        </div>
        {filteredUsers.length === 0 ? (
          <p className="muted">لا يوجد مستخدمون مطابقون للبحث.</p>
        ) : (
          filteredUsers.map((u) => {
            const st = getUserStatus(u, serverTime);
            const meta = getStatusMeta(st, u.lastSeenAt, serverTime);
            return (
              <div
                key={u.id}
                className={`syria-user-row ${selectedUserId === u.id ? "selected" : ""}`}
              >
                <button
                  type="button"
                  className="syria-user-row-main"
                  onClick={() => handleFocusUser(u)}
                >
                  <span className={`syria-status-dot ${st}`} aria-hidden="true" />
                  <div className="syria-user-info">
                    <strong>{`${u.firstName} ${u.lastName}`.trim()}</strong>
                    <small>
                      {[
                        u.zoneNameAr,
                        u.hasGps ? "📍 GPS دقيق" : "🏙️ مركز المحافظة",
                        u.gender ? genderLabel(u.gender) : "",
                        u.ageGroup ? AGE_GROUP_LABELS[u.ageGroup] : "",
                        u.phone ? `📞 ${u.phone}` : "",
                      ].filter(Boolean).join(" • ")}
                    </small>
                    {u.address && (
                      <small style={{ color: "var(--gold)", display: "block", marginTop: 2 }}>
                        🏠 {u.address}
                      </small>
                    )}
                  </div>
                  <span className={`syria-user-time ${st}`}>
                    {meta.label}
                    <small style={{ display: "block", fontSize: "10px", opacity: 0.8 }}>
                      {formatExactTime(u.lastSeenAt)}
                    </small>
                  </span>
                </button>
                <button
                  type="button"
                  className="syria-delete-btn"
                  disabled={loading}
                  aria-label={`حذف ${u.firstName}`}
                  onClick={() => {
                    onDeleteUser(u.id);
                    if (selectedUserId === u.id) setSelectedUserId(null);
                  }}
                >
                  حذف
                </button>
              </div>
            );
          })
        )}
      </div>
    </div>
  );
}
