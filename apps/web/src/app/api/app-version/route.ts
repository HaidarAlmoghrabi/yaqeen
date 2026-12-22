import { NextResponse } from "next/server";

export const dynamic = "force-dynamic";

export const LATEST_ANDROID_RELEASE = {
  latestVersionCode: 9,
  latestVersionName: "2.3.4",
  apkUrl:
    process.env.NEXT_PUBLIC_ANDROID_APK_URL?.trim() ||
    "https://github.com/HaidarAlmoghrabi/yaqeen/releases/latest/download/yaqeen.apk",
  notesAr:
    "الانتقال التلقائي لأعلى الصفحة عند تبديل التبويبات، ومنع تكرار إشعار التحديث أثناء تجهيز النسخة الجديدة.",
  notesEn:
    "Auto scroll-to-top when switching tabs and safeguard against stale APK update loops.",
};

export async function GET() {
  return NextResponse.json(LATEST_ANDROID_RELEASE, {
    headers: { "Cache-Control": "no-store" },
  });
}
