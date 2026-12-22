"use client";

import { useMemo, useState } from "react";
import { SYRIA_ZONES, projectSyriaPoint } from "../lib/syria-zones";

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

// Approximate Syria border polygon (lat, lon) strictly covering Syria
const SYRIA_BORDER_COORDS: [number, number][] = [
  [35.93, 35.91], [36.25, 36.12], [36.68, 36.65], [36.85, 37.25], [36.85, 38.05],
  [37.08, 39.25], [37.14, 40.38], [37.31, 41.32], [37.33, 42.35],
  [37.05, 42.36], [36.62, 41.88], [36.05, 41.28], [35.38, 41.19], [34.48, 40.98],
  [33.85, 39.85], [33.37, 38.79], [32.78, 37.65], [32.35, 36.83],
  [32.42, 36.32], [32.68, 35.72], [33.24, 35.78], [33.48, 36.02],
  [33.88, 36.12], [34.45, 36.52], [34.64, 36.01], [34.95, 35.88],
  [35.38, 35.94], [35.68, 35.76], [35.93, 35.91],
];

function hashOffset(id: string): { dx: number; dy: number } {
  let h = 0;
  for (let i = 0; i < id.length; i++) {
    h = (h * 31 + id.charCodeAt(i)) | 0;
  }
  const angle = ((Math.abs(h) % 360) * Math.PI) / 180;
  const radius = 4 + (Math.abs(h >> 4) % 14);
  return { dx: Math.cos(angle) * radius, dy: Math.sin(angle) * radius };
}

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

  const borderPath = useMemo(() => {
    return SYRIA_BORDER_COORDS.map(([lat, lon], idx) => {
      const pt = projectSyriaPoint(lat, lon);
      return `${idx === 0 ? "M" : "L"}${pt.x.toFixed(1)},${pt.y.toFixed(1)}`;
    }).join(" ") + " Z";
  }, []);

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

      {/* Zone Filter Chips (for future zone-targeted ads) */}
      <div className="syria-zone-chips" role="tablist" aria-label="تصفية حسب المحافظة">
        <button
          type="button"
          className={selectedZoneId === "all" ? "active" : ""}
          onClick={() => setSelectedZoneId("all")}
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
              onClick={() => setSelectedZoneId(z.id)}
            >
              {z.nameAr} {c ? `(${c.total})` : ""}
            </button>
          );
        })}
      </div>

      {/* Syria SVG Interactive Map */}
      <div className="syria-svg-frame">
        <svg viewBox="0 0 800 640" className="syria-svg" role="img" aria-label="خريطة سوريا لتتبع المستخدمين">
          <defs>
            <linearGradient id="syriaLand" x1="0" y1="0" x2="1" y2="1">
              <stop offset="0%" stopColor="#0f3d31" />
              <stop offset="100%" stopColor="#08241d" />
            </linearGradient>
            <radialGradient id="syriaOnlineGlow" cx="50%" cy="50%" r="50%">
              <stop offset="0%" stopColor="#10b981" stopOpacity="0.6" />
              <stop offset="100%" stopColor="#10b981" stopOpacity="0" />
            </radialGradient>
          </defs>

          {/* Subtle coordinate grid */}
          {[140, 260, 380, 500].map((y) => (
            <line key={`h-${y}`} x1="40" y1={y} x2="760" y2={y} stroke="rgba(226,194,117,0.06)" strokeWidth="1" />
          ))}
          {[160, 320, 480, 640].map((x) => (
            <line key={`v-${x}`} x1={x} y1="40" x2={x} y2="600" stroke="rgba(226,194,117,0.06)" strokeWidth="1" />
          ))}

          {/* Syria Country Outline */}
          <path
            d={borderPath}
            fill="url(#syriaLand)"
            stroke="#e2c275"
            strokeWidth="2.5"
            strokeLinejoin="round"
          />

          {/* Syrian Governorate Reference Markers */}
          {SYRIA_ZONES.map((z) => {
            const pt = projectSyriaPoint(z.lat, z.lon);
            const active = selectedZoneId === z.id;
            return (
              <g
                key={z.id}
                className="syria-zone-marker"
                onClick={() => setSelectedZoneId(active ? "all" : z.id)}
                style={{ cursor: "pointer" }}
              >
                <circle
                  cx={pt.x}
                  cy={pt.y}
                  r={active ? 6 : 3.5}
                  fill={active ? "#e2c275" : "rgba(226,194,117,0.45)"}
                />
                <text
                  x={pt.x}
                  y={pt.y + 18}
                  textAnchor="middle"
                  fill={active ? "#f6e7be" : "rgba(226,238,233,0.78)"}
                  fontSize="14"
                  fontWeight={active ? "800" : "600"}
                >
                  {z.nameAr}
                </text>
              </g>
            );
          })}

          {/* Live User Pins */}
          {filteredUsers.map((u) => {
            const pt = projectSyriaPoint(u.lat, u.lon);
            const offset = hashOffset(u.id);
            const cx = pt.x + offset.dx;
            const cy = pt.y + offset.dy;
            const isSelected = selectedUserId === u.id;
            return (
              <g
                key={u.id}
                onClick={() => setSelectedUserId(u.id)}
                style={{ cursor: "pointer" }}
              >
                {u.online && (
                  <circle cx={cx} cy={cy} r="22" fill="url(#syriaOnlineGlow)" className="syria-pin-pulse" />
                )}
                <circle
                  cx={cx}
                  cy={cy}
                  r={isSelected ? 10 : 7.5}
                  fill={u.online ? "#10b981" : "#f59e0b"}
                  stroke="#ffffff"
                  strokeWidth={isSelected ? 3 : 2}
                />
              </g>
            );
          })}
        </svg>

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
              onClick={() => setSelectedUserId(u.id)}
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
