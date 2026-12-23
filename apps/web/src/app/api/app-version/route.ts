import { NextResponse } from "next/server";

export const dynamic = "force-dynamic";

export const LATEST_ANDROID_RELEASE = {
  latestVersionCode: 14,
  latestVersionName: "2.3.9",
  apkUrl:
    process.env.NEXT_PUBLIC_ANDROID_APK_URL?.trim() ||
    "https://github.com/HaidarAlmoghrabi/yaqeen/releases/latest/download/yaqeen.apk",
  notesAr:
    "تفعيل تأكيد قراءة الإشعارات الفورية عند الضغط عليها في أندرويد.",
  notesEn:
    "Enabled instant notification open/read receipts on Android.",
};

export async function GET() {
  return NextResponse.json(LATEST_ANDROID_RELEASE, {
    headers: { "Cache-Control": "no-store" },
  });
}
