import { mkdir, readFile, writeFile } from "node:fs/promises";
import { dirname, join } from "node:path";
import { timingSafeEqual } from "node:crypto";
import { NextResponse, type NextRequest } from "next/server";
import {
  dbGetAppVersions,
  dbSaveAppVersions,
  isSupabaseConfigured,
  type AppReleaseRecord,
} from "../../lib/supabase-store";

export const dynamic = "force-dynamic";

const DEFAULT_APK_URL =
  process.env.NEXT_PUBLIC_ANDROID_APK_URL?.trim() ||
  "https://yaqeen-44xu.onrender.com/api/download-apk";

export const LATEST_ANDROID_RELEASE = {
  latestVersionCode: 18,
  latestVersionName: "2.3.13",
  apkUrl: DEFAULT_APK_URL,
  notesAr:
    "إضافة ميزة العمل في الخلفية والتتبع التاريخي الاختياري من الإعدادات + تحسينات شاملة للوحة التحكم على الموبايل.",
  notesEn:
    "Added optional background location tracking service + historical route tracking & mobile dashboard improvements.",
};

const VERSIONS_FILE = join(process.cwd(), "data", "app-versions.json");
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

function verifyPasswordValue(provided: string): boolean {
  const secret = (process.env.ADMIN_ADS_PASSWORD ?? "yaqeen2026").trim();
  if (!provided || !secret) return false;
  const a = Buffer.from(provided.trim(), "utf8");
  const b = Buffer.from(secret, "utf8");
  if (a.length !== b.length) return false;
  return timingSafeEqual(a, b);
}

function buildBuiltinRecord(): AppReleaseRecord {
  return {
    id: `v-${LATEST_ANDROID_RELEASE.latestVersionCode}`,
    versionCode: LATEST_ANDROID_RELEASE.latestVersionCode,
    versionName: LATEST_ANDROID_RELEASE.latestVersionName,
    apkUrl: LATEST_ANDROID_RELEASE.apkUrl,
    notesAr: LATEST_ANDROID_RELEASE.notesAr,
    notesEn: LATEST_ANDROID_RELEASE.notesEn,
    releasedAt: Date.now(),
    isActive: true,
  };
}

let versionsCache: AppReleaseRecord[] | null = null;

async function loadVersions(): Promise<AppReleaseRecord[]> {
  if (versionsCache && versionsCache.length > 0) return versionsCache;
  if (isSupabaseConfigured()) {
    const dbList = await dbGetAppVersions();
    if (dbList && dbList.length > 0) {
      versionsCache = dbList;
      return dbList;
    }
  }
  try {
    const raw = await readFile(VERSIONS_FILE, "utf8");
    const parsed = JSON.parse(raw) as unknown;
    if (Array.isArray(parsed) && parsed.length > 0) {
      versionsCache = parsed as AppReleaseRecord[];
      return versionsCache;
    }
  } catch {
    // First run
  }
  const initial = [buildBuiltinRecord()];
  versionsCache = initial;
  return initial;
}

async function saveVersions(list: AppReleaseRecord[]): Promise<void> {
  versionsCache = list;
  try {
    await mkdir(dirname(VERSIONS_FILE), { recursive: true });
    await writeFile(VERSIONS_FILE, JSON.stringify(list, null, 2), "utf8");
  } catch {
    // Ignore read-only fs
  }
  if (isSupabaseConfigured()) {
    await dbSaveAppVersions(list);
  }
}

export async function GET() {
  const list = await loadVersions();
  const active = list.find((v) => v.isActive) ?? list[0] ?? buildBuiltinRecord();
  return NextResponse.json(
    {
      latestVersionCode: active.versionCode,
      latestVersionName: active.versionName,
      apkUrl: active.apkUrl || DEFAULT_APK_URL,
      notesAr: active.notesAr,
      notesEn: active.notesEn,
    },
    { headers: { "Cache-Control": "no-store" } },
  );
}

export async function POST(request: NextRequest) {
  let body: {
    action?: string;
    password?: string;
    id?: string;
    versionCode?: number;
    versionName?: string;
    apkUrl?: string;
    notesAr?: string;
    notesEn?: string;
  };
  try {
    body = (await request.json()) as typeof body;
  } catch {
    return NextResponse.json({ error: "بيانات غير صالحة" }, { status: 400 });
  }

  const ip = getClientIp(request);
  if (isRateLimited(ip)) {
    return NextResponse.json({ error: "محاولات كثيرة، يرجى الانتظار 15 دقيقة" }, { status: 429 });
  }
  if (!verifyPasswordValue(body.password ?? "")) {
    recordAuthFailure(ip);
    return NextResponse.json({ error: "كلمة مرور الإدارة غير صحيحة" }, { status: 401 });
  }
  failedAuthMap.delete(ip);

  const list = await loadVersions();

  if (body.action === "list") {
    const active = list.find((v) => v.isActive) ?? list[0] ?? buildBuiltinRecord();
    return NextResponse.json(
      { ok: true, active, history: list },
      { headers: { "Cache-Control": "no-store" } },
    );
  }

  if (body.action === "publish") {
    const versionCode = Number(body.versionCode);
    const versionName = (body.versionName ?? "").trim().slice(0, 32);
    const apkUrl = (body.apkUrl ?? "").trim() || DEFAULT_APK_URL;
    const notesAr = (body.notesAr ?? "").trim().slice(0, 400);
    const notesEn = (body.notesEn ?? "").trim().slice(0, 400) || notesAr;

    if (!Number.isInteger(versionCode) || versionCode < 1 || !versionName) {
      return NextResponse.json(
        { error: "يرجى إدخال رقم الإصدار (مثل 2.3.14) ورمز الإصدار الصحيح (مثل 19)." },
        { status: 400 },
      );
    }

    const newRecord: AppReleaseRecord = {
      id: `rel-${versionCode}-${Date.now()}`,
      versionCode,
      versionName,
      apkUrl,
      notesAr: notesAr || `تحديث جديد إلى الإصدار ${versionName}`,
      notesEn: notesEn || `Update to version ${versionName}`,
      releasedAt: Date.now(),
      isActive: true,
    };

    const nextList = [
      newRecord,
      ...list.map((item) => ({ ...item, isActive: false })),
    ].slice(0, 50);

    await saveVersions(nextList);
    return NextResponse.json(
      { ok: true, active: newRecord, history: nextList },
      { headers: { "Cache-Control": "no-store" } },
    );
  }

  if (body.action === "activate") {
    const targetId = (body.id ?? "").trim();
    const target = list.find((v) => v.id === targetId);
    if (!target) {
      return NextResponse.json({ error: "الإصدار غير موجود" }, { status: 404 });
    }
    const nextList = list.map((item) => ({
      ...item,
      isActive: item.id === targetId,
    }));
    await saveVersions(nextList);
    const active = nextList.find((v) => v.isActive) ?? target;
    return NextResponse.json(
      { ok: true, active, history: nextList },
      { headers: { "Cache-Control": "no-store" } },
    );
  }

  if (body.action === "delete") {
    const targetId = (body.id ?? "").trim();
    const target = list.find((v) => v.id === targetId);
    if (!target) {
      return NextResponse.json({ error: "الإصدار غير موجود" }, { status: 404 });
    }
    if (target.isActive) {
      return NextResponse.json(
        { error: "لا يمكن حذف الإصدار النشط حالياً، فعّل إصداراً آخر أولاً." },
        { status: 400 },
      );
    }
    const nextList = list.filter((item) => item.id !== targetId);
    await saveVersions(nextList);
    const active = nextList.find((v) => v.isActive) ?? nextList[0] ?? buildBuiltinRecord();
    return NextResponse.json(
      { ok: true, active, history: nextList },
      { headers: { "Cache-Control": "no-store" } },
    );
  }

  return NextResponse.json({ error: "إجراء غير مدعوم" }, { status: 400 });
}
