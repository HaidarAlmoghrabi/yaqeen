import { NextResponse } from "next/server";

export const dynamic = "force-dynamic";

export const LATEST_ANDROID_RELEASE = {
  latestVersionCode: 2,
  latestVersionName: "2.0.0",
  apkUrl:
    process.env.NEXT_PUBLIC_ANDROID_APK_URL?.trim() ||
    "https://github.com/HaidarAlmoghrabi/yaqeen/releases/latest/download/yaqeen.apk",
  notesAr:
    "صوت الأذان الكامل وتنبيه ربع الساعة (3 طنّات) حتى عند إغلاق التطبيق، القارئ إسلام صبحي وياسر الدوسري، والتحديث المباشر من داخل التطبيق.",
  notesEn:
    "Full background Adhan & 15-min triple chime even when app is closed, Islam Sobhi & Yasser Al-Dosari reciters, and direct in-app updates.",
};

export async function GET() {
  return NextResponse.json(LATEST_ANDROID_RELEASE, {
    headers: { "Cache-Control": "no-store" },
  });
}
