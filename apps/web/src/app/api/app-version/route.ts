import { NextResponse } from "next/server";

export const dynamic = "force-dynamic";

export const LATEST_ANDROID_RELEASE = {
  latestVersionCode: 13,
  latestVersionName: "2.3.8",
  apkUrl:
    process.env.NEXT_PUBLIC_ANDROID_APK_URL?.trim() ||
    "https://github.com/HaidarAlmoghrabi/yaqeen/releases/latest/download/yaqeen.apk",
  notesAr:
    "تفعيل إشعارات Firebase الفورية لتصل حتى عند إغلاق التطبيق، مع جميع إصلاحات الأداء والصوت.",
  notesEn:
    "Enabled Firebase Cloud Messaging (FCM) push notifications even when the app is closed.",
};

export async function GET() {
  return NextResponse.json(LATEST_ANDROID_RELEASE, {
    headers: { "Cache-Control": "no-store" },
  });
}
