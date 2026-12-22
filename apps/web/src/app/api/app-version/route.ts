import { NextResponse } from "next/server";

export const dynamic = "force-dynamic";

export const LATEST_ANDROID_RELEASE = {
  latestVersionCode: 6,
  latestVersionName: "2.3.1",
  apkUrl:
    process.env.NEXT_PUBLIC_ANDROID_APK_URL?.trim() ||
    "https://github.com/HaidarAlmoghrabi/yaqeen/releases/latest/download/yaqeen.apk",
  notesAr:
    "إصلاح فوري للقرآن الكريم وبوصلة القبلة وبطاقة الصور وإدارة الإعلانات، تكبير اسم اليوم بوضوح، وتخفيف كبير لحجم التطبيق للسرعة.",
  notesEn:
    "Fixes for Quran, Qibla compass, image cards, and ads management, larger weekday heading, and significantly smaller APK size.",
};

export async function GET() {
  return NextResponse.json(LATEST_ANDROID_RELEASE, {
    headers: { "Cache-Control": "no-store" },
  });
}
