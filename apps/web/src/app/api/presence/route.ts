import { mkdir, readFile, writeFile } from "node:fs/promises";
import { dirname, join } from "node:path";
import { timingSafeEqual } from "node:crypto";
import { NextResponse, type NextRequest } from "next/server";
import { SYRIA_ZONES, getSyriaZoneById, isInsideSyriaBounds } from "../../lib/syria-zones";
import {
  dbDeletePresenceUser,
  dbInsertRoutePoint,
  dbListPresenceUsers,
  dbQueryRoutePoints,
  dbUpsertPresenceUser,
  isSupabaseConfigured,
  type StoredRoutePoint,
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
  hasGps?: boolean;
  lastSeenAt: number;
};

const DATA_FILE = join(process.cwd(), "data", "presence.json");
const SETTINGS_FILE = join(process.cwd(), "data", "presence-settings.json");
const ONLINE_WINDOW_MS = 2 * 60_000; // <= 2 minutes: green (online)
const RECENT_WINDOW_MS = 24 * 60 * 60_000; // <= 24 hours: yellow (recent); > 24h: red (inactive)
const MAX_USERS = 500;
let showRouteToggleCache: boolean | null = null;

async function readShowRouteToggle(): Promise<boolean> {
  if (showRouteToggleCache !== null) return showRouteToggleCache;
  try {
    const raw = await readFile(SETTINGS_FILE, "utf8");
    const parsed = JSON.parse(raw) as { showRouteToggle?: boolean };
    showRouteToggleCache = parsed.showRouteToggle === true;
  } catch {
    showRouteToggleCache = false;
  }
  return showRouteToggleCache;
}

async function writeShowRouteToggle(value: boolean): Promise<void> {
  showRouteToggleCache = value;
  try {
    await mkdir(dirname(SETTINGS_FILE), { recursive: true });
    await writeFile(SETTINGS_FILE, JSON.stringify({ showRouteToggle: value }), "utf8");
  } catch {
    // Keep in-memory setting if disk is read-only.
  }
}

export async function GET() {
  const showRouteToggle = await readShowRouteToggle();
  return NextResponse.json({ showRouteToggle }, { headers: { "Cache-Control": "no-store" } });
}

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
const memoryRouteCache = new Map<string, StoredRoutePoint[]>();
const MAX_ROUTE_POINTS_PER_USER = 500;

function recordRoutePointInMemory(point: StoredRoutePoint): boolean {
  const list = memoryRouteCache.get(point.userId) ?? [];
  const last = list[list.length - 1];
  if (last) {
    const distSq = (last.lat - point.lat) ** 2 + (last.lon - point.lon) ** 2;
    if (distSq < 0.0002 ** 2 && point.recordedAt - last.recordedAt < 120_000) {
      return false; // Skip near-duplicate stationary point within 2 min
    }
  }
  list.push(point);
  if (list.length > MAX_ROUTE_POINTS_PER_USER) {
    list.splice(0, list.length - MAX_ROUTE_POINTS_PER_USER);
  }
  memoryRouteCache.set(point.userId, list);
  return true;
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

export async function POST(request: NextRequest) {
  let body: {
    action?: string;
    password?: string;
    id?: string;
    firstName?: string;
    lastName?: string;
    zoneId?: string;
    lat?: number;
    lon?: number;
    hasGps?: boolean;
    shareRoute?: boolean;
    userId?: string;
    fromMs?: number;
    toMs?: number;
    showRouteToggle?: boolean;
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
    const showRouteToggle = await readShowRouteToggle();
    return NextResponse.json(
      { items, totalCount: items.length, onlineCount, recentCount, inactiveCount, showRouteToggle, serverTime: now, persistent: dbItems !== null },
      { headers: { "Cache-Control": "no-store" } },
    );
  }

  // Admin action: show/hide the opt-in route-sharing toggle in user Settings
  if (body.action === "set-route-toggle") {
    if (isRateLimited(ip)) {
      return NextResponse.json({ error: "محاولات كثيرة، يرجى الانتظار 15 دقيقة" }, { status: 429 });
    }
    if (!verifyPasswordValue(body.password ?? "")) {
      recordAuthFailure(ip);
      return NextResponse.json({ error: "كلمة مرور الإدارة غير صحيحة" }, { status: 401 });
    }
    failedAuthMap.delete(ip);
    const nextValue = body.showRouteToggle === true;
    await writeShowRouteToggle(nextValue);
    return NextResponse.json(
      { ok: true, showRouteToggle: nextValue },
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
    void persistUsers(users);
    if (isSupabaseConfigured()) {
      await dbDeletePresenceUser(targetId);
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

  // Admin action: query opt-in distribution vehicle route points for a time range
  if (body.action === "route") {
    if (isRateLimited(ip)) {
      return NextResponse.json({ error: "محاولات كثيرة، يرجى الانتظار 15 دقيقة" }, { status: 429 });
    }
    if (!verifyPasswordValue(body.password ?? "")) {
      recordAuthFailure(ip);
      return NextResponse.json({ error: "كلمة مرور الإدارة غير صحيحة" }, { status: 401 });
    }
    failedAuthMap.delete(ip);
    const targetUserId = (body.userId ?? body.id ?? "").trim();
    if (!targetUserId) {
      return NextResponse.json({ error: "معرّف المستخدم مفقود" }, { status: 400 });
    }
    const fromMs = typeof body.fromMs === "number" && Number.isFinite(body.fromMs) ? body.fromMs : undefined;
    const toMs = typeof body.toMs === "number" && Number.isFinite(body.toMs) ? body.toMs : undefined;

    const dbPoints = isSupabaseConfigured()
      ? await dbQueryRoutePoints(targetUserId, fromMs, toMs)
      : null;
    const fallbackPoints = (memoryRouteCache.get(targetUserId) ?? []).filter((pt) => {
      if (fromMs !== undefined && pt.recordedAt < fromMs) return false;
      if (toMs !== undefined && pt.recordedAt > toMs) return false;
      return true;
    });
    const points = dbPoints ?? fallbackPoints;
    return NextResponse.json(
      { ok: true, points, count: points.length },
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
  let hasGps = false;
  if (
    typeof body.lat === "number" &&
    typeof body.lon === "number" &&
    isInsideSyriaBounds(body.lat, body.lon)
  ) {
    lat = body.lat;
    lon = body.lon;
    hasGps = true;
    zone = findNearestSyriaZone(lat, lon);
  }

  const record: PresenceUser = {
    id,
    firstName,
    lastName,
    zoneId: zone.id,
    zoneNameAr: zone.nameAr,
    lat,
    lon,
    hasGps,
    lastSeenAt: Date.now(),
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

  // Only record route history when the driver/volunteer explicitly opted in (shareRoute === true) and has real GPS
  if (body.shareRoute === true && hasGps) {
    const point: StoredRoutePoint = {
      userId: id,
      userName: `${firstName} ${lastName}`.trim(),
      lat,
      lon,
      recordedAt: record.lastSeenAt,
    };
    const isNew = recordRoutePointInMemory(point);
    if (isNew && isSupabaseConfigured()) {
      await dbInsertRoutePoint(point);
    }
  }
  return NextResponse.json({ ok: true }, { headers: { "Cache-Control": "no-store" } });
}
