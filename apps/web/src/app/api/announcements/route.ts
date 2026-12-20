import { mkdir, readFile, writeFile } from "node:fs/promises";
import { dirname, join } from "node:path";
import { randomUUID, timingSafeEqual } from "node:crypto";
import { NextResponse, type NextRequest } from "next/server";
import { DEFAULT_ANNOUNCEMENTS, type AnnouncementItem } from "../../lib/announcements";

export const dynamic = "force-dynamic";

const DATA_FILE = join(process.cwd(), "data", "announcements.json");
const MAX_IMAGE_LENGTH = 2_500_000; // ~1.8 MB base64 image limit

function getAdminSecret(): string {
  return (process.env.ADMIN_ADS_PASSWORD ?? "yaqeen2026").trim();
}

async function readAnnouncements(): Promise<AnnouncementItem[]> {
  try {
    const raw = await readFile(DATA_FILE, "utf8");
    const parsed = JSON.parse(raw) as unknown;
    if (Array.isArray(parsed)) {
      return parsed.filter(
        (item): item is AnnouncementItem =>
          Boolean(item) &&
          typeof item === "object" &&
          typeof (item as AnnouncementItem).id === "string" &&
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

function isAuthorized(request: NextRequest): boolean {
  const provided = request.headers.get("x-admin-password")?.trim() ?? "";
  const secret = getAdminSecret();
  if (!provided || !secret) return false;
  const a = Buffer.from(provided, "utf8");
  const b = Buffer.from(secret, "utf8");
  if (a.length !== b.length) return false;
  return timingSafeEqual(a, b);
}

export async function GET(request: NextRequest) {
  if (request.nextUrl.searchParams.get("verify") === "1") {
    if (!isAuthorized(request)) {
      return NextResponse.json({ ok: false, error: "كلمة مرور الإدارة غير صحيحة" }, { status: 401 });
    }
    return NextResponse.json({ ok: true }, { headers: { "Cache-Control": "no-store" } });
  }
  const items = await readAnnouncements();
  return NextResponse.json(
    { items },
    { headers: { "Cache-Control": "no-store" } },
  );
}

export async function POST(request: NextRequest) {
  if (!isAuthorized(request)) {
    return NextResponse.json({ error: "كلمة مرور الإدارة غير صحيحة" }, { status: 401 });
  }

  let body: { title?: string; body?: string; badge?: string; imageUrl?: string };
  try {
    body = (await request.json()) as { title?: string; body?: string; badge?: string; imageUrl?: string };
  } catch {
    return NextResponse.json({ error: "بيانات غير صالحة" }, { status: 400 });
  }

  const title = (body.title ?? "").trim().slice(0, 140);
  const text = (body.body ?? "").trim().slice(0, 2000);
  const badge = (body.badge ?? "").trim().slice(0, 40) || undefined;
  const imageUrl = (body.imageUrl ?? "").trim() || undefined;

  if (!title && !imageUrl) {
    return NextResponse.json({ error: "أدخل عنوان الإعلان أو أضف صورة على الأقل" }, { status: 400 });
  }

  if (imageUrl && imageUrl.length > MAX_IMAGE_LENGTH) {
    return NextResponse.json({ error: "حجم الصورة كبير جداً (الحد الأقصى ~1.5 ميغابايت)" }, { status: 413 });
  }

  if (
    imageUrl &&
    !imageUrl.startsWith("data:image/") &&
    !imageUrl.startsWith("https://") &&
    !imageUrl.startsWith("http://")
  ) {
    return NextResponse.json({ error: "رابط الصورة غير مدعوم" }, { status: 400 });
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
  await writeAnnouncements(updated);

  return NextResponse.json({ item: nextItem, items: updated }, { status: 201 });
}

export async function DELETE(request: NextRequest) {
  if (!isAuthorized(request)) {
    return NextResponse.json({ error: "كلمة مرور الإدارة غير صحيحة" }, { status: 401 });
  }

  const id = request.nextUrl.searchParams.get("id")?.trim();
  if (!id) {
    return NextResponse.json({ error: "معرّف الإعلان مطلوب" }, { status: 400 });
  }

  const existing = await readAnnouncements();
  const updated = existing.filter((item) => item.id !== id);
  await writeAnnouncements(updated);
  return NextResponse.json({ items: updated });
}
