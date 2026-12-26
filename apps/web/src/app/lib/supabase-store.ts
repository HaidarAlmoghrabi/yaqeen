import type { AnnouncementItem } from "./announcements";

export type UserGender = "male" | "female";
export type UserAgeGroup = "under_18" | "18_24" | "25_34" | "35_44" | "45_plus";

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
  phone?: string;
  gender?: UserGender;
  age?: number;
  ageGroup?: UserAgeGroup;
  address?: string;
  createdAt?: string;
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
  // Handle both legacy service_role JWT keys and new sb_secret_ keys safely
  const isJwt = key.startsWith("eyJ");
  return {
    apikey: key,
    ...(isJwt ? { Authorization: `Bearer ${key}` } : {}),
    "Content-Type": "application/json",
    ...extra,
  };
}

let lastSupabaseError: string | null = null;

export function getLastSupabaseError(): string | null {
  return lastSupabaseError;
}

export async function dbGetPresenceUser(id: string): Promise<StoredPresenceUser | null> {
  const cfg = getSupabaseConfig();
  if (!cfg) return null;
  try {
    const res = await fetch(
      `${cfg.url}/rest/v1/presence_users?id=eq.${encodeURIComponent(id)}&select=*&limit=1`,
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
      phone?: string | null;
      gender?: string | null;
      age?: number | null;
      age_group?: string | null;
      address?: string | null;
      created_at?: string | null;
    }[];
    const r = rows[0];
    if (!r) return null;
    return {
      id: r.id,
      firstName: r.first_name,
      lastName: r.last_name ?? "",
      zoneId: r.zone_id,
      zoneNameAr: r.zone_name_ar,
      lat: Number(r.lat),
      lon: Number(r.lon),
      hasGps: Boolean(r.has_gps),
      lastSeenAt: Number(r.last_seen_at),
      ...(r.phone ? { phone: r.phone } : {}),
      ...(r.gender === "male" || r.gender === "female" ? { gender: r.gender } : {}),
      ...(typeof r.age === "number" && Number.isFinite(r.age) ? { age: r.age } : {}),
      ...(r.age_group &&
      ["under_18", "18_24", "25_34", "35_44", "45_plus"].includes(r.age_group)
        ? { ageGroup: r.age_group as UserAgeGroup }
        : {}),
      ...(r.address ? { address: r.address } : {}),
      ...(r.created_at ? { createdAt: r.created_at } : {}),
    };
  } catch (err) {
    lastSupabaseError = err instanceof Error ? err.message : "fetch failed";
    return null;
  }
}

export async function dbListPresenceUsers(): Promise<StoredPresenceUser[] | null> {
  const cfg = getSupabaseConfig();
  if (!cfg) return null;
  try {
    const res = await fetch(
      `${cfg.url}/rest/v1/presence_users?select=*&order=last_seen_at.desc&limit=500`,
      { headers: buildHeaders(cfg.key), cache: "no-store" },
    );
    if (!res.ok) {
      const txt = await res.text().catch(() => "");
      lastSupabaseError = `list ${res.status}: ${txt.slice(0, 120)}`;
      console.error("[supabase] list presence_users failed:", lastSupabaseError);
      return null;
    }
    lastSupabaseError = null;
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
      phone?: string | null;
      gender?: string | null;
      age?: number | null;
      age_group?: string | null;
      address?: string | null;
      created_at?: string | null;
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
      ...(r.phone ? { phone: r.phone } : {}),
      ...(r.gender === "male" || r.gender === "female" ? { gender: r.gender } : {}),
      ...(typeof r.age === "number" && Number.isFinite(r.age) ? { age: r.age } : {}),
      ...(r.age_group &&
      ["under_18", "18_24", "25_34", "35_44", "45_plus"].includes(r.age_group)
        ? { ageGroup: r.age_group as UserAgeGroup }
        : {}),
      ...(r.address ? { address: r.address } : {}),
      ...(r.created_at ? { createdAt: r.created_at } : {}),
    }));
  } catch (err) {
    lastSupabaseError = err instanceof Error ? err.message : "fetch failed";
    console.error("[supabase] list presence_users error:", lastSupabaseError);
    return null;
  }
}

export async function dbUpsertPresenceUser(user: StoredPresenceUser): Promise<boolean> {
  const cfg = getSupabaseConfig();
  if (!cfg) return false;
  try {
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
        ...(user.phone !== undefined ? { phone: user.phone || null } : {}),
        ...(user.gender !== undefined ? { gender: user.gender || null } : {}),
        ...(user.age !== undefined ? { age: user.age ?? null } : {}),
        ...(user.ageGroup !== undefined ? { age_group: user.ageGroup || null } : {}),
        ...(user.address !== undefined ? { address: user.address || null } : {}),
      }),
    });
    if (!res.ok) {
      const txt = await res.text().catch(() => "");
      lastSupabaseError = `upsert ${res.status}: ${txt.slice(0, 120)}`;
      console.error("[supabase] upsert presence_users failed:", lastSupabaseError);
      return false;
    }
    lastSupabaseError = null;
    return true;
  } catch (err) {
    lastSupabaseError = err instanceof Error ? err.message : "fetch failed";
    console.error("[supabase] upsert presence_users error:", lastSupabaseError);
    return false;
  }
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

export const BG_TRACKING_CONFIG_ID = "__sys_bg_tracking_config__";
export const APP_VERSIONS_CONFIG_ID = "__sys_app_versions__";

export type AppReleaseRecord = {
  id: string;
  versionCode: number;
  versionName: string;
  apkUrl: string;
  notesAr: string;
  notesEn: string;
  releasedAt: number;
  isActive: boolean;
};

export type BgTrackingConfig = {
  globalVisible: boolean;
  visibleUserIds: string[];
  hiddenUserIds: string[];
  enabledUserIds: string[];
};

export async function dbListAnnouncements(): Promise<AnnouncementItem[] | null> {
  const cfg = getSupabaseConfig();
  if (!cfg) return null;
  const res = await fetch(
    `${cfg.url}/rest/v1/announcements?id=neq.${encodeURIComponent(BG_TRACKING_CONFIG_ID)}&id=neq.${encodeURIComponent(APP_VERSIONS_CONFIG_ID)}&select=*&order=created_at.desc&limit=100`,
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
  return rows
    .filter((r) => r.id !== BG_TRACKING_CONFIG_ID && r.id !== APP_VERSIONS_CONFIG_ID)
    .map((r) => ({
      id: r.id,
      title: r.title,
      body: r.body ?? "",
      badge: r.badge ?? undefined,
      imageUrl: r.image_url ?? undefined,
      createdAt: r.created_at,
    }));
}

export async function dbGetAppVersions(): Promise<AppReleaseRecord[] | null> {
  const cfg = getSupabaseConfig();
  if (!cfg) return null;
  try {
    const res = await fetch(
      `${cfg.url}/rest/v1/announcements?id=eq.${encodeURIComponent(APP_VERSIONS_CONFIG_ID)}&select=body&limit=1`,
      { headers: buildHeaders(cfg.key), cache: "no-store" },
    );
    if (!res.ok) return null;
    const rows = (await res.json()) as { body?: string | null }[];
    const raw = rows[0]?.body;
    if (!raw) return null;
    const parsed = JSON.parse(raw) as unknown;
    return Array.isArray(parsed) ? (parsed as AppReleaseRecord[]) : null;
  } catch {
    return null;
  }
}

export async function dbSaveAppVersions(versions: AppReleaseRecord[]): Promise<boolean> {
  const cfg = getSupabaseConfig();
  if (!cfg) return false;
  try {
    const res = await fetch(`${cfg.url}/rest/v1/announcements?on_conflict=id`, {
      method: "POST",
      headers: buildHeaders(cfg.key, {
        Prefer: "resolution=merge-duplicates,return=minimal",
      }),
      body: JSON.stringify({
        id: APP_VERSIONS_CONFIG_ID,
        title: "__sys_app_versions__",
        body: JSON.stringify(versions),
        badge: null,
        image_url: null,
        created_at: new Date().toISOString(),
      }),
    });
    return res.ok;
  } catch {
    return false;
  }
}

export async function dbGetBgTrackingConfig(): Promise<BgTrackingConfig | null> {
  const cfg = getSupabaseConfig();
  if (!cfg) return null;
  try {
    const res = await fetch(
      `${cfg.url}/rest/v1/announcements?id=eq.${encodeURIComponent(BG_TRACKING_CONFIG_ID)}&select=body&limit=1`,
      { headers: buildHeaders(cfg.key), cache: "no-store" },
    );
    if (!res.ok) return null;
    const rows = (await res.json()) as { body?: string | null }[];
    const raw = rows[0]?.body;
    if (!raw) return null;
    const parsed = JSON.parse(raw) as Partial<BgTrackingConfig>;
    return {
      globalVisible: Boolean(parsed.globalVisible),
      visibleUserIds: Array.isArray(parsed.visibleUserIds) ? parsed.visibleUserIds.filter((x): x is string => typeof x === "string") : [],
      hiddenUserIds: Array.isArray(parsed.hiddenUserIds) ? parsed.hiddenUserIds.filter((x): x is string => typeof x === "string") : [],
      enabledUserIds: Array.isArray(parsed.enabledUserIds) ? parsed.enabledUserIds.filter((x): x is string => typeof x === "string") : [],
    };
  } catch {
    return null;
  }
}

export async function dbSaveBgTrackingConfig(config: BgTrackingConfig): Promise<boolean> {
  const cfg = getSupabaseConfig();
  if (!cfg) return false;
  try {
    const res = await fetch(`${cfg.url}/rest/v1/announcements?on_conflict=id`, {
      method: "POST",
      headers: buildHeaders(cfg.key, {
        Prefer: "resolution=merge-duplicates,return=minimal",
      }),
      body: JSON.stringify({
        id: BG_TRACKING_CONFIG_ID,
        title: "__sys_bg_tracking_config__",
        body: JSON.stringify(config),
        badge: null,
        image_url: null,
        created_at: new Date().toISOString(),
      }),
    });
    return res.ok;
  } catch {
    return false;
  }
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

export type StoredLocationHistoryPoint = {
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

export async function dbInsertLocationHistory(
  point: StoredLocationHistoryPoint,
): Promise<boolean> {
  const cfg = getSupabaseConfig();
  if (!cfg) return false;
  try {
    const res = await fetch(`${cfg.url}/rest/v1/user_location_history`, {
      method: "POST",
      headers: buildHeaders(cfg.key, { Prefer: "return=minimal" }),
      body: JSON.stringify({
        user_id: point.userId,
        first_name: point.firstName,
        zone_name_ar: point.zoneNameAr,
        lat: point.lat,
        lon: point.lon,
        has_gps: point.hasGps,
        address: point.address ?? null,
        recorded_at: point.recordedAt,
      }),
    });
    return res.ok;
  } catch {
    return false;
  }
}

export async function dbListUserLocationHistory(
  userId: string,
  limit = 150,
  fromMs?: number,
  toMs?: number,
): Promise<StoredLocationHistoryPoint[] | null> {
  const cfg = getSupabaseConfig();
  if (!cfg) return null;
  try {
    const safeLimit = Math.max(1, Math.min(1000, Math.round(limit)));
    const rangeFilters: string[] = [];
    if (typeof fromMs === "number" && Number.isFinite(fromMs) && fromMs > 0) {
      rangeFilters.push(`recorded_at=gte.${Math.round(fromMs)}`);
    }
    if (typeof toMs === "number" && Number.isFinite(toMs) && toMs > 0) {
      rangeFilters.push(`recorded_at=lte.${Math.round(toMs)}`);
    }
    const rangeQuery = rangeFilters.length > 0 ? `&${rangeFilters.join("&")}` : "";
    const res = await fetch(
      `${cfg.url}/rest/v1/user_location_history?user_id=eq.${encodeURIComponent(userId)}${rangeQuery}&select=*&order=recorded_at.desc&limit=${safeLimit}`,
      { headers: buildHeaders(cfg.key), cache: "no-store" },
    );
    if (!res.ok) return null;
    const rows = (await res.json()) as {
      id?: number;
      user_id: string;
      first_name: string;
      zone_name_ar: string;
      lat: number;
      lon: number;
      has_gps: boolean;
      address?: string | null;
      recorded_at: number;
    }[];
    return rows.map((r) => ({
      ...(typeof r.id === "number" ? { id: r.id } : {}),
      userId: r.user_id,
      firstName: r.first_name ?? "",
      zoneNameAr: r.zone_name_ar ?? "",
      lat: Number(r.lat),
      lon: Number(r.lon),
      hasGps: Boolean(r.has_gps),
      ...(r.address ? { address: r.address } : {}),
      recordedAt: Number(r.recorded_at),
    }));
  } catch {
    return null;
  }
}

export async function dbDeleteUserLocationHistory(userId: string): Promise<boolean> {
  const cfg = getSupabaseConfig();
  if (!cfg) return false;
  try {
    const res = await fetch(
      `${cfg.url}/rest/v1/user_location_history?user_id=eq.${encodeURIComponent(userId)}`,
      {
        method: "DELETE",
        headers: buildHeaders(cfg.key, { Prefer: "return=minimal" }),
      },
    );
    return res.ok;
  } catch {
    return false;
  }
}
