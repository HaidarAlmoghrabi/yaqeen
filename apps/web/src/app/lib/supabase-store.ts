import type { AnnouncementItem } from "./announcements";

export type StoredPresenceUser = {
  id: string;
  firstName: string;
  lastName: string;
  zoneId: string;
  zoneNameAr: string;
  lat: number;
  lon: number;
  hasGps: boolean;
  lastSeenAt: number;
};

function getSupabaseConfig(): { url: string; key: string } | null {
  const url = process.env.SUPABASE_URL?.trim().replace(/\/+$/, "");
  const key = process.env.SUPABASE_SERVICE_ROLE_KEY?.trim();
  if (!url || !key) return null;
  return { url, key };
}

export function isSupabaseConfigured(): boolean {
  return getSupabaseConfig() !== null;
}

function buildHeaders(key: string, extra?: Record<string, string>): HeadersInit {
  return {
    apikey: key,
    Authorization: `Bearer ${key}`,
    "Content-Type": "application/json",
    ...extra,
  };
}

export async function dbListPresenceUsers(): Promise<StoredPresenceUser[] | null> {
  const cfg = getSupabaseConfig();
  if (!cfg) return null;
  const res = await fetch(
    `${cfg.url}/rest/v1/presence_users?select=*&order=last_seen_at.desc&limit=500`,
    { headers: buildHeaders(cfg.key), cache: "no-store" },
  );
  if (!res.ok) return null;
  const rows = (await res.json()) as {
    id: string;
    first_name: string;
    last_name: string;
    zone_id: string;
    zone_name_ar: string;
    lat: number;
    lon: number;
    has_gps: boolean;
    last_seen_at: number;
  }[];
  return rows.map((r) => ({
    id: r.id,
    firstName: r.first_name,
    lastName: r.last_name ?? "",
    zoneId: r.zone_id,
    zoneNameAr: r.zone_name_ar,
    lat: Number(r.lat),
    lon: Number(r.lon),
    hasGps: Boolean(r.has_gps),
    lastSeenAt: Number(r.last_seen_at),
  }));
}

export async function dbUpsertPresenceUser(user: StoredPresenceUser): Promise<boolean> {
  const cfg = getSupabaseConfig();
  if (!cfg) return false;
  const res = await fetch(`${cfg.url}/rest/v1/presence_users?on_conflict=id`, {
    method: "POST",
    headers: buildHeaders(cfg.key, {
      Prefer: "resolution=merge-duplicates,return=minimal",
    }),
    body: JSON.stringify({
      id: user.id,
      first_name: user.firstName,
      last_name: user.lastName,
      zone_id: user.zoneId,
      zone_name_ar: user.zoneNameAr,
      lat: user.lat,
      lon: user.lon,
      has_gps: user.hasGps,
      last_seen_at: user.lastSeenAt,
      updated_at: new Date(user.lastSeenAt).toISOString(),
    }),
  });
  return res.ok;
}

export async function dbDeletePresenceUser(id: string): Promise<boolean> {
  const cfg = getSupabaseConfig();
  if (!cfg) return false;
  const res = await fetch(
    `${cfg.url}/rest/v1/presence_users?id=eq.${encodeURIComponent(id)}`,
    {
      method: "DELETE",
      headers: buildHeaders(cfg.key, { Prefer: "return=minimal" }),
    },
  );
  return res.ok;
}

export async function dbListAnnouncements(): Promise<AnnouncementItem[] | null> {
  const cfg = getSupabaseConfig();
  if (!cfg) return null;
  const res = await fetch(
    `${cfg.url}/rest/v1/announcements?select=*&order=created_at.desc&limit=100`,
    { headers: buildHeaders(cfg.key), cache: "no-store" },
  );
  if (!res.ok) return null;
  const rows = (await res.json()) as {
    id: string;
    title: string;
    body: string;
    badge?: string | null;
    image_url?: string | null;
    created_at: string;
  }[];
  return rows.map((r) => ({
    id: r.id,
    title: r.title,
    body: r.body ?? "",
    badge: r.badge ?? undefined,
    imageUrl: r.image_url ?? undefined,
    createdAt: r.created_at,
  }));
}

export async function dbInsertAnnouncement(item: AnnouncementItem): Promise<boolean> {
  const cfg = getSupabaseConfig();
  if (!cfg) return false;
  const res = await fetch(`${cfg.url}/rest/v1/announcements`, {
    method: "POST",
    headers: buildHeaders(cfg.key, { Prefer: "return=minimal" }),
    body: JSON.stringify({
      id: item.id,
      title: item.title,
      body: item.body,
      badge: item.badge ?? null,
      image_url: item.imageUrl ?? null,
      created_at: item.createdAt,
    }),
  });
  return res.ok;
}

export async function dbDeleteAnnouncement(id: string): Promise<boolean> {
  const cfg = getSupabaseConfig();
  if (!cfg) return false;
  const res = await fetch(
    `${cfg.url}/rest/v1/announcements?id=eq.${encodeURIComponent(id)}`,
    {
      method: "DELETE",
      headers: buildHeaders(cfg.key, { Prefer: "return=minimal" }),
    },
  );
  return res.ok;
}

export type StoredRoutePoint = {
  userId: string;
  userName: string;
  lat: number;
  lon: number;
  recordedAt: number;
};

export async function dbInsertRoutePoint(point: StoredRoutePoint): Promise<boolean> {
  const cfg = getSupabaseConfig();
  if (!cfg) return false;
  const res = await fetch(`${cfg.url}/rest/v1/vehicle_route_points`, {
    method: "POST",
    headers: buildHeaders(cfg.key, { Prefer: "return=minimal" }),
    body: JSON.stringify({
      user_id: point.userId,
      user_name: point.userName,
      lat: point.lat,
      lon: point.lon,
      recorded_at: point.recordedAt,
    }),
  });
  return res.ok;
}

export async function dbQueryRoutePoints(
  userId: string,
  fromMs?: number,
  toMs?: number,
): Promise<StoredRoutePoint[] | null> {
  const cfg = getSupabaseConfig();
  if (!cfg) return null;
  const params = new URLSearchParams({
    select: "user_id,user_name,lat,lon,recorded_at",
    user_id: `eq.${userId}`,
    order: "recorded_at.asc",
    limit: "500",
  });
  if (typeof fromMs === "number" && Number.isFinite(fromMs)) {
    params.append("recorded_at", `gte.${Math.floor(fromMs)}`);
  }
  if (typeof toMs === "number" && Number.isFinite(toMs)) {
    params.append("recorded_at", `lte.${Math.floor(toMs)}`);
  }
  const res = await fetch(`${cfg.url}/rest/v1/vehicle_route_points?${params.toString()}`, {
    headers: buildHeaders(cfg.key),
    cache: "no-store",
  });
  if (!res.ok) return null;
  const rows = (await res.json()) as {
    user_id: string;
    user_name: string;
    lat: number;
    lon: number;
    recorded_at: number;
  }[];
  return rows.map((r) => ({
    userId: r.user_id,
    userName: r.user_name,
    lat: Number(r.lat),
    lon: Number(r.lon),
    recordedAt: Number(r.recorded_at),
  }));
}
