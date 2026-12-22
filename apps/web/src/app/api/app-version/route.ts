import { NextResponse } from "next/server";

export const dynamic = "force-dynamic";

export const LATEST_ANDROID_RELEASE = {
  latestVersionCode: 5,
  latestVersionName: "2.3.0",
  apkUrl:
    process.env.NEXT_PUBLIC_ANDROID_APK_URL?.trim() ||
    "https://github.com/HaidarAlmoghrabi/yaqeen/releases/latest/download/yaqeen.apk",
  notesAr:
    "تشغيل الروزنامة بالكامل بدون إنترنت، شريط تنقل سفلي أنيق لا يحجب المواقيت، مشاركة بطاقات الحكمة مباشرة إلى واتساب، وتقليل مدة صوت الأذان.",
  notesEn:
    "Full offline calendar support, sleek non-overlapping bottom navigation bar, direct WhatsApp image card sharing, and shorter Adhan duration.",
};

export async function GET() {
  return NextResponse.json(LATEST_ANDROID_RELEASE, {
    headers: { "Cache-Control": "no-store" },
  });
}
