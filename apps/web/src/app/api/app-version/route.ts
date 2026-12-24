import { NextResponse } from "next/server";

export const dynamic = "force-dynamic";

export const LATEST_ANDROID_RELEASE = {
  latestVersionCode: 16,
  latestVersionName: "2.3.11",
  apkUrl:
    process.env.NEXT_PUBLIC_ANDROID_APK_URL?.trim() ||
    "https://github.com/HaidarAlmoghrabi/yaqeen/releases/latest/download/yaqeen.apk",
  notesAr:
    "إصلاح جذري لمؤشر التحديث الدائم + إضافة شريط تقدم مباشر أعلى الشاشة يستمر بالتحميل حتى عند الخروج من التطبيق.",
  notesEn:
    "Fixed stuck update badge by reading real installed versionCode + added live status-bar download progress notification.",
};

export async function GET() {
  return NextResponse.json(LATEST_ANDROID_RELEASE, {
    headers: { "Cache-Control": "no-store" },
  });
}
