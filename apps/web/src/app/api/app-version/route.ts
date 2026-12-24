import { NextResponse } from "next/server";

export const dynamic = "force-dynamic";

export const LATEST_ANDROID_RELEASE = {
  latestVersionCode: 15,
  latestVersionName: "2.3.10",
  apkUrl:
    process.env.NEXT_PUBLIC_ANDROID_APK_URL?.trim() ||
    "https://github.com/HaidarAlmoghrabi/yaqeen/releases/latest/download/yaqeen.apk",
  notesAr:
    "الأيقونة الدائرية الذهبية الجديدة، القرآن كاملاً بدون نت، بطاقة الطقس 3 أيام، سلسلة النقاط اليومية وهدية اليوم، ودقة توقيت الأذان.",
  notesEn:
    "New circular gold-rimmed icon, full offline Quran, 3-day weather card, daily streak & gift points, and exact Adhan timing.",
};

export async function GET() {
  return NextResponse.json(LATEST_ANDROID_RELEASE, {
    headers: { "Cache-Control": "no-store" },
  });
}
