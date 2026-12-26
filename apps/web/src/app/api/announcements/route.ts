import { mkdir, readFile, writeFile } from "node:fs/promises";
import { dirname, join } from "node:path";
import { randomUUID, timingSafeEqual } from "node:crypto";
import { NextResponse, type NextRequest } from "next/server";
import { DEFAULT_ANNOUNCEMENTS, type AnnouncementItem } from "../../lib/announcements";
import {
  APP_VERSIONS_CONFIG_ID,
  BG_TRACKING_CONFIG_ID,
  dbDeleteAnnouncement,
  dbInsertAnnouncement,
  dbListAnnouncements,
  isSupabaseConfigured,
} from "../../lib/supabase-store";

export const dynamic = "force-dynamic";

const DATA_FILE = join(process.cwd(), "data", "announcements.json");
const MAX_IMAGE_LENGTH = 2_500_000; // ~1.8 MB base64 image limit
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

function getAdminSecret(): string {
  return (process.env.ADMIN_ADS_PASSWORD ?? "yaqeen2026").trim();
}

async function readAnnouncements(): Promise<AnnouncementItem[]> {
  if (isSupabaseConfigured()) {
    const dbItems = await dbListAnnouncements();
    if (dbItems && dbItems.length > 0) return dbItems;
    if (dbItems) return DEFAULT_ANNOUNCEMENTS;
  }
  try {
    const raw = await readFile(DATA_FILE, "utf8");
    const parsed = JSON.parse(raw) as unknown;
    if (Array.isArray(parsed)) {
      return parsed.filter(
        (item): item is AnnouncementItem =>
          Boolean(item) &&
          typeof item === "object" &&
          typeof (item as AnnouncementItem).id === "string" &&
          (item as AnnouncementItem).id !== BG_TRACKING_CONFIG_ID &&
          (item as AnnouncementItem).id !== APP_VERSIONS_CONFIG_ID &&
          typeof (item as AnnouncementItem).title === "string",
      );
    }
  } catch {
    // First run before any custom announcement is created.
  }
  return DEFAULT_ANNOUNCEMENTS;
}

async function writeAnnouncements(items: AnnouncementItem[]): Promise<void> {
  await mkdir(dirname(DATA_FILE), { recursive: true });
  await writeFile(DATA_FILE, JSON.stringify(items, null, 2), "utf8");
}

function extractProvidedPassword(request: NextRequest, bodyPassword?: string): string {
  if (typeof bodyPassword === "string" && bodyPassword.trim().length > 0) {
    return bodyPassword.trim();
  }
  const b64 = request.headers.get("x-admin-password-b64")?.trim();
  if (b64) {
    try {
      return Buffer.from(b64, "base64").toString("utf8").trim();
    } catch {
      return "";
    }
  }
  return request.headers.get("x-admin-password")?.trim() ?? "";
}

function verifyPasswordValue(provided: string): boolean {
  const secret = getAdminSecret();
  if (!provided || !secret) return false;
  const a = Buffer.from(provided, "utf8");
  const b = Buffer.from(secret, "utf8");
  if (a.length !== b.length) return false;
  return timingSafeEqual(a, b);
}

export async function GET(request: NextRequest) {
  if (request.nextUrl.searchParams.get("verify") === "1") {
    const ip = getClientIp(request);
    if (isRateLimited(ip)) {
      return NextResponse.json({ ok: false, error: "محاولات كثيرة، انتظر قليلاً" }, { status: 429 });
    }
    const provided = extractProvidedPassword(request);
    if (!verifyPasswordValue(provided)) {
      recordAuthFailure(ip);
      return NextResponse.json({ ok: false, error: "كلمة مرور الإدارة غير صحيحة" }, { status: 401 });
    }
    failedAuthMap.delete(ip);
    return NextResponse.json({ ok: true }, { headers: { "Cache-Control": "no-store" } });
  }
  const items = await readAnnouncements();
  return NextResponse.json(
    { items },
    { headers: { "Cache-Control": "no-store" } },
  );
}

export async function POST(request: NextRequest) {
  let body: { action?: string; password?: string; title?: string; body?: string; badge?: string; imageUrl?: string };
  try {
    body = (await request.json()) as {
      action?: string;
      password?: string;
      title?: string;
      body?: string;
      badge?: string;
      imageUrl?: string;
    };
  } catch {
    return NextResponse.json({ error: "بيانات غير صالحة" }, { status: 400 });
  }

  const ip = getClientIp(request);
  if (isRateLimited(ip)) {
    return NextResponse.json({ error: "محاولات كثيرة، يرجى الانتظار 15 دقيقة" }, { status: 429 });
  }

  const provided = extractProvidedPassword(request, body.password);
  if (!verifyPasswordValue(provided)) {
    recordAuthFailure(ip);
    return NextResponse.json({ error: "كلمة مرور الإدارة غير صحيحة" }, { status: 401 });
  }
  failedAuthMap.delete(ip);

  if (body.action === "verify") {
    return NextResponse.json({ ok: true }, { headers: { "Cache-Control": "no-store" } });
  }

  const title = (body.title ?? "").trim().slice(0, 140);
  const text = (body.body ?? "").trim().slice(0, 2000);
  const badge = (body.badge ?? "").trim().slice(0, 40) || "إعلان";
  const imageUrl = (body.imageUrl ?? "").trim() || undefined;

  if (!title && !text && !imageUrl) {
    return NextResponse.json({ error: "أدخل عنوان الإعلان وأضف صورة أو نصاً" }, { status: 400 });
  }

  if (imageUrl && imageUrl.length > MAX_IMAGE_LENGTH) {
    return NextResponse.json({ error: "حجم الصورة كبير جداً (الحد الأقصى ~1.5 ميغابايت)" }, { status: 413 });
  }

  if (imageUrl && !imageUrl.startsWith("data:image/")) {
    return NextResponse.json({ error: "يرجى رفع صورة صالحة من جهازك" }, { status: 400 });
  }

  const existing = await readAnnouncements();
  const nextItem: AnnouncementItem = {
    id: randomUUID(),
    title: title || "إعلان جديد",
    body: text,
    badge,
    imageUrl,
    createdAt: new Date().toISOString(),
  };
  const updated = [nextItem, ...existing.filter((item) => item.id !== "welcome-yaqeen")].slice(0, 30);
  if (isSupabaseConfigured()) {
    await dbInsertAnnouncement(nextItem);
  }
  await writeAnnouncements(updated).catch(() => {});

  return NextResponse.json({ item: nextItem, items: updated }, { status: 201 });
}

export async function DELETE(request: NextRequest) {
  let bodyPassword: string | undefined;
  let bodyId: string | undefined;
  try {
    const parsed = (await request.json()) as { id?: string; password?: string };
    bodyPassword = parsed.password;
    bodyId = parsed.id;
  } catch {
    // Allow query-param ID with header password too.
  }

  const ip = getClientIp(request);
  if (isRateLimited(ip)) {
    return NextResponse.json({ error: "محاولات كثيرة، يرجى الانتظار 15 دقيقة" }, { status: 429 });
  }

  const provided = extractProvidedPassword(request, bodyPassword);
  if (!verifyPasswordValue(provided)) {
    recordAuthFailure(ip);
    return NextResponse.json({ error: "كلمة مرور الإدارة غير صحيحة" }, { status: 401 });
  }
  failedAuthMap.delete(ip);

  const id = (bodyId ?? request.nextUrl.searchParams.get("id") ?? "").trim();
  if (!id) {
    return NextResponse.json({ error: "معرّف الإعلان مطلوب" }, { status: 400 });
  }

  const existing = await readAnnouncements();
  const updated = existing.filter((item) => item.id !== id);
  if (isSupabaseConfigured()) {
    await dbDeleteAnnouncement(id);
  }
  await writeAnnouncements(updated).catch(() => {});
  return NextResponse.json({ items: updated });
}
