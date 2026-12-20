import { NextResponse } from "next/server";

export const dynamic = "force-dynamic";

export const LATEST_ANDROID_RELEASE = {
  latestVersionCode: 3,
  latestVersionName: "2.1.0",
  apkUrl:
    process.env.NEXT_PUBLIC_ANDROID_APK_URL?.trim() ||
    "https://github.com/HaidarAlmoghrabi/yaqeen/releases/latest/download/yaqeen.apk",
  notesAr:
    "إشعارات يومية للورد القرآني وآية الكرسي صباحاً ومساءً (تفتح آية الكرسي فوراً)، أيقونة يقين بجانب كل إشعار، وزر تحديث أنيق من داخل التطبيق.",
  notesEn:
    "Daily Quran Wird & Morning/Evening Ayat al-Kursi notifications with instant deep-link, Yaqeen emblem on all notifications, and sleek in-app update button.",
};

export async function GET() {
  return NextResponse.json(LATEST_ANDROID_RELEASE, {
    headers: { "Cache-Control": "no-store" },
  });
}
