import { NextResponse } from "next/server";

export const dynamic = "force-dynamic";

export const LATEST_ANDROID_RELEASE = {
  latestVersionCode: 8,
  latestVersionName: "2.3.3",
  apkUrl:
    process.env.NEXT_PUBLIC_ANDROID_APK_URL?.trim() ||
    "https://github.com/HaidarAlmoghrabi/yaqeen/releases/latest/download/yaqeen.apk",
  notesAr:
    "إصلاح جذري لظهور اسم اليوم في بطاقة الروزنامة، تطوير بصري فاخر لبطاقة مواقيت الصلاة، وتنبيه فوري لحظة بدء تنزيل التحديث.",
  notesEn:
    "Permanent fix for weekday heading visibility, upgraded luxury prayer times card design, and instant in-app update download feedback.",
};

export async function GET() {
  return NextResponse.json(LATEST_ANDROID_RELEASE, {
    headers: { "Cache-Control": "no-store" },
  });
}
