import { NextResponse } from "next/server";

export const dynamic = "force-dynamic";

export const LATEST_ANDROID_RELEASE = {
  latestVersionCode: 7,
  latestVersionName: "2.3.2",
  apkUrl:
    process.env.NEXT_PUBLIC_ANDROID_APK_URL?.trim() ||
    "https://github.com/HaidarAlmoghrabi/yaqeen/releases/latest/download/yaqeen.apk",
  notesAr:
    "حفظ بطاقات الصور مباشرة في الاستديو، تبديل فوري لألوان البطاقة، إصلاح فتح إدارة الإعلانات، تسريع الإقلاع، وتثبيت كلمة اليوم أثناء التمرير.",
  notesEn:
    "Direct Gallery save for image cards, instant card theme switching, reliable ads admin link, faster startup, and flicker-free weekday heading.",
};

export async function GET() {
  return NextResponse.json(LATEST_ANDROID_RELEASE, {
    headers: { "Cache-Control": "no-store" },
  });
}
