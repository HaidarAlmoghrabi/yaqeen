import { NextResponse } from "next/server";

export const dynamic = "force-dynamic";

export const LATEST_ANDROID_RELEASE = {
  latestVersionCode: 12,
  latestVersionName: "2.3.7",
  apkUrl:
    process.env.NEXT_PUBLIC_ANDROID_APK_URL?.trim() ||
    "https://github.com/HaidarAlmoghrabi/yaqeen/releases/latest/download/yaqeen.apk",
  notesAr:
    "منع التكبير، تحسين دقة الموقع، إيقاف الصوت والطنة في الصامت/عدم الإزعاج، وإصلاح التحديث والأداء.",
  notesEn:
    "Locked pinch-zoom, improved GPS accuracy, strict silent/DND volume compliance for Adhan & chimes, and smoother updates/performance.",
};

export async function GET() {
  return NextResponse.json(LATEST_ANDROID_RELEASE, {
    headers: { "Cache-Control": "no-store" },
  });
}
