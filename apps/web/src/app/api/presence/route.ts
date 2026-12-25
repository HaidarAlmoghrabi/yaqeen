import { mkdir, readFile, writeFile } from "node:fs/promises";
import { dirname, join } from "node:path";
import { timingSafeEqual } from "node:crypto";
import { NextResponse, type NextRequest } from "next/server";
import { SYRIA_ZONES, getSyriaZoneById, isInsideSyriaBounds } from "../../lib/syria-zones";
import {
  dbDeletePresenceUser,
  dbDeleteUserLocationHistory,
  dbGetBgTrackingConfig,
  dbGetPresenceUser,
  dbInsertLocationHistory,
  dbListPresenceUsers,
  dbListUserLocationHistory,
  dbSaveBgTrackingConfig,
  dbUpsertPresenceUser,
  getLastSupabaseError,
  isSupabaseConfigured,
  type BgTrackingConfig,
  type StoredLocationHistoryPoint,
  type UserAgeGroup,
  type UserGender,
} from "../../lib/supabase-store";

export const dynamic = "force-dynamic";

export type PresenceUser = {
  id: string;
  firstName: string;
  lastName: string;
  zoneId: string;
  zoneNameAr: string;
  lat: number;
  lon: number;
  accuracy?: number;
  hasGps?: boolean;
  lastSeenAt: number;
  phone?: string;
  gender?: UserGender;
  age?: number;
  ageGroup?: UserAgeGroup;
  address?: string;
  createdAt?: string;
};

const VALID_AGE_GROUPS = new Set<string>(["under_18", "18_24", "25_34", "35_44", "45_plus"]);

const DATA_FILE = join(process.cwd(), "data", "presence.json");
const BG_CONFIG_FILE = join(process.cwd(), "data", "bg-tracking-config.json");
const ONLINE_WINDOW_MS = 2 * 60_000; // <= 2 minutes: green (online)
const RECENT_WINDOW_MS = 24 * 60 * 60_000; // <= 24 hours: yellow (recent); > 24h: red (inactive)
const MAX_USERS = 500;

function computePresenceStatus(lastSeenAt: number, now: number): "online" | "recent" | "inactive" {
  const diff = now - lastSeenAt;
  if (diff <= ONLINE_WINDOW_MS) return "online";
  if (diff <= RECENT_WINDOW_MS) return "recent";
  return "inactive";
}
const failedAuthMap = new Map<string, { count: number; resetAt: number }>();

function getClientIp(request: NextRequest): string {
  return request.headers.get("x-forwarded-for")?.split(",")[0]?.trim() || "unknown";
}

function isRateLimited(ip: string): boolean {
  const now = Date.now();
  const entry = failedAuthMap.get(ip);
  if (!entry) return false;
  if (now > entry.resetAt) {
    failedAuthMap.delete(ip);
    return false;
  }
  return entry.count >= 8;
}

function recordAuthFailure(ip: string): void {
  const now = Date.now();
  const entry = failedAuthMap.get(ip);
  if (!entry || now > entry.resetAt) {
    failedAuthMap.set(ip, { count: 1, resetAt: now + 15 * 60_000 });
  } else {
    entry.count += 1;
  }
}

let memoryCache: Map<string, PresenceUser> | null = null;
const memoryHistoryCache = new Map<string, StoredLocationHistoryPoint[]>();
const geocodeCache = new Map<string, string>();
const HISTORY_MAX_PER_USER = 500;
const HISTORY_MIN_TIME_GAP_MS = 30 * 60_000; // record again if >= 30 mins passed (new session/open)
const HISTORY_MIN_MOVE_METERS = 120; // or actually moved >= 120m (prevents indoor GPS jitter spam)
const BG_HISTORY_MIN_TIME_GAP_MS = 30_000; // 30s when background tracking is active
const BG_HISTORY_MIN_MOVE_METERS = 25; // 25m movement when background tracking is active
const BG_HISTORY_HEARTBEAT_GAP_MS = 5 * 60_000; // or 5 mins stationary heartbeat in bg mode

let bgConfigCache: BgTrackingConfig | null = null;

async function loadBgTrackingConfig(): Promise<BgTrackingConfig> {
  if (bgConfigCache) return bgConfigCache;
  if (isSupabaseConfigured()) {
    const dbCfg = await dbGetBgTrackingConfig();
    if (dbCfg) {
      bgConfigCache = dbCfg;
      return dbCfg;
    }
  }
  try {
    const raw = await readFile(BG_CONFIG_FILE, "utf8");
    const parsed = JSON.parse(raw) as Partial<BgTrackingConfig>;
    const cfg: BgTrackingConfig = {
      globalVisible: Boolean(parsed.globalVisible),
      visibleUserIds: Array.isArray(parsed.visibleUserIds) ? parsed.visibleUserIds : [],
      hiddenUserIds: Array.isArray(parsed.hiddenUserIds) ? parsed.hiddenUserIds : [],
      enabledUserIds: Array.isArray(parsed.enabledUserIds) ? parsed.enabledUserIds : [],
    };
    bgConfigCache = cfg;
    return cfg;
  } catch {
    const fallback: BgTrackingConfig = {
      globalVisible: false,
      visibleUserIds: [],
      hiddenUserIds: [],
      enabledUserIds: [],
    };
    bgConfigCache = fallback;
    return fallback;
  }
}

async function saveBgTrackingConfig(cfg: BgTrackingConfig): Promise<void> {
  bgConfigCache = cfg;
  try {
    await mkdir(dirname(BG_CONFIG_FILE), { recursive: true });
    await writeFile(BG_CONFIG_FILE, JSON.stringify(cfg, null, 2), "utf8");
  } catch {
    // Ignore read-only fs
  }
  if (isSupabaseConfigured()) {
    await dbSaveBgTrackingConfig(cfg);
  }
}

function isBgTrackingVisibleForUser(cfg: BgTrackingConfig, userId: string): boolean {
  if (!userId) return cfg.globalVisible;
  if (cfg.globalVisible) {
    return !cfg.hiddenUserIds.includes(userId);
  }
  return cfg.visibleUserIds.includes(userId);
}

function approxDistanceMeters(aLat: number, aLon: number, bLat: number, bLon: number): number {
  const dLat = (bLat - aLat) * 111_320;
  const dLon = (bLon - aLon) * 111_320 * Math.cos((aLat * Math.PI) / 180);
  return Math.hypot(dLat, dLon);
}

async function reverseGeocodeArabic(lat: number, lon: number): Promise<string | undefined> {
  const cacheKey = `${lat.toFixed(4)},${lon.toFixed(4)}`;
  const cached = geocodeCache.get(cacheKey);
  if (cached) return cached;
  try {
    const url = `https://nominatim.openstreetmap.org/reverse?format=jsonv2&lat=${lat.toFixed(6)}&lon=${lon.toFixed(6)}&zoom=18&addressdetails=1&accept-language=ar`;
    const res = await fetch(url, {
      headers: {
        "User-Agent": "YaqeenApp/2.3.7 (https://yaqeen-44xu.onrender.com)",
      },
      signal: AbortSignal.timeout(3_500),
      cache: "no-store",
    });
    if (!res.ok) return undefined;
    const data = (await res.json()) as {
      display_name?: string;
      address?: Record<string, string | undefined>;
    };
    const addr = data.address;
    let formatted = "";
    if (addr) {
      const parts: string[] = [];
      const neighbourhood = addr.neighbourhood || addr.quarter || addr.suburb || addr.city_district;
      const city = addr.city || addr.town || addr.village || addr.county;
      const road = addr.road || addr.pedestrian || addr.residential || addr.footway;
      const landmark = addr.amenity || addr.building || addr.shop || addr.mosque;
      if (neighbourhood) parts.push(neighbourhood);
      if (city && !parts.includes(city)) parts.push(city);
      if (road && !parts.includes(road)) parts.push(road);
      if (landmark && !parts.includes(landmark)) parts.push(landmark);
      formatted = parts.join("، ");
    }
    if (!formatted && typeof data.display_name === "string") {
      formatted = data.display_name
        .split(",")
        .slice(0, 4)
        .map((s) => s.trim())
        .filter(Boolean)
        .join("، ");
    }
    const finalText = formatted.trim().slice(0, 200);
    if (finalText) {
      if (geocodeCache.size > 500) {
        const firstKey = geocodeCache.keys().next().value;
        if (firstKey) geocodeCache.delete(firstKey);
      }
      geocodeCache.set(cacheKey, finalText);
      return finalText;
    }
  } catch {
    // Ignore geocoding timeouts/errors so heartbeat never fails
  }
  return undefined;
}

function getAdminSecret(): string {
  return (process.env.ADMIN_ADS_PASSWORD ?? "yaqeen2026").trim();
}

function verifyPasswordValue(provided: string): boolean {
  const secret = getAdminSecret();
  if (!provided || !secret) return false;
  const a = Buffer.from(provided.trim(), "utf8");
  const b = Buffer.from(secret, "utf8");
  if (a.length !== b.length) return false;
  return timingSafeEqual(a, b);
}

async function loadUsers(): Promise<Map<string, PresenceUser>> {
  if (memoryCache) return memoryCache;
  const map = new Map<string, PresenceUser>();
  try {
    const raw = await readFile(DATA_FILE, "utf8");
    const parsed = JSON.parse(raw) as unknown;
    if (Array.isArray(parsed)) {
      for (const item of parsed) {
        if (
          item &&
          typeof item === "object" &&
          typeof (item as PresenceUser).id === "string" &&
          typeof (item as PresenceUser).firstName === "string"
        ) {
          const u = item as PresenceUser;
          map.set(u.id, u);
        }
      }
    }
  } catch {
    // First run before any presence records exist.
  }
  memoryCache = map;
  return map;
}

async function persistUsers(map: Map<string, PresenceUser>): Promise<void> {
  try {
    const list = Array.from(map.values())
      .sort((a, b) => b.lastSeenAt - a.lastSeenAt)
      .slice(0, MAX_USERS);
    await mkdir(dirname(DATA_FILE), { recursive: true });
    await writeFile(DATA_FILE, JSON.stringify(list, null, 2), "utf8");
  } catch {
    // Ignore read-only filesystem errors; in-memory map still works.
  }
}

function isValidGlobalCoords(lat: unknown, lon: unknown): boolean {
  return (
    typeof lat === "number" &&
    typeof lon === "number" &&
    Number.isFinite(lat) &&
    Number.isFinite(lon) &&
    lat >= -90 &&
    lat <= 90 &&
    lon >= -180 &&
    lon <= 180
  );
}

function findNearestSyriaZone(lat: number, lon: number) {
  let best = SYRIA_ZONES[0];
  let bestDist = Infinity;
  for (const z of SYRIA_ZONES) {
    const dLat = lat - z.lat;
    const dLon = lon - z.lon;
    const d = dLat * dLat + dLon * dLon;
    if (d < bestDist) {
      bestDist = d;
      best = z;
    }
  }
  return best;
}

export async function GET(request: NextRequest) {
  const userId = request.nextUrl.searchParams.get("userId")?.trim() ?? "";
  const cfg = await loadBgTrackingConfig();
  return NextResponse.json(
    {
      bgTrackingVisible: isBgTrackingVisibleForUser(cfg, userId),
      bgTrackingEnabled: Boolean(userId && cfg.enabledUserIds.includes(userId)),
    },
    { headers: { "Cache-Control": "no-store" } },
  );
}

export async function POST(request: NextRequest) {
  let body: {
    action?: string;
    password?: string;
    id?: string;
    userId?: string;
    mode?: string;
    visible?: boolean;
    enabled?: boolean;
    isBgTracking?: boolean;
    fromMs?: number;
    toMs?: number;
    limit?: number;
    order?: string;
    isProfileEdit?: boolean;
    firstName?: string;
    lastName?: string;
    zoneId?: string;
    lat?: number;
    lon?: number;
    accuracy?: number;
    hasGps?: boolean;
    phone?: string;
    gender?: string;
    age?: number;
    ageGroup?: string;
    address?: string;
  };
  try {
    body = (await request.json()) as typeof body;
  } catch {
    return NextResponse.json({ error: "بيانات غير صالحة" }, { status: 400 });
  }

  const users = await loadUsers();
  const ip = getClientIp(request);

  // Admin action: list all users + online status for Syria live map
  if (body.action === "list") {
    if (isRateLimited(ip)) {
      return NextResponse.json({ error: "محاولات كثيرة، يرجى الانتظار 15 دقيقة" }, { status: 429 });
    }
    if (!verifyPasswordValue(body.password ?? "")) {
      recordAuthFailure(ip);
      return NextResponse.json({ error: "كلمة مرور الإدارة غير صحيحة" }, { status: 401 });
    }
    failedAuthMap.delete(ip);
    const now = Date.now();
    const dbItems = isSupabaseConfigured() ? await dbListPresenceUsers() : null;
    const sourceList = dbItems ?? Array.from(users.values()).sort((a, b) => b.lastSeenAt - a.lastSeenAt);
    const items = sourceList.map((u) => {
      const status = computePresenceStatus(u.lastSeenAt, now);
      return {
        ...u,
        status,
        online: status === "online",
      };
    });
    const onlineCount = items.filter((i) => i.status === "online").length;
    const recentCount = items.filter((i) => i.status === "recent").length;
    const inactiveCount = items.filter((i) => i.status === "inactive").length;
    return NextResponse.json(
      {
        items,
        totalCount: items.length,
        onlineCount,
        recentCount,
        inactiveCount,
        serverTime: now,
        persistent: dbItems !== null,
        dbError: getLastSupabaseError(),
      },
      { headers: { "Cache-Control": "no-store" } },
    );
  }

  // Admin action: fetch full location history for a single user
  if (body.action === "history") {
    if (isRateLimited(ip)) {
      return NextResponse.json({ error: "محاولات كثيرة، يرجى الانتظار 15 دقيقة" }, { status: 429 });
    }
    if (!verifyPasswordValue(body.password ?? "")) {
      recordAuthFailure(ip);
      return NextResponse.json({ error: "كلمة مرور الإدارة غير صحيحة" }, { status: 401 });
    }
    failedAuthMap.delete(ip);
    const targetId = (body.id ?? "").trim();
    if (!targetId) {
      return NextResponse.json({ error: "معرّف المستخدم مفقود" }, { status: 400 });
    }
    const fromMs =
      typeof body.fromMs === "number" && Number.isFinite(body.fromMs) && body.fromMs > 0
        ? body.fromMs
        : undefined;
    const toMs =
      typeof body.toMs === "number" && Number.isFinite(body.toMs) && body.toMs > 0
        ? body.toMs
        : undefined;
    const requestedLimit =
      typeof body.limit === "number" && Number.isFinite(body.limit)
        ? Math.max(1, Math.min(1000, Math.round(body.limit)))
        : 150;
    const dbHistory = isSupabaseConfigured()
      ? await dbListUserLocationHistory(targetId, requestedLimit, fromMs, toMs)
      : null;
    const memHistoryRaw = memoryHistoryCache.get(targetId) ?? [];
    const memHistory = memHistoryRaw.filter((p) => {
      if (fromMs !== undefined && p.recordedAt < fromMs) return false;
      if (toMs !== undefined && p.recordedAt > toMs) return false;
      return true;
    });
    let items: StoredLocationHistoryPoint[] =
      dbHistory && dbHistory.length > 0 ? dbHistory : memHistory;

    // Fallback: if no history rows exist yet and no custom range filter was set, return current saved location
    if (items.length === 0 && fromMs === undefined && toMs === undefined) {
      const currentMem = users.get(targetId);
      const current =
        currentMem ?? (isSupabaseConfigured() ? await dbGetPresenceUser(targetId) : null);
      if (current) {
        items = [
          {
            userId: current.id,
            firstName: current.firstName,
            zoneNameAr: current.zoneNameAr,
            lat: current.lat,
            lon: current.lon,
            hasGps: Boolean(current.hasGps),
            ...(current.address ? { address: current.address } : {}),
            recordedAt: current.lastSeenAt,
          },
        ];
      }
    }

    if (body.order === "asc") {
      items = [...items].sort((a, b) => a.recordedAt - b.recordedAt);
    }

    return NextResponse.json(
      { items, totalCount: items.length, serverTime: Date.now() },
      { headers: { "Cache-Control": "no-store" } },
    );
  }

  // User action: toggle background tracking ON/OFF for themselves
  if (body.action === "bg_config_set_user") {
    const userId = (body.id ?? "").trim().slice(0, 80);
    if (!userId) {
      return NextResponse.json({ error: "معرّف المستخدم مفقود" }, { status: 400 });
    }
    const cfg = await loadBgTrackingConfig();
    const enabled = Boolean(body.enabled);
    const nextEnabled = enabled
      ? Array.from(new Set([...cfg.enabledUserIds, userId]))
      : cfg.enabledUserIds.filter((x) => x !== userId);
    const nextCfg: BgTrackingConfig = { ...cfg, enabledUserIds: nextEnabled };
    await saveBgTrackingConfig(nextCfg);
    return NextResponse.json(
      {
        ok: true,
        bgTrackingVisible: isBgTrackingVisibleForUser(nextCfg, userId),
        bgTrackingEnabled: enabled,
      },
      { headers: { "Cache-Control": "no-store" } },
    );
  }

  // Admin action: read background tracking visibility config
  if (body.action === "bg_config_admin_get") {
    if (isRateLimited(ip)) {
      return NextResponse.json({ error: "محاولات كثيرة، يرجى الانتظار 15 دقيقة" }, { status: 429 });
    }
    if (!verifyPasswordValue(body.password ?? "")) {
      recordAuthFailure(ip);
      return NextResponse.json({ error: "كلمة مرور الإدارة غير صحيحة" }, { status: 401 });
    }
    failedAuthMap.delete(ip);
    const cfg = await loadBgTrackingConfig();
    return NextResponse.json({ ok: true, config: cfg }, { headers: { "Cache-Control": "no-store" } });
  }

  // Admin action: show/hide background tracking button globally or per user
  if (body.action === "bg_config_admin") {
    if (isRateLimited(ip)) {
      return NextResponse.json({ error: "محاولات كثيرة، يرجى الانتظار 15 دقيقة" }, { status: 429 });
    }
    if (!verifyPasswordValue(body.password ?? "")) {
      recordAuthFailure(ip);
      return NextResponse.json({ error: "كلمة مرور الإدارة غير صحيحة" }, { status: 401 });
    }
    failedAuthMap.delete(ip);
    const cfg = await loadBgTrackingConfig();
    const visible = Boolean(body.visible);
    let nextCfg = cfg;
    if (body.mode === "global") {
      nextCfg = {
        ...cfg,
        globalVisible: visible,
        // Clear per-user overrides when admin switches global mode so it applies cleanly
        visibleUserIds: visible ? cfg.visibleUserIds : [],
        hiddenUserIds: visible ? [] : cfg.hiddenUserIds,
      };
    } else if (body.mode === "user") {
      const targetId = (body.userId ?? body.id ?? "").trim();
      if (!targetId) {
        return NextResponse.json({ error: "معرّف المستخدم مفقود" }, { status: 400 });
      }
      if (cfg.globalVisible) {
        nextCfg = {
          ...cfg,
          hiddenUserIds: visible
            ? cfg.hiddenUserIds.filter((x) => x !== targetId)
            : Array.from(new Set([...cfg.hiddenUserIds, targetId])),
        };
      } else {
        nextCfg = {
          ...cfg,
          visibleUserIds: visible
            ? Array.from(new Set([...cfg.visibleUserIds, targetId]))
            : cfg.visibleUserIds.filter((x) => x !== targetId),
        };
      }
    }
    await saveBgTrackingConfig(nextCfg);
    return NextResponse.json({ ok: true, config: nextCfg }, { headers: { "Cache-Control": "no-store" } });
  }

  // Admin action: rename a user directly from the dashboard (preserves GPS/history/profile)
  if (body.action === "rename") {
    if (isRateLimited(ip)) {
      return NextResponse.json({ error: "محاولات كثيرة، يرجى الانتظار 15 دقيقة" }, { status: 429 });
    }
    if (!verifyPasswordValue(body.password ?? "")) {
      recordAuthFailure(ip);
      return NextResponse.json({ error: "كلمة مرور الإدارة غير صحيحة" }, { status: 401 });
    }
    failedAuthMap.delete(ip);
    const targetId = (body.id ?? "").trim();
    const newFirst = (body.firstName ?? "").trim().slice(0, 60);
    const newLast = (body.lastName ?? "").trim().slice(0, 40);
    if (!targetId || !newFirst) {
      return NextResponse.json({ error: "يرجى إدخال الاسم الأول" }, { status: 400 });
    }
    const currentMem = users.get(targetId);
    const current =
      currentMem ?? (isSupabaseConfigured() ? await dbGetPresenceUser(targetId) : null);
    if (current) {
      const updated: PresenceUser = {
        ...current,
        firstName: newFirst,
        lastName: newLast,
      };
      users.set(targetId, updated);
      void persistUsers(users);
      if (isSupabaseConfigured()) {
        await dbUpsertPresenceUser({ ...updated, hasGps: Boolean(updated.hasGps) });
      }
    }
    const now = Date.now();
    const dbItems = isSupabaseConfigured() ? await dbListPresenceUsers() : null;
    const sourceList = dbItems ?? Array.from(users.values()).sort((a, b) => b.lastSeenAt - a.lastSeenAt);
    const items = sourceList.map((u) => {
      const status = computePresenceStatus(u.lastSeenAt, now);
      return { ...u, status, online: status === "online" };
    });
    return NextResponse.json(
      { ok: true, items, totalCount: items.length, serverTime: now },
      { headers: { "Cache-Control": "no-store" } },
    );
  }

  // Admin action: delete a user from the Syria live map
  if (body.action === "delete") {
    if (isRateLimited(ip)) {
      return NextResponse.json({ error: "محاولات كثيرة، يرجى الانتظار 15 دقيقة" }, { status: 429 });
    }
    if (!verifyPasswordValue(body.password ?? "")) {
      recordAuthFailure(ip);
      return NextResponse.json({ error: "كلمة مرور الإدارة غير صحيحة" }, { status: 401 });
    }
    failedAuthMap.delete(ip);
    const targetId = (body.id ?? "").trim();
    if (!targetId) {
      return NextResponse.json({ error: "معرّف المستخدم مفقود" }, { status: 400 });
    }
    users.delete(targetId);
    memoryHistoryCache.delete(targetId);
    void persistUsers(users);
    if (isSupabaseConfigured()) {
      await dbDeletePresenceUser(targetId);
      void dbDeleteUserLocationHistory(targetId);
    }
    const now = Date.now();
    const dbItems = isSupabaseConfigured() ? await dbListPresenceUsers() : null;
    const sourceList = dbItems ?? Array.from(users.values()).sort((a, b) => b.lastSeenAt - a.lastSeenAt);
    const items = sourceList.map((u) => {
      const status = computePresenceStatus(u.lastSeenAt, now);
      return {
        ...u,
        status,
        online: status === "online",
      };
    });
    return NextResponse.json(
      {
        ok: true,
        items,
        totalCount: items.length,
        onlineCount: items.filter((i) => i.status === "online").length,
        recentCount: items.filter((i) => i.status === "recent").length,
        inactiveCount: items.filter((i) => i.status === "inactive").length,
        serverTime: now,
      },
      { headers: { "Cache-Control": "no-store" } },
    );
  }

  // Public user registration / live heartbeat
  const id = (body.id ?? "").trim().slice(0, 64);
  const firstName = (body.firstName ?? "").trim().slice(0, 60);
  const lastName = (body.lastName ?? "").trim().slice(0, 40);
  if (!id || !firstName) {
    return NextResponse.json({ error: "يرجى إدخال الاسم" }, { status: 400 });
  }

  let zone = getSyriaZoneById(body.zoneId);
  let lat = zone.lat;
  let lon = zone.lon;
  let accuracy: number | undefined;
  let hasGps = false;

  const existingMem = users.get(id);
  const existing =
    existingMem && existingMem.hasGps
      ? existingMem
      : isSupabaseConfigured()
        ? await dbGetPresenceUser(id)
        : null;
  const hasValidExistingGps = Boolean(
    existing && existing.hasGps && isValidGlobalCoords(existing.lat, existing.lon),
  );

  const incomingAccuracy =
    typeof body.accuracy === "number" && Number.isFinite(body.accuracy) && body.accuracy > 0
      ? Math.round(body.accuracy)
      : undefined;

  let outsideSyria = false;

  if (isValidGlobalCoords(body.lat, body.lon)) {
    // Do not let a very coarse reading (>1200m) overwrite a saved GPS location
    const isTooCoarseOverExisting =
      hasValidExistingGps && incomingAccuracy !== undefined && incomingAccuracy > 1200;
    if (isTooCoarseOverExisting && existing) {
      lat = existing.lat;
      lon = existing.lon;
      accuracy = existingMem?.accuracy;
      hasGps = true;
    } else {
      lat = body.lat as number;
      lon = body.lon as number;
      accuracy = incomingAccuracy;
      hasGps = true;
    }
    if (isInsideSyriaBounds(lat, lon)) {
      zone = findNearestSyriaZone(lat, lon);
    } else {
      outsideSyria = true;
    }
  } else if (hasValidExistingGps && existing) {
    // Preserve previously saved real GPS coordinates instead of overwriting with city center
    lat = existing.lat;
    lon = existing.lon;
    accuracy = existingMem?.accuracy;
    hasGps = true;
    if (isInsideSyriaBounds(lat, lon)) {
      zone = findNearestSyriaZone(lat, lon);
    } else {
      outsideSyria = true;
    }
  }

  // If real GPS is missing (e.g. iPhone user declined or GPS off), place at default city center
  // with hasGps=false so the admin sees them clearly marked as "No GPS permission" on the map.

  // Preserve optional demographic fields if heartbeat doesn't resend them
  const rawPhone = typeof body.phone === "string" ? body.phone.trim().slice(0, 32) : "";
  const phone = rawPhone || existingMem?.phone || existing?.phone || undefined;
  const rawGender = body.gender === "male" || body.gender === "female" ? body.gender : undefined;
  const gender = rawGender ?? existingMem?.gender ?? existing?.gender;
  const rawAge =
    typeof body.age === "number" && Number.isFinite(body.age) && body.age >= 5 && body.age <= 100
      ? Math.round(body.age)
      : undefined;
  const age = rawAge ?? existingMem?.age ?? existing?.age;
  const rawAgeGroup =
    typeof body.ageGroup === "string" && VALID_AGE_GROUPS.has(body.ageGroup)
      ? (body.ageGroup as UserAgeGroup)
      : undefined;
  const ageGroup = rawAgeGroup ?? existingMem?.ageGroup ?? existing?.ageGroup;
  const rawAddress = typeof body.address === "string" ? body.address.trim().slice(0, 200) : "";
  let address =
    rawAddress ||
    existingMem?.address ||
    existing?.address ||
    (!hasGps ? "⚠️ لم يسمح بتفعيل الـ GPS (موقع افتراضي)" : undefined);

  // Automatically resolve Arabic street/neighbourhood/landmark from real GPS coordinates
  if (hasGps && !rawAddress) {
    const movedFromExisting =
      !existing ||
      !existing.address ||
      approxDistanceMeters(existing.lat, existing.lon, lat, lon) >= 25;
    if (movedFromExisting) {
      const autoAddress = await reverseGeocodeArabic(lat, lon);
      if (autoAddress) {
        address = autoAddress;
      }
    }
  }

  const resolvedZoneId = outsideSyria ? "international" : zone.id;
  const resolvedZoneNameAr = outsideSyria
    ? address?.split("،").slice(-1)[0]?.trim() || "دولي / خارج سوريا"
    : zone.nameAr;

  // Preserve admin-edited name from Supabase unless the user explicitly saved their profile form
  const effectiveFirstName =
    existing?.firstName && !body.isProfileEdit ? existing.firstName : firstName;
  const effectiveLastName =
    existing?.firstName && !body.isProfileEdit ? existing.lastName : lastName;

  const record: PresenceUser = {
    id,
    firstName: effectiveFirstName,
    lastName: effectiveLastName,
    zoneId: resolvedZoneId,
    zoneNameAr: resolvedZoneNameAr,
    lat,
    lon,
    ...(accuracy !== undefined ? { accuracy } : {}),
    hasGps,
    lastSeenAt: Date.now(),
    ...(phone ? { phone } : {}),
    ...(gender ? { gender } : {}),
    ...(age !== undefined ? { age } : {}),
    ...(ageGroup ? { ageGroup } : {}),
    ...(address ? { address } : {}),
  };

  users.set(id, record);
  if (users.size > MAX_USERS) {
    const oldestKey = Array.from(users.values()).sort((a, b) => a.lastSeenAt - b.lastSeenAt)[0]?.id;
    if (oldestKey) users.delete(oldestKey);
  }

  void persistUsers(users);
  if (isSupabaseConfigured()) {
    await dbUpsertPresenceUser({ ...record, hasGps });
  }

  const bgCfg = await loadBgTrackingConfig();
  const isBgMode = Boolean(body.isBgTracking || bgCfg.enabledUserIds.includes(id));

  // Append a history point when user opens the app, moves, or is in active background tracking mode
  const prevHistory = memoryHistoryCache.get(id) ?? [];
  const latestPoint = prevHistory[0];
  const distMoved = latestPoint
    ? approxDistanceMeters(latestPoint.lat, latestPoint.lon, record.lat, record.lon)
    : Infinity;
  const elapsedMs = latestPoint ? record.lastSeenAt - latestPoint.recordedAt : Infinity;

  const shouldRecordPoint =
    !latestPoint ||
    (isBgMode
      ? (elapsedMs >= BG_HISTORY_MIN_TIME_GAP_MS && distMoved >= BG_HISTORY_MIN_MOVE_METERS) ||
        elapsedMs >= BG_HISTORY_HEARTBEAT_GAP_MS
      : elapsedMs >= HISTORY_MIN_TIME_GAP_MS || distMoved >= HISTORY_MIN_MOVE_METERS) ||
    (Boolean(record.address) && record.address !== latestPoint.address);

  if (shouldRecordPoint) {
    const point: StoredLocationHistoryPoint = {
      userId: record.id,
      firstName: record.firstName,
      zoneNameAr: record.zoneNameAr,
      lat: record.lat,
      lon: record.lon,
      hasGps,
      ...(record.address ? { address: record.address } : {}),
      recordedAt: record.lastSeenAt,
    };
    const nextHistory = [point, ...prevHistory].slice(0, HISTORY_MAX_PER_USER);
    memoryHistoryCache.set(id, nextHistory);
    if (isSupabaseConfigured()) {
      void dbInsertLocationHistory(point);
    }
  }

  return NextResponse.json(
    {
      ok: true,
      profile: {
        firstName: record.firstName,
        lastName: record.lastName,
      },
      bgTrackingVisible: isBgTrackingVisibleForUser(bgCfg, id),
      bgTrackingEnabled: bgCfg.enabledUserIds.includes(id),
    },
    { headers: { "Cache-Control": "no-store" } },
  );
}
