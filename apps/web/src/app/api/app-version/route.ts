import { NextResponse } from "next/server";

export const dynamic = "force-dynamic";

export const LATEST_ANDROID_RELEASE = {
  latestVersionCode: 11,
  latestVersionName: "2.3.6",
  apkUrl:
    process.env.NEXT_PUBLIC_ANDROID_APK_URL?.trim() ||
    "https://github.com/HaidarAlmoghrabi/yaqeen/releases/latest/download/yaqeen.apk",
  notesAr:
    "تقييد صوت الأذان وطنة ما قبل الصلاة بصوت النظام ووضع الصامت/الاهتزاز في الهاتف.",
  notesEn:
    "Adhan and pre-prayer chimes now respect device system volume, silent, and vibrate modes.",
};

export async function GET() {
  return NextResponse.json(LATEST_ANDROID_RELEASE, {
    headers: { "Cache-Control": "no-store" },
  });
}
