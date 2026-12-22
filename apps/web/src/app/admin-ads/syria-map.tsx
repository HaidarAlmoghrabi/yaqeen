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
  lastSeenAt: number;
  online: boolean;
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

function escapeHtml(text: string): string {
  return text
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#039;");
}

function scatterOffset(id: string): { dLat: number; dLon: number } {
  let h = 0;
  for (let i = 0; i < id.length; i++) {
    h = (h * 31 + id.charCodeAt(i)) | 0;
  }
  const angle = ((Math.abs(h) % 360) * Math.PI) / 180;
  const dist = 0.008 + ((Math.abs(h >> 4) % 10) * 0.0025);
  return { dLat: Math.sin(angle) * dist, dLon: Math.cos(angle) * dist };
}

type TileMode = "esri_streets" | "osm" | "satellite";

const TILE_LAYERS: Record<TileMode, { url: string; attribution: string; label: string }> = {
  esri_streets: {
    url: "https://server.arcgisonline.com/ArcGIS/rest/services/World_Street_Map/MapServer/tile/{z}/{y}/{x}",
    attribution: "Tiles &copy; Esri",
    label: "🗺️ شوارع سريعة",
  },
  osm: {
    url: "https://tile.openstreetmap.org/{z}/{x}/{y}.png",
    attribution: "&copy; OpenStreetMap",
    label: "🧭 OpenStreetMap",
  },
  satellite: {
    url: "https://server.arcgisonline.com/ArcGIS/rest/services/World_Imagery/MapServer/tile/{z}/{y}/{x}",
    attribution: "Tiles &copy; Esri",
    label: "🛰️ قمر صناعي",
  },
};

export function SyriaLiveMap({
  users,
  serverTime,
  onRefresh,
  loading,
}: {
  users: MapUserItem[];
  serverTime: number;
  onRefresh: () => void;
  loading: boolean;
}) {
  const [selectedZoneId, setSelectedZoneId] = useState<string>("all");
  const [selectedUserId, setSelectedUserId] = useState<string | null>(null);
  const [tileMode, setTileMode] = useState<TileMode>("esri_streets");
  const mapElRef = useRef<HTMLDivElement>(null);
  const mapRef = useRef<LeafletTypes.Map | null>(null);
  const leafletRef = useRef<typeof LeafletTypes | null>(null);
  const tileLayerRef = useRef<LeafletTypes.TileLayer | null>(null);
  const markersLayerRef = useRef<LeafletTypes.LayerGroup | null>(null);
  const markerMapRef = useRef<Map<string, LeafletTypes.Marker>>(new Map());

  const filteredUsers = useMemo(() => {
    if (selectedZoneId === "all") return users;
    return users.filter((u) => u.zoneId === selectedZoneId);
  }, [users, selectedZoneId]);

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

  // Initialize Leaflet OpenStreetMap bounded strictly to Syria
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
        maxZoom: 18,
        maxBounds: syriaBounds,
        maxBoundsViscosity: 0.9,
        zoomControl: true,
        attributionControl: true,
      });

      const initialTile = L.tileLayer(TILE_LAYERS.esri_streets.url, {
        attribution: TILE_LAYERS.esri_streets.attribution,
        maxZoom: 18,
      }).addTo(map);
      tileLayerRef.current = initialTile;

      markersLayerRef.current = L.layerGroup().addTo(map);
      mapRef.current = map;

      // Ensure crisp sizing once rendered inside tab panel
      window.setTimeout(() => map.invalidateSize(), 150);
    }
    void init();
    return () => {
      disposed = true;
      if (mapRef.current) {
        mapRef.current.remove();
        mapRef.current = null;
        tileLayerRef.current = null;
        markersLayerRef.current = null;
      }
    };
  }, []);

  // Switch tile layer cleanly (Fast Voyager / Dark Monitoring / Satellite)
  useEffect(() => {
    const L = leafletRef.current;
    const map = mapRef.current;
    if (!L || !map) return;
    if (tileLayerRef.current) {
      map.removeLayer(tileLayerRef.current);
    }
    const cfg = TILE_LAYERS[tileMode];
    tileLayerRef.current = L.tileLayer(cfg.url, {
      attribution: cfg.attribution,
      maxZoom: 18,
    }).addTo(map);
  }, [tileMode]);

  // Render live user pins whenever users/filter change
  useEffect(() => {
    const L = leafletRef.current;
    const layer = markersLayerRef.current;
    if (!L || !layer) return;

    layer.clearLayers();
    const nextMap = new Map<string, LeafletTypes.Marker>();
    for (const u of filteredUsers) {
      const off = scatterOffset(u.id);
      const lat = u.lat + off.dLat;
      const lon = u.lon + off.dLon;
      const isSelected = selectedUserId === u.id;
      const pinClass = `osm-user-pin ${u.online ? "online" : "offline"} ${isSelected ? "selected" : ""}`;

      const icon = L.divIcon({
        className: "osm-pin-wrapper",
        html: `<div class="${pinClass}"><span class="osm-pin-core"></span></div>`,
        iconSize: [24, 24],
        iconAnchor: [12, 12],
      });

      const fullName = escapeHtml(`${u.firstName} ${u.lastName}`.trim());
      const zoneName = escapeHtml(u.zoneNameAr);
      const statusText = u.online ? "متصل الآن" : `آخر ظهور: ${formatRelativeTime(u.lastSeenAt, serverTime)}`;

      const marker = L.marker([lat, lon], { icon })
        .bindPopup(
          `<div dir="rtl" style="font-family:Cairo,sans-serif;text-align:right;min-width:140px;">
            <strong style="font-size:14px;color:#0f172a;display:block;">${fullName}</strong>
            <span style="font-size:12px;color:#475569;display:block;">${zoneName}</span>
            <span style="font-size:11.5px;font-weight:700;color:${u.online ? "#059669" : "#d97706"};display:block;margin-top:3px;">${statusText}</span>
          </div>`,
        )
        .on("click", () => {
          setSelectedUserId(u.id);
          mapRef.current?.flyTo([lat, lon], 16, { duration: 0.7 });
        });
      marker.addTo(layer);
      nextMap.set(u.id, marker);
    }
    markerMapRef.current = nextMap;
  }, [filteredUsers, selectedUserId, serverTime]);

  // Smooth zoom to selected zone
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
      map.flyTo([zone.lat, zone.lon], 11, { duration: 0.8 });
    }
  }

  // Smooth close zoom (zoom 16) straight to the chosen user + open popup
  function handleFocusUser(u: MapUserItem) {
    setSelectedUserId(u.id);
    const map = mapRef.current;
    const marker = markerMapRef.current.get(u.id);
    if (map) {
      const target = marker ? marker.getLatLng() : ([u.lat, u.lon] as [number, number]);
      map.flyTo(target, 16, { duration: 0.7 });
      if (marker) {
        window.setTimeout(() => marker.openPopup(), 350);
      }
    }
  }

  const onlineCount = users.filter((u) => u.online).length;

  return (
    <div className="syria-map-panel">
      {/* Live Summary Stats */}
      <div className="syria-stats-row">
        <div className="syria-stat-box online">
          <span className="syria-live-dot" aria-hidden="true" />
          <div>
            <strong>{onlineCount}</strong>
            <small>متصل الآن</small>
          </div>
        </div>
        <div className="syria-stat-box">
          <div>
            <strong>{users.length}</strong>
            <small>إجمالي المسجلين</small>
          </div>
        </div>
        <button type="button" className="secondary-button syria-refresh-btn" onClick={onRefresh} disabled={loading}>
          {loading ? "تحديث…" : "↻ تحديث"}
        </button>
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

      {/* Map Tile Style Switcher (Fast Carto Voyager / Dark / Esri Satellite) */}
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

      {/* Real Interactive OpenStreetMap (Syria bounded, full zoom/pan) */}
      <div className="syria-osm-frame">
        <div ref={mapElRef} className="syria-leaflet-container" aria-label="خريطة OpenStreetMap لسوريا" />

        {selectedUser && (
          <div className="syria-selected-card" role="status">
            <div>
              <strong>{`${selectedUser.firstName} ${selectedUser.lastName}`.trim()}</strong>
              <small>
                {selectedUser.zoneNameAr} •{" "}
                {selectedUser.online
                  ? "متصل الآن"
                  : `آخر ظهور: ${formatRelativeTime(selectedUser.lastSeenAt, serverTime)}`}
              </small>
            </div>
            <button type="button" className="sheet-close" onClick={() => setSelectedUserId(null)}>
              ✕
            </button>
          </div>
        )}
      </div>

      {/* Users Directory List */}
      <div className="syria-users-list">
        <h3>
          المستخدمون ({filteredUsers.length})
          {selectedZoneId !== "all" && ` — ${SYRIA_ZONES.find((z) => z.id === selectedZoneId)?.nameAr ?? ""}`}
        </h3>
        {filteredUsers.length === 0 ? (
          <p className="muted">لا يوجد مستخدمون مسجلون في هذه المنطقة حتى الآن.</p>
        ) : (
          filteredUsers.map((u) => (
            <button
              type="button"
              key={u.id}
              className={`syria-user-row ${selectedUserId === u.id ? "selected" : ""}`}
              onClick={() => handleFocusUser(u)}
            >
              <span className={`syria-status-dot ${u.online ? "online" : "offline"}`} aria-hidden="true" />
              <div className="syria-user-info">
                <strong>{`${u.firstName} ${u.lastName}`.trim()}</strong>
                <small>{u.zoneNameAr}</small>
              </div>
              <span className="syria-user-time">
                {u.online ? "متصل الآن" : formatRelativeTime(u.lastSeenAt, serverTime)}
              </span>
            </button>
          ))
        )}
      </div>
    </div>
  );
}
