"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import type * as LeafletTypes from "leaflet";
import "leaflet/dist/leaflet.css";
import { SYRIA_ZONES } from "../lib/syria-zones";

export type LocationHistoryPoint = {
  id?: number;
  userId: string;
  firstName: string;
  zoneNameAr: string;
  lat: number;
  lon: number;
  hasGps: boolean;
  address?: string;
  recordedAt: number;
};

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
  age?: number;
  ageGroup?: "under_18" | "18_24" | "25_34" | "35_44" | "45_plus";
  address?: string;
  createdAt?: string;
};

function formatUserAge(u: { age?: number; ageGroup?: string }): string {
  if (typeof u.age === "number" && Number.isFinite(u.age) && u.age >= 5 && u.age <= 100) {
    return `${u.age} سنة`;
  }
  if (u.ageGroup && AGE_GROUP_LABELS[u.ageGroup]) {
    return AGE_GROUP_LABELS[u.ageGroup];
  }
  return "";
}

function dedupeHistoryPoints(raw: LocationHistoryPoint[]): LocationHistoryPoint[] {
  if (raw.length <= 1) return raw;
  // raw is sorted newest-first; keep a point if it's >= 45m away OR >= 15 min from the previous kept point
  const kept: LocationHistoryPoint[] = [];
  for (const p of raw) {
    const prev = kept[kept.length - 1];
    if (!prev) {
      kept.push(p);
      continue;
    }
    const distM = haversineKm(prev.lat, prev.lon, p.lat, p.lon) * 1000;
    const gapMs = Math.abs(prev.recordedAt - p.recordedAt);
    if (distM >= 45 || gapMs >= 15 * 60_000) {
      kept.push(p);
    }
  }
  return kept;
}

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

function haversineKm(aLat: number, aLon: number, bLat: number, bLon: number): number {
  const toRad = (deg: number) => (deg * Math.PI) / 180;
  const dLat = toRad(bLat - aLat);
  const dLon = toRad(bLon - aLon);
  const a =
    Math.sin(dLat / 2) ** 2 +
    Math.cos(toRad(aLat)) * Math.cos(toRad(bLat)) * Math.sin(dLon / 2) ** 2;
  return 6371 * 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
}

function extractNeighborhood(address?: string, fallback?: string): string {
  if (!address) return fallback ?? "غير محدد";
  const first = address.split("،")[0]?.trim();
  return first || fallback || "غير محدد";
}

function buildWhatsappUrl(phone?: string): string | null {
  if (!phone) return null;
  const digits = phone.replace(/[^\d]/g, "");
  if (!digits) return null;
  // Convert Syrian local 09xxxxxxxx to international 9639xxxxxxxx
  const intl = digits.startsWith("09") && digits.length === 10 ? `963${digits.slice(1)}` : digits;
  return `https://wa.me/${intl}`;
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
  onRenameUser,
  onLoadHistory,
  loading,
}: {
  users: MapUserItem[];
  serverTime: number;
  onRefresh: () => void;
  onDeleteUser: (id: string) => void;
  onRenameUser?: (id: string, firstName: string, lastName: string) => void;
  onLoadHistory?: (id: string) => Promise<LocationHistoryPoint[]>;
  loading: boolean;
}) {
  const [editingUserId, setEditingUserId] = useState<string | null>(null);
  const [editFirstName, setEditFirstName] = useState("");
  const [editLastName, setEditLastName] = useState("");
  const [selectedZoneId, setSelectedZoneId] = useState<string>("all");
  const [searchQuery, setSearchQuery] = useState("");
  const [selectedUserId, setSelectedUserId] = useState<string | null>(null);
  const [historyUserId, setHistoryUserId] = useState<string | null>(null);
  const [historyPoints, setHistoryPoints] = useState<LocationHistoryPoint[]>([]);
  const [historyLoading, setHistoryLoading] = useState(false);
  const [selectedPointIdx, setSelectedPointIdx] = useState<number | null>(null);
  const [historyTab, setHistoryTab] = useState<"timeline" | "profile">("timeline");
  const [timelineLimit, setTimelineLimit] = useState<number>(10);
  const [isWalking, setIsWalking] = useState(false);
  const [walkSpeed, setWalkSpeed] = useState<"slow" | "fast">("slow");
  const [walkProgressText, setWalkProgressText] = useState("");
  const [tileMode, setTileMode] = useState<TileMode>("hybrid");
  const mapElRef = useRef<HTMLDivElement>(null);
  const mapRef = useRef<LeafletTypes.Map | null>(null);
  const leafletRef = useRef<typeof LeafletTypes | null>(null);
  const tileLayerRef = useRef<LeafletTypes.TileLayer | null>(null);
  const overlayLayerRef = useRef<LeafletTypes.TileLayer | null>(null);
  const markersLayerRef = useRef<LeafletTypes.LayerGroup | null>(null);
  const markerMapRef = useRef<Map<string, LeafletTypes.Marker>>(new Map());
  const historyMarkerMapRef = useRef<Map<number, LeafletTypes.Marker>>(new Map());
  const walkerMarkerRef = useRef<LeafletTypes.Marker | null>(null);
  const walkRafRef = useRef<number | null>(null);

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

      const map = L.map(mapElRef.current, {
        center: [34.85, 38.65],
        zoom: 6,
        minZoom: 2,
        maxZoom: 19,
        worldCopyJump: true,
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

  // Render either ALL users (one latest pin each) OR a single user's multi-location history + polyline
  useEffect(() => {
    const L = leafletRef.current;
    const layer = markersLayerRef.current;
    const map = mapRef.current;
    if (!L || !layer || !map) return;

    layer.clearLayers();
    historyMarkerMapRef.current = new Map();

    // --- Single User History Mode ---
    if (historyUserId) {
      const targetUser = users.find((u) => u.id === historyUserId);
      const pts = historyPoints;
      if (pts.length === 0) return;

      // Draw dashed gold polyline in chronological order (oldest -> newest)
      const chronological = [...pts].reverse();
      if (chronological.length >= 2) {
        L.polyline(
          chronological.map((p) => [p.lat, p.lon] as [number, number]),
          {
            color: "#E2C275",
            weight: 3.5,
            opacity: 0.9,
            dashArray: "8 6",
          },
        ).addTo(layer);
      }

      const hMap = new Map<number, LeafletTypes.Marker>();
      const latLngs: [number, number][] = [];
      pts.forEach((p, idx) => {
        // idx === 0 is newest; display #N down to #1 so #1 is the first recorded location
        const orderNum = pts.length - idx;
        const isLatest = idx === 0;
        const isFocused = selectedPointIdx === idx;
        const bg = isLatest ? "#059669" : "#b88920";
        const border = isFocused ? "#fef08a" : "#ffffff";
        const size = isLatest || isFocused ? 30 : 25;

        const icon = L.divIcon({
          className: "osm-pin-wrapper",
          html: `<div style="width:${size}px;height:${size}px;border-radius:999px;background:${bg};border:2.5px solid ${border};color:#ffffff;font-family:Cairo,sans-serif;font-weight:800;font-size:12px;display:flex;align-items:center;justify-content:center;box-shadow:0 4px 14px rgba(0,0,0,0.45);">${orderNum}</div>`,
          iconSize: [size, size],
          iconAnchor: [size / 2, size / 2],
        });

        const safeName = escapeHtml(
          targetUser ? `${targetUser.firstName} ${targetUser.lastName}`.trim() : p.firstName,
        );
        const safeZone = escapeHtml(p.zoneNameAr || targetUser?.zoneNameAr || "");
        const safeAddr = p.address ? escapeHtml(p.address) : "";
        const exactTime = formatExactTime(p.recordedAt);
        const gpsLabel = p.hasGps ? "📍 موقع GPS دقيق" : "⚠️ لم يسمح بتفعيل GPS (موقع افتراضي)";
        const gmapsUrl = `https://www.google.com/maps?q=${p.lat.toFixed(6)},${p.lon.toFixed(6)}`;

        const marker = L.marker([p.lat, p.lon], { icon })
          .bindPopup(
            `<div dir="rtl" style="font-family:Cairo,sans-serif;text-align:right;min-width:190px;">
              <strong style="font-size:14px;color:#0f172a;display:block;">${safeName} — نقطة #${orderNum} ${isLatest ? "(الأحدث)" : ""}</strong>
              <span style="font-size:11.5px;color:#475569;display:block;">${safeZone} • ${gpsLabel}</span>
              ${safeAddr ? `<span style="font-size:12px;color:#0f5132;font-weight:700;display:block;margin-top:4px;">🏠 ${safeAddr}</span>` : ""}
              ${exactTime ? `<span style="font-size:11px;color:#64748b;display:block;margin-top:3px;">🕒 ${exactTime}</span>` : ""}
              <a href="${gmapsUrl}" target="_blank" rel="noopener noreferrer" style="display:inline-block;margin-top:6px;padding:4px 8px;border-radius:6px;background:#0d5b46;color:#ffffff;font-size:11px;font-weight:700;text-decoration:none;">
                فتح في خرائط جوجل ↗
              </a>
            </div>`,
          )
          .on("click", () => {
            setSelectedPointIdx(idx);
          });
        marker.addTo(layer);
        hMap.set(idx, marker);
        latLngs.push([p.lat, p.lon]);
      });

      historyMarkerMapRef.current = hMap;
      if (latLngs.length === 1) {
        map.flyTo(latLngs[0], 16, { duration: 0.6 });
      } else if (latLngs.length > 1) {
        map.fitBounds(L.latLngBounds(latLngs), { padding: [44, 44], maxZoom: 17 });
      }
      return;
    }

    // --- All Users Mode (Single latest pin per user) ---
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
      const safeAddr = u.address ? escapeHtml(u.address) : "";
      const statusText = statusMeta.label;
      const exactTime = formatExactTime(u.lastSeenAt);
      const gpsLabel = u.hasGps ? "📍 موقع GPS دقيق" : "⚠️ لم يسمح بتفعيل GPS (موقع افتراضي)";
      const gmapsUrl = `https://www.google.com/maps?q=${u.lat.toFixed(6)},${u.lon.toFixed(6)}`;

      const marker = L.marker([pos.lat, pos.lon], { icon })
        .bindPopup(
          `<div dir="rtl" style="font-family:Cairo,sans-serif;text-align:right;min-width:170px;">
            <strong style="font-size:14px;color:#0f172a;display:block;">${fullName}</strong>
            <span style="font-size:12px;color:#475569;display:block;">${zoneName}</span>
            ${safeAddr ? `<span style="font-size:11.5px;color:#0f5132;font-weight:700;display:block;margin-top:2px;">🏠 ${safeAddr}</span>` : ""}
            <span style="font-size:11px;color:${u.hasGps ? "#059669" : "#d97706"};font-weight:700;display:block;margin-top:2px;">${gpsLabel}</span>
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
  }, [filteredUsers, exactCoords, selectedUserId, serverTime, historyUserId, historyPoints, selectedPointIdx, users]);

  async function handleOpenUserHistory(u: MapUserItem) {
    setSelectedUserId(u.id);
    setHistoryUserId(u.id);
    setSelectedPointIdx(0);
    setHistoryTab("timeline");
    setTimelineLimit(10);
    setIsWalking(false);
    setWalkProgressText("");
    setHistoryLoading(true);
    try {
      const loaded = onLoadHistory ? await onLoadHistory(u.id) : [];
      const cleaned = dedupeHistoryPoints(loaded);
      if (cleaned.length > 0) {
        setHistoryPoints(cleaned);
        if (cleaned.length >= 2) {
          setIsWalking(true);
        }
      } else {
        setHistoryPoints([
          {
            userId: u.id,
            firstName: u.firstName,
            zoneNameAr: u.zoneNameAr,
            lat: u.lat,
            lon: u.lon,
            hasGps: Boolean(u.hasGps),
            ...(u.address ? { address: u.address } : {}),
            recordedAt: u.lastSeenAt,
          },
        ]);
      }
    } finally {
      setHistoryLoading(false);
    }
  }

  function handleCloseUserHistory() {
    setIsWalking(false);
    setWalkProgressText("");
    if (walkRafRef.current !== null) {
      window.cancelAnimationFrame(walkRafRef.current);
      walkRafRef.current = null;
    }
    if (walkerMarkerRef.current && mapRef.current) {
      mapRef.current.removeLayer(walkerMarkerRef.current);
      walkerMarkerRef.current = null;
    }
    setHistoryUserId(null);
    setHistoryPoints([]);
    setSelectedPointIdx(null);
    const map = mapRef.current;
    if (map) {
      map.flyTo([34.85, 38.65], 6, { duration: 0.6 });
    }
  }

  // Smoothly animate a walking man (male) / walking woman (female) along the user's route
  useEffect(() => {
    const L = leafletRef.current;
    const map = mapRef.current;
    if (!L || !map) return;

    const cleanupWalker = () => {
      if (walkRafRef.current !== null) {
        window.cancelAnimationFrame(walkRafRef.current);
        walkRafRef.current = null;
      }
      if (walkerMarkerRef.current) {
        map.removeLayer(walkerMarkerRef.current);
        walkerMarkerRef.current = null;
      }
    };

    if (!historyUserId || historyPoints.length < 2 || !isWalking) {
      cleanupWalker();
      return;
    }

    const user = users.find((u) => u.id === historyUserId);
    const isFemale = user?.gender === "female";
    const avatarEmoji = isFemale ? "🚶‍♀️" : "🚶‍♂️";
    const ringColor = isFemale ? "#E2C275" : "#3CD89C";
    const chrono = [...historyPoints].reverse(); // oldest (#1) -> newest (#N)
    const segments = chrono.length - 1;
    // User-selectable speed: slow (2.2s/segment, clear) or fast (0.8s/segment, brisk)
    const msPerSegment = walkSpeed === "slow" ? 2_200 : 800;
    const maxCapMs = walkSpeed === "slow" ? 28_000 : 10_000;
    const totalDurationMs = Math.min(maxCapMs, Math.max(1_600, segments * msPerSegment));

    const walkerIcon = L.divIcon({
      className: "osm-pin-wrapper",
      html: `<div style="width:42px;height:42px;border-radius:999px;background:#081F1A;border:3px solid ${ringColor};display:flex;align-items:center;justify-content:center;font-size:22px;box-shadow:0 8px 24px rgba(0,0,0,0.55), 0 0 0 5px rgba(226,194,117,0.22);">${avatarEmoji}</div>`,
      iconSize: [42, 42],
      iconAnchor: [21, 21],
    });

    const walker = L.marker([chrono[0].lat, chrono[0].lon], {
      icon: walkerIcon,
      zIndexOffset: 900,
    }).addTo(map);
    walkerMarkerRef.current = walker;

    const startTime = performance.now();
    let lastSegLabel = -1;

    const tick = (now: number) => {
      const elapsed = now - startTime;
      const ratio = Math.min(1, elapsed / totalDurationMs);
      const exactIdx = ratio * segments;
      const segIdx = Math.min(segments - 1, Math.floor(exactIdx));
      const localT = exactIdx - segIdx;
      const from = chrono[segIdx];
      const to = chrono[segIdx + 1];
      const curLat = from.lat + (to.lat - from.lat) * localT;
      const curLon = from.lon + (to.lon - from.lon) * localT;
      walker.setLatLng([curLat, curLon]);

      if (segIdx !== lastSegLabel) {
        lastSegLabel = segIdx;
        const targetLabel = extractNeighborhood(to.address, to.zoneNameAr);
        setWalkProgressText(
          `${avatarEmoji} ينتقل من #${segIdx + 1} إلى #${segIdx + 2} (${targetLabel})`,
        );
      }

      if (ratio < 1) {
        walkRafRef.current = window.requestAnimationFrame(tick);
      } else {
        setWalkProgressText(`✅ وصل إلى آخر موقع (${extractNeighborhood(chrono[chrono.length - 1].address, chrono[chrono.length - 1].zoneNameAr)})`);
        setIsWalking(false);
        walkRafRef.current = null;
      }
    };

    walkRafRef.current = window.requestAnimationFrame(tick);
    return cleanupWalker;
  }, [historyUserId, historyPoints, isWalking, walkSpeed, users]);

  function handleFocusHistoryPoint(idx: number, p: LocationHistoryPoint) {
    setSelectedPointIdx(idx);
    const map = mapRef.current;
    const marker = historyMarkerMapRef.current.get(idx);
    if (map) {
      map.flyTo([p.lat, p.lon], 17, { duration: 0.6 });
      if (marker) {
        window.setTimeout(() => marker.openPopup(), 320);
      }
    }
  }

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

  const activeHistoryUser = useMemo(
    () => (historyUserId ? users.find((u) => u.id === historyUserId) ?? null : null),
    [historyUserId, users],
  );

  const historySummary = useMemo(() => {
    const chrono = [...historyPoints].reverse();
    let totalKm = 0;
    for (let i = 1; i < chrono.length; i += 1) {
      totalKm += haversineKm(chrono[i - 1].lat, chrono[i - 1].lon, chrono[i].lat, chrono[i].lon);
    }
    const latest = historyPoints[0];
    const oldest = historyPoints[historyPoints.length - 1];
    return {
      count: historyPoints.length,
      totalKm: totalKm < 1 ? `${Math.round(totalKm * 1000)} م` : `${totalKm.toFixed(1)} كم`,
      latestNeighborhood: extractNeighborhood(latest?.address ?? activeHistoryUser?.address, latest?.zoneNameAr ?? activeHistoryUser?.zoneNameAr),
      latestAt: latest ? formatExactTime(latest.recordedAt) : activeHistoryUser ? formatExactTime(activeHistoryUser.lastSeenAt) : "—",
      firstAt: oldest ? formatExactTime(oldest.recordedAt) : "—",
    };
  }, [historyPoints, activeHistoryUser]);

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
      "العمر",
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
        csvCell(formatUserAge(u)),
        csvCell(u.zoneNameAr),
        csvCell(u.address ?? ""),
        csvCell(stLabel),
        csvCell(formatExactTime(u.lastSeenAt)),
        csvCell(u.lat.toFixed(6)),
        csvCell(u.lon.toFixed(6)),
        csvCell(u.hasGps ? "GPS دقيق" : "بدون GPS (افتراضي)"),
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
      {historyUserId && activeHistoryUser && (
        <div
          style={{
            display: "grid",
            gap: 12,
            padding: 16,
            borderRadius: 18,
            border: "1.5px solid var(--gold-soft)",
            background:
              "radial-gradient(circle at 100% 0%, rgba(226, 194, 117, 0.14), transparent 45%), var(--surface-card)",
            boxShadow: "0 12px 32px rgba(0, 0, 0, 0.25)",
          }}
        >
          {/* Top Row: Avatar + Name + Status + Back Button */}
          <div
            style={{
              display: "flex",
              flexWrap: "wrap",
              alignItems: "center",
              justifyContent: "space-between",
              gap: 12,
            }}
          >
            <div style={{ display: "flex", alignItems: "center", gap: 12 }}>
              <div
                style={{
                  width: 48,
                  height: 48,
                  borderRadius: 16,
                  background: "linear-gradient(135deg, #E7C97E 0%, #C69E3B 100%)",
                  color: "#121008",
                  display: "grid",
                  placeItems: "center",
                  fontSize: 20,
                  fontWeight: 800,
                  flexShrink: 0,
                  boxShadow: "0 6px 18px rgba(226, 194, 117, 0.28)",
                }}
              >
                {activeHistoryUser.firstName.trim().slice(0, 1) || "👤"}
              </div>
              <div>
                <div style={{ display: "flex", flexWrap: "wrap", alignItems: "center", gap: 8 }}>
                  <strong style={{ color: "var(--heading)", fontSize: 17 }}>
                    {`${activeHistoryUser.firstName} ${activeHistoryUser.lastName}`.trim()}
                  </strong>
                  <span
                    style={{
                      padding: "2px 9px",
                      borderRadius: 99,
                      fontSize: 11,
                      fontWeight: 700,
                      background:
                        getUserStatus(activeHistoryUser, serverTime) === "online"
                          ? "rgba(60, 216, 156, 0.18)"
                          : getUserStatus(activeHistoryUser, serverTime) === "recent"
                            ? "rgba(217, 119, 6, 0.2)"
                            : "rgba(220, 38, 38, 0.2)",
                      color: getStatusMeta(
                        getUserStatus(activeHistoryUser, serverTime),
                        activeHistoryUser.lastSeenAt,
                        serverTime,
                      ).color,
                    }}
                  >
                    ●{" "}
                    {getStatusMeta(
                      getUserStatus(activeHistoryUser, serverTime),
                      activeHistoryUser.lastSeenAt,
                      serverTime,
                    ).label}
                  </span>
                </div>
                <div
                  style={{
                    display: "flex",
                    flexWrap: "wrap",
                    gap: 6,
                    marginTop: 5,
                    fontSize: 11.5,
                  }}
                >
                  <span
                    style={{
                      padding: "2px 8px",
                      borderRadius: 8,
                      background: "var(--surface2)",
                      border: "1px solid var(--border)",
                      color: "var(--text)",
                    }}
                  >
                    {activeHistoryUser.zoneNameAr}
                  </span>
                  {activeHistoryUser.gender && (
                    <span
                      style={{
                        padding: "2px 8px",
                        borderRadius: 8,
                        background: "var(--surface2)",
                        border: "1px solid var(--border)",
                        color: "var(--text)",
                      }}
                    >
                      {activeHistoryUser.gender === "male" ? "👨 ذكر" : "👩 أنثى"}
                    </span>
                  )}
                  {formatUserAge(activeHistoryUser) && (
                    <span
                      style={{
                        padding: "2px 8px",
                        borderRadius: 8,
                        background: "var(--surface2)",
                        border: "1px solid var(--border)",
                        color: "var(--text)",
                      }}
                    >
                      🎂 {formatUserAge(activeHistoryUser)}
                    </span>
                  )}
                  {activeHistoryUser.phone && (
                    <span
                      style={{
                        padding: "2px 8px",
                        borderRadius: 8,
                        background: "var(--gold-bg)",
                        border: "1px solid var(--gold-soft)",
                        color: "var(--gold)",
                        fontWeight: 700,
                        direction: "ltr",
                      }}
                    >
                      📞 {activeHistoryUser.phone}
                    </span>
                  )}
                </div>
              </div>
            </div>

            <div style={{ display: "flex", flexWrap: "wrap", gap: 8 }}>
              {activeHistoryUser.phone && buildWhatsappUrl(activeHistoryUser.phone) && (
                <a
                  href={buildWhatsappUrl(activeHistoryUser.phone) ?? "#"}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="secondary-button"
                  style={{
                    padding: "7px 12px",
                    fontSize: 12.5,
                    fontWeight: 700,
                    textDecoration: "none",
                    color: "#3CD89C",
                    borderColor: "rgba(60, 216, 156, 0.35)",
                  }}
                >
                  💬 واتساب
                </a>
              )}
              <button
                type="button"
                className="secondary-button"
                onClick={handleCloseUserHistory}
                style={{ padding: "7px 12px", fontSize: 12.5, fontWeight: 700 }}
              >
                ← عرض كل الأشخاص
              </button>
            </div>
          </div>

          {/* 4 Sleek KPI Mini-Cards */}
          <div
            style={{
              display: "grid",
              gridTemplateColumns: "repeat(auto-fit, minmax(130px, 1fr))",
              gap: 8,
            }}
          >
            <div
              style={{
                padding: "9px 11px",
                borderRadius: 12,
                background: "var(--surface2)",
                border: "1px solid var(--border)",
              }}
            >
              <small className="muted" style={{ display: "block", fontSize: 11 }}>عدد النقاط</small>
              <strong style={{ color: "var(--gold)", fontSize: 15 }}>
                {historyLoading ? "…" : `${historySummary.count} نقطة`}
              </strong>
            </div>
            <div
              style={{
                padding: "9px 11px",
                borderRadius: 12,
                background: "var(--surface2)",
                border: "1px solid var(--border)",
              }}
            >
              <small className="muted" style={{ display: "block", fontSize: 11 }}>المسافة بين النقاط</small>
              <strong style={{ color: "var(--green)", fontSize: 15 }}>
                {historyLoading ? "…" : historySummary.totalKm}
              </strong>
            </div>
            <div
              style={{
                padding: "9px 11px",
                borderRadius: 12,
                background: "var(--surface2)",
                border: "1px solid var(--border)",
              }}
            >
              <small className="muted" style={{ display: "block", fontSize: 11 }}>آخر حي مسجّل</small>
              <strong style={{ color: "var(--heading)", fontSize: 13.5 }}>
                {historySummary.latestNeighborhood}
              </strong>
            </div>
            <div
              style={{
                padding: "9px 11px",
                borderRadius: 12,
                background: "var(--surface2)",
                border: "1px solid var(--border)",
              }}
            >
              <small className="muted" style={{ display: "block", fontSize: 11 }}>آخر ظهور</small>
              <strong style={{ color: "var(--text)", fontSize: 12 }}>
                {historySummary.latestAt}
              </strong>
            </div>
          </div>

          <div
            style={{
              display: "flex",
              flexWrap: "wrap",
              alignItems: "center",
              justifyContent: "space-between",
              gap: 8,
            }}
          >
            <small className="muted" style={{ fontSize: 11.5 }}>
              {walkProgressText ||
                "🟢 الأخضر = آخر موقع • 🟡 الذهبي = المواقع السابقة مرتبطة بخط ذهبي متقطّع"}
            </small>
            {historyPoints.length >= 2 && (
              <div style={{ display: "flex", flexWrap: "wrap", alignItems: "center", gap: 6 }}>
                <div
                  style={{
                    display: "inline-flex",
                    padding: 2,
                    borderRadius: 99,
                    border: "1px solid var(--border)",
                    background: "var(--input-bg)",
                  }}
                >
                  <button
                    type="button"
                    className={walkSpeed === "slow" ? "primary-button" : "secondary-button"}
                    onClick={() => setWalkSpeed("slow")}
                    style={{
                      padding: "4px 10px",
                      fontSize: 11.5,
                      borderRadius: 99,
                      border: walkSpeed === "slow" ? undefined : "none",
                      background: walkSpeed === "slow" ? undefined : "transparent",
                    }}
                  >
                    🐢 بطيء
                  </button>
                  <button
                    type="button"
                    className={walkSpeed === "fast" ? "primary-button" : "secondary-button"}
                    onClick={() => setWalkSpeed("fast")}
                    style={{
                      padding: "4px 10px",
                      fontSize: 11.5,
                      borderRadius: 99,
                      border: walkSpeed === "fast" ? undefined : "none",
                      background: walkSpeed === "fast" ? undefined : "transparent",
                    }}
                  >
                    ⚡ أسرع
                  </button>
                </div>
                <button
                  type="button"
                  className="primary-button"
                  onClick={() => setIsWalking((prev) => !prev)}
                  style={{ padding: "6px 12px", fontSize: 12, fontWeight: 700 }}
                >
                  {isWalking
                    ? "⏸ إيقاف الحركة"
                    : activeHistoryUser.gender === "female"
                      ? "🚶‍♀️ تشغيل حركة الفتاة"
                      : "🚶‍♂️ تشغيل حركة الرجل"}
                </button>
              </div>
            )}
          </div>
        </div>
      )}

      <div className="syria-osm-frame">
        <div ref={mapElRef} className="syria-leaflet-container" aria-label="خريطة سوريا الواقعية" />

        {selectedUser && !historyUserId && (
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
                    formatUserAge(selectedUser),
                  ].filter(Boolean).join(" • ")}
                </small>
              )}
              {selectedUser.address && (
                <small style={{ color: "#f6f4ec", marginTop: 2 }}>
                  🏠 {selectedUser.address}
                </small>
              )}
              <div className="syria-selected-actions">
                <button
                  type="button"
                  className="syria-gmaps-link"
                  style={{
                    background: "linear-gradient(135deg, #E7C97E 0%, #C69E3B 100%)",
                    color: "#121008",
                    border: 0,
                    cursor: "pointer",
                  }}
                  onClick={() => void handleOpenUserHistory(selectedUser)}
                >
                  📍 عرض كل مواقعه
                </button>
                <a
                  href={`https://www.google.com/maps?q=${selectedUser.lat.toFixed(6)},${selectedUser.lon.toFixed(6)}`}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="syria-gmaps-link"
                >
                  خرائط جوجل ↗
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

      {/* Selected User Tabbed Details (Timeline + Full Profile Card) */}
      {historyUserId && activeHistoryUser && (
        <div
          style={{
            display: "grid",
            gap: 12,
            padding: 15,
            borderRadius: 18,
            border: "1px solid var(--border)",
            background: "var(--surface-card)",
          }}
        >
          {/* Sleek Tab Switcher */}
          <div
            role="tablist"
            style={{
              display: "grid",
              gridTemplateColumns: "1fr 1fr",
              gap: 6,
              padding: 4,
              borderRadius: 13,
              background: "var(--input-bg)",
              border: "1px solid var(--border)",
            }}
          >
            <button
              type="button"
              role="tab"
              aria-selected={historyTab === "timeline"}
              className={historyTab === "timeline" ? "primary-button" : "secondary-button"}
              onClick={() => setHistoryTab("timeline")}
              style={{
                borderRadius: 10,
                padding: "9px 12px",
                fontSize: 13,
                fontWeight: 700,
                border: historyTab === "timeline" ? undefined : "none",
                background: historyTab === "timeline" ? undefined : "transparent",
              }}
            >
              🕒 السجل الزمني ({historyPoints.length})
            </button>
            <button
              type="button"
              role="tab"
              aria-selected={historyTab === "profile"}
              className={historyTab === "profile" ? "primary-button" : "secondary-button"}
              onClick={() => setHistoryTab("profile")}
              style={{
                borderRadius: 10,
                padding: "9px 12px",
                fontSize: 13,
                fontWeight: 700,
                border: historyTab === "profile" ? undefined : "none",
                background: historyTab === "profile" ? undefined : "transparent",
              }}
            >
              👤 بطاقة الشخص الكاملة
            </button>
          </div>

          {historyTab === "timeline" ? (
            historyLoading ? (
              <p className="muted" style={{ textAlign: "center", padding: 12 }}>
                جارٍ تحميل سجل المواقع…
              </p>
            ) : historyPoints.length === 0 ? (
              <p className="muted" style={{ textAlign: "center", padding: 12 }}>
                لا توجد نقاط مسجلة بعد.
              </p>
            ) : (
              <div style={{ display: "grid", gap: 10 }}>
                {/* Compact filter bar so long histories never push down the users list */}
                {historyPoints.length > 10 && (
                  <div
                    style={{
                      display: "flex",
                      flexWrap: "wrap",
                      alignItems: "center",
                      justifyContent: "space-between",
                      gap: 8,
                    }}
                  >
                    <small className="muted" style={{ fontSize: 12 }}>
                      عرض {Math.min(timelineLimit, historyPoints.length)} من {historyPoints.length} نقطة
                    </small>
                    <div style={{ display: "flex", gap: 6 }}>
                      {[
                        { label: "أحدث 10", value: 10 },
                        { label: "أحدث 25", value: 25 },
                        { label: `الكل (${historyPoints.length})`, value: historyPoints.length },
                      ].map((opt) => (
                        <button
                          key={opt.label}
                          type="button"
                          className={timelineLimit === opt.value ? "primary-button" : "secondary-button"}
                          onClick={() => setTimelineLimit(opt.value)}
                          style={{ padding: "4px 10px", fontSize: 11.5 }}
                        >
                          {opt.label}
                        </button>
                      ))}
                    </div>
                  </div>
                )}

                <div
                  style={{
                    display: "grid",
                    gap: 10,
                    maxHeight: 320,
                    overflowY: "auto",
                    paddingInlineEnd: 4,
                  }}
                >
                  {historyPoints.slice(0, timelineLimit).map((p, idx) => {
                    const orderNum = historyPoints.length - idx;
                    const isLatest = idx === 0;
                    const isFocused = selectedPointIdx === idx;
                    const hasNext = idx < Math.min(timelineLimit, historyPoints.length) - 1;
                    return (
                      <div
                        key={`${p.id ?? p.recordedAt}-${idx}`}
                        style={{
                          display: "grid",
                          gridTemplateColumns: "34px 1fr auto",
                          gap: 10,
                          alignItems: "stretch",
                        }}
                      >
                        {/* Numbered Node + Connecting Vertical Line */}
                        <div
                          style={{
                            display: "flex",
                            flexDirection: "column",
                            alignItems: "center",
                          }}
                        >
                          <span
                            style={{
                              width: 30,
                              height: 30,
                              borderRadius: 99,
                              background: isLatest
                                ? "linear-gradient(135deg, #3CD89C 0%, #059669 100%)"
                                : "linear-gradient(135deg, #E7C97E 0%, #b88920 100%)",
                              color: isLatest ? "#061A15" : "#121008",
                              fontWeight: 800,
                              fontSize: 12.5,
                              display: "grid",
                              placeItems: "center",
                              flexShrink: 0,
                              boxShadow: isFocused
                                ? "0 0 0 3px rgba(226, 194, 117, 0.45)"
                                : undefined,
                            }}
                          >
                            {orderNum}
                          </span>
                          {hasNext && (
                            <span
                              aria-hidden="true"
                              style={{
                                flex: 1,
                                width: 2,
                                marginTop: 4,
                                borderRadius: 99,
                                background:
                                  "repeating-linear-gradient(to bottom, var(--gold-soft) 0 5px, transparent 5px 9px)",
                              }}
                            />
                          )}
                        </div>

                        {/* Point Card */}
                        <button
                          type="button"
                          onClick={() => handleFocusHistoryPoint(idx, p)}
                          style={{
                            textAlign: "right",
                            padding: "11px 13px",
                            borderRadius: 14,
                            border: isFocused
                              ? "1.5px solid var(--gold)"
                              : "1px solid var(--border)",
                            background: isFocused ? "var(--gold-bg)" : "var(--surface2)",
                            color: "var(--text)",
                            display: "grid",
                            gap: 3,
                          }}
                        >
                          <div
                            style={{
                              display: "flex",
                              flexWrap: "wrap",
                              alignItems: "center",
                              gap: 6,
                            }}
                          >
                            <strong style={{ color: "var(--heading)", fontSize: 13.5 }}>
                              {extractNeighborhood(p.address, p.zoneNameAr)}
                            </strong>
                            <span
                              style={{
                                padding: "1px 7px",
                                borderRadius: 99,
                                fontSize: 10.5,
                                fontWeight: 700,
                                background: isLatest
                                  ? "rgba(60, 216, 156, 0.18)"
                                  : "var(--badge-bg)",
                                color: isLatest ? "var(--green)" : "var(--gold)",
                              }}
                            >
                              {isLatest ? "آخر موقع" : `نقطة #${orderNum}`}
                            </span>
                          </div>
                          {p.address && (
                            <small style={{ color: "var(--gold)", fontSize: 12, lineHeight: 1.45 }}>
                              🏠 {p.address}
                            </small>
                          )}
                          <small className="muted" style={{ fontSize: 11.5 }}>
                            🕒 {formatExactTime(p.recordedAt)} • {p.zoneNameAr} •{" "}
                            {p.hasGps ? "📍 GPS دقيق" : "⚠️ بدون GPS (افتراضي)"}
                          </small>
                        </button>

                        {/* Direct Google Maps Link */}
                        <a
                          href={`https://www.google.com/maps?q=${p.lat.toFixed(6)},${p.lon.toFixed(6)}`}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="syria-gmaps-link"
                          style={{
                            alignSelf: "center",
                            whiteSpace: "nowrap",
                            padding: "8px 10px",
                            fontSize: 11.5,
                          }}
                        >
                          خرائط ↗
                        </a>
                      </div>
                    );
                  })}
                </div>
              </div>
            )
          ) : (
            <div
              style={{
                display: "grid",
                gridTemplateColumns: "repeat(auto-fit, minmax(190px, 1fr))",
                gap: 10,
              }}
            >
              {[
                { label: "👤 الاسم الكامل", value: `${activeHistoryUser.firstName} ${activeHistoryUser.lastName}`.trim() },
                { label: "📞 رقم الهاتف", value: activeHistoryUser.phone || "غير مسجّل", ltr: true },
                { label: "⚧ الجنس", value: genderLabel(activeHistoryUser.gender) },
                {
                  label: "🎂 العمر",
                  value: formatUserAge(activeHistoryUser) || "غير محدد",
                },
                { label: "🏙️ المدينة", value: activeHistoryUser.zoneNameAr },
                { label: "🏠 آخر حي مسجّل", value: historySummary.latestNeighborhood },
                { label: "📍 عدد النقاط المسجلة", value: `${historySummary.count} نقطة` },
                { label: "🧭 إجمالي المسافة", value: historySummary.totalKm },
                { label: "⏱ أول نقطة مسجلة", value: historySummary.firstAt },
                { label: "🕒 آخر ظهور", value: historySummary.latestAt },
              ].map((info) => (
                <div
                  key={info.label}
                  style={{
                    padding: "11px 13px",
                    borderRadius: 13,
                    border: "1px solid var(--border)",
                    background: "var(--surface2)",
                    display: "grid",
                    gap: 3,
                  }}
                >
                  <small className="muted" style={{ fontSize: 11.5 }}>{info.label}</small>
                  <strong
                    dir={info.ltr ? "ltr" : undefined}
                    style={{
                      color: "var(--heading)",
                      fontSize: 14,
                      textAlign: info.ltr ? "right" : undefined,
                    }}
                  >
                    {info.value}
                  </strong>
                </div>
              ))}
            </div>
          )}
        </div>
      )}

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
            const isEditing = editingUserId === u.id;
            return (
              <div
                key={u.id}
                className={`syria-user-row ${selectedUserId === u.id ? "selected" : ""}`}
                style={{ flexDirection: "column", alignItems: "stretch", gap: 10 }}
              >
                <div
                  style={{
                    display: "flex",
                    flexWrap: "wrap",
                    alignItems: "center",
                    gap: 8,
                    width: "100%",
                    minWidth: 0,
                  }}
                >
                  <button
                    type="button"
                    className="syria-user-row-main"
                    style={{ flex: "1 1 220px", minWidth: 0 }}
                    onClick={() => handleFocusUser(u)}
                  >
                    <span className={`syria-status-dot ${st}`} aria-hidden="true" />
                    <div className="syria-user-info" style={{ minWidth: 0 }}>
                      <strong>{`${u.firstName} ${u.lastName}`.trim()}</strong>
                      <small>
                        {[
                          u.zoneNameAr,
                          u.hasGps ? "📍 GPS دقيق" : "⚠️ بدون GPS (لم يسمح بالموقع)",
                          u.gender ? genderLabel(u.gender) : "",
                          formatUserAge(u),
                          u.phone ? `📞 ${u.phone}` : "",
                        ].filter(Boolean).join(" • ")}
                      </small>
                      {u.address && (
                        <small style={{ color: "var(--gold)", display: "block", marginTop: 2 }}>
                          🏠 {u.address}
                        </small>
                      )}
                    </div>
                    <span className={`syria-user-time ${st}`} style={{ flexShrink: 0 }}>
                      {meta.label}
                      <small style={{ display: "block", fontSize: "10px", opacity: 0.8 }}>
                        {formatExactTime(u.lastSeenAt)}
                      </small>
                    </span>
                  </button>

                  <div style={{ display: "flex", alignItems: "center", gap: 6, flexShrink: 0 }}>
                    {onRenameUser && !isEditing && (
                      <button
                        type="button"
                        className="secondary-button"
                        style={{ padding: "6px 10px", fontSize: 12, whiteSpace: "nowrap" }}
                        onClick={() => {
                          setEditingUserId(u.id);
                          setEditFirstName(u.firstName);
                          setEditLastName(u.lastName);
                        }}
                      >
                        ✏️ تعديل
                      </button>
                    )}
                    <button
                      type="button"
                      className="secondary-button"
                      style={{ padding: "6px 10px", fontSize: 12, whiteSpace: "nowrap" }}
                      onClick={() => void handleOpenUserHistory(u)}
                    >
                      📍 مواقعه
                    </button>
                    <button
                      type="button"
                      className="syria-delete-btn"
                      disabled={loading}
                      aria-label={`حذف ${u.firstName}`}
                      onClick={() => {
                        onDeleteUser(u.id);
                        if (selectedUserId === u.id) setSelectedUserId(null);
                        if (historyUserId === u.id) handleCloseUserHistory();
                      }}
                    >
                      حذف
                    </button>
                  </div>
                </div>

                {isEditing && (
                  <form
                    onSubmit={(e) => {
                      e.preventDefault();
                      if (!editFirstName.trim()) return;
                      onRenameUser?.(u.id, editFirstName.trim(), editLastName.trim());
                      setEditingUserId(null);
                    }}
                    style={{
                      display: "grid",
                      gridTemplateColumns: "repeat(auto-fit, minmax(140px, 1fr))",
                      gap: 8,
                      padding: 10,
                      borderRadius: 12,
                      border: "1px solid var(--gold-soft)",
                      background: "var(--surface)",
                    }}
                  >
                    <input
                      type="text"
                      value={editFirstName}
                      onChange={(e) => setEditFirstName(e.target.value)}
                      onKeyDown={(e) => {
                        if (e.key === "Escape") setEditingUserId(null);
                      }}
                      placeholder="الاسم الأول"
                      autoFocus
                      style={{
                        width: "100%",
                        minWidth: 0,
                        padding: "9px 11px",
                        fontSize: 13,
                        borderRadius: 10,
                        border: "1px solid var(--border-strong)",
                        background: "var(--input-bg)",
                        color: "var(--heading)",
                      }}
                    />
                    <input
                      type="text"
                      value={editLastName}
                      onChange={(e) => setEditLastName(e.target.value)}
                      onKeyDown={(e) => {
                        if (e.key === "Escape") setEditingUserId(null);
                      }}
                      placeholder="الكنية (اختياري)"
                      style={{
                        width: "100%",
                        minWidth: 0,
                        padding: "9px 11px",
                        fontSize: 13,
                        borderRadius: 10,
                        border: "1px solid var(--border-strong)",
                        background: "var(--input-bg)",
                        color: "var(--heading)",
                      }}
                    />
                    <div style={{ display: "flex", gap: 6, alignItems: "center" }}>
                      <button
                        type="submit"
                        className="primary-button"
                        style={{ flex: 1, padding: "9px 12px", fontSize: 12.5, whiteSpace: "nowrap" }}
                        disabled={loading || !editFirstName.trim()}
                      >
                        حفظ ✓
                      </button>
                      <button
                        type="button"
                        className="secondary-button"
                        style={{ flex: 1, padding: "9px 12px", fontSize: 12.5, whiteSpace: "nowrap" }}
                        onClick={() => setEditingUserId(null)}
                      >
                        إلغاء
                      </button>
                    </div>
                  </form>
                )}
              </div>
            );
          })
        )}
      </div>
    </div>
  );
}
