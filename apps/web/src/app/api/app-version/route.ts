import { NextResponse } from "next/server";

export const dynamic = "force-dynamic";

export const LATEST_ANDROID_RELEASE = {
  latestVersionCode: 10,
  latestVersionName: "2.3.5",
  apkUrl:
    process.env.NEXT_PUBLIC_ANDROID_APK_URL?.trim() ||
    "https://github.com/HaidarAlmoghrabi/yaqeen/releases/latest/download/yaqeen.apk",
  notesAr:
    "قراءة دقيقة وفورية لإحداثيات GPS من نظام أندرويد مباشرة للخريطة وعرض حالة الدقة لكل مستخدم.",
  notesEn:
    "Instant high-accuracy native Android GPS coordinates for the map with GPS status indicator.",
};

export async function GET() {
  return NextResponse.json(LATEST_ANDROID_RELEASE, {
    headers: { "Cache-Control": "no-store" },
  });
}
