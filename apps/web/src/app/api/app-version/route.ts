import { NextResponse } from "next/server";

export const dynamic = "force-dynamic";

export const LATEST_ANDROID_RELEASE = {
  latestVersionCode: 18,
  latestVersionName: "2.3.13",
  apkUrl:
    process.env.NEXT_PUBLIC_ANDROID_APK_URL?.trim() ||
    "https://yaqeen-44xu.onrender.com/api/download-apk",
  notesAr:
    "إضافة ميزة العمل في الخلفية والتتبع التاريخي الاختياري من الإعدادات + تحسينات شاملة للوحة التحكم على الموبايل.",
  notesEn:
    "Added optional background location tracking service + historical route tracking & mobile dashboard improvements.",
};

export async function GET() {
  return NextResponse.json(LATEST_ANDROID_RELEASE, {
    headers: { "Cache-Control": "no-store" },
  });
}
