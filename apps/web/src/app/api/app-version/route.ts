import { NextResponse } from "next/server";

export const dynamic = "force-dynamic";

export const LATEST_ANDROID_RELEASE = {
  latestVersionCode: 17,
  latestVersionName: "2.3.12",
  apkUrl:
    process.env.NEXT_PUBLIC_ANDROID_APK_URL?.trim() ||
    "https://yaqeen-44xu.onrender.com/api/download-apk",
  notesAr:
    "إيقاف الأذان فوراً بأزرار الصوت حتى عند قفل الشاشة + جعل تنبيه آية الكرسي رنّة واحدة هادئة.",
  notesEn:
    "Stop Adhan immediately with Volume Up/Down even when the screen is locked + single gentle chime for Ayat al-Kursi.",
};

export async function GET() {
  return NextResponse.json(LATEST_ANDROID_RELEASE, {
    headers: { "Cache-Control": "no-store" },
  });
}
