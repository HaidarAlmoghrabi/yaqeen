import { NextResponse } from "next/server";

export const dynamic = "force-dynamic";

const UPSTREAM_APK_URL =
  process.env.NEXT_PUBLIC_ANDROID_APK_URL?.trim() ||
  "https://github.com/HaidarAlmoghrabi/yaqeen/releases/latest/download/yaqeen.apk";

export async function GET() {
  try {
    const upstream = await fetch(UPSTREAM_APK_URL, {
      cache: "no-store",
      redirect: "follow",
      headers: { "User-Agent": "YaqeenRenderProxy/1.0" },
    });

    if (!upstream.ok || !upstream.body) {
      return NextResponse.json(
        { error: "تعذر جلب ملف التحديث الآن" },
        { status: 502 },
      );
    }

    const headers = new Headers();
    headers.set("Content-Type", "application/vnd.android.package-archive");
    headers.set("Content-Disposition", 'attachment; filename="yaqeen.apk"');
    headers.set("Cache-Control", "no-store");
    const len = upstream.headers.get("content-length");
    if (len) headers.set("Content-Length", len);

    return new Response(upstream.body, {
      status: 200,
      headers,
    });
  } catch {
    return NextResponse.json(
      { error: "حدث خطأ أثناء تحميل التحديث" },
      { status: 502 },
    );
  }
}
