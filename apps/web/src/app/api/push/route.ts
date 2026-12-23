import { createHash, timingSafeEqual } from "node:crypto";
import { NextResponse, type NextRequest } from "next/server";
import {
  dbDeletePushToken,
  dbListPushTokens,
  dbUpsertPushToken,
  getVapidPublicKey,
  isFcmConfigured,
  isWebPushConfigured,
  sendFcmPush,
  sendWebPush,
  type PushChannel,
} from "../../lib/push-service";

export const dynamic = "force-dynamic";

function getAdminSecret(): string {
  return (process.env.ADMIN_ADS_PASSWORD ?? "yaqeen2026").trim();
}

function verifyPasswordValue(provided: string): boolean {
  const secret = getAdminSecret();
  if (!provided || !secret) return false;
  const a = Buffer.from(provided.trim(), "utf8");
  const b = Buffer.from(secret, "utf8");
  if (a.length !== b.length) return false;
  return timingSafeEqual(a, b);
}

function hashTokenId(channel: PushChannel, tokenOrEndpoint: string): string {
  return `${channel}_${createHash("sha256").update(tokenOrEndpoint).digest("hex").slice(0, 24)}`;
}

// Public metadata endpoint (exposes ONLY public VAPID key and readiness flags)
export async function GET() {
  return NextResponse.json(
    {
      webPushConfigured: isWebPushConfigured(),
      fcmConfigured: isFcmConfigured(),
      publicKey: getVapidPublicKey(),
    },
    { headers: { "Cache-Control": "no-store" } },
  );
}

export async function POST(request: NextRequest) {
  let body: {
    action?: string;
    password?: string;
    userId?: string;
    zoneId?: string;
    channel?: string;
    subscription?: unknown;
    fcmToken?: string;
    title?: string;
    body?: string;
    targetMode?: "all" | "zone" | "users";
    targetZoneId?: string;
    targetUserIds?: string[];
  };
  try {
    body = (await request.json()) as typeof body;
  } catch {
    return NextResponse.json({ error: "بيانات غير صالحة" }, { status: 400 });
  }

  // 1) Public client registration for Web Push or Android FCM token
  if (body.action === "subscribe") {
    const userId = (body.userId ?? "").trim().slice(0, 64);
    const zoneId = (body.zoneId ?? "damascus").trim().slice(0, 40) || "damascus";
    if (!userId) {
      return NextResponse.json({ error: "معرّف المستخدم مفقود" }, { status: 400 });
    }

    if (body.channel === "fcm") {
      const fcmToken = (body.fcmToken ?? "").trim();
      if (!fcmToken || fcmToken.length < 16) {
        return NextResponse.json({ error: "FCM token غير صالح" }, { status: 400 });
      }
      await dbUpsertPushToken({
        id: hashTokenId("fcm", fcmToken),
        userId,
        zoneId,
        channel: "fcm",
        tokenOrEndpoint: fcmToken,
      });
      return NextResponse.json({ ok: true, channel: "fcm" });
    }

    // Default: Web Push subscription
    const sub = body.subscription as { endpoint?: string } | undefined;
    if (!sub || typeof sub.endpoint !== "string" || !sub.endpoint.startsWith("https://")) {
      return NextResponse.json({ error: "اشتراك الإشعارات غير صالح" }, { status: 400 });
    }
    const serialized = JSON.stringify(sub);
    await dbUpsertPushToken({
      id: hashTokenId("web", sub.endpoint),
      userId,
      zoneId,
      channel: "web",
      tokenOrEndpoint: sub.endpoint,
      subscriptionJson: serialized,
    });
    return NextResponse.json({ ok: true, channel: "web" });
  }

  // All other actions require admin password
  if (!verifyPasswordValue(body.password ?? "")) {
    return NextResponse.json({ error: "كلمة مرور الإدارة غير صحيحة" }, { status: 401 });
  }

  // 2) Admin stats
  if (body.action === "stats") {
    const tokens = await dbListPushTokens();
    const webCount = tokens.filter((t) => t.channel === "web").length;
    const fcmCount = tokens.filter((t) => t.channel === "fcm").length;
    return NextResponse.json(
      {
        webCount,
        fcmCount,
        totalCount: tokens.length,
        webPushConfigured: isWebPushConfigured(),
        fcmConfigured: isFcmConfigured(),
      },
      { headers: { "Cache-Control": "no-store" } },
    );
  }

  // 3) Admin send notification
  if (body.action === "send") {
    const rawTitle = (body.title ?? "").trim().slice(0, 120);
    const msgBody = (body.body ?? "").trim().slice(0, 600);
    if (!msgBody) {
      return NextResponse.json({ error: "يرجى كتابة نص الإشعار" }, { status: 400 });
    }
    // Prefix with stylish mosque icon if not already starting with an emoji/mosque
    const finalTitle = rawTitle
      ? rawTitle.startsWith("🕌")
        ? rawTitle
        : `🕌 ${rawTitle}`
      : "🕌 تطبيق يقين";

    const tokens = await dbListPushTokens();
    const targetMode = body.targetMode ?? "all";
    const targetSet = new Set(Array.isArray(body.targetUserIds) ? body.targetUserIds : []);

    const recipients = tokens.filter((t) => {
      if (targetMode === "zone" && body.targetZoneId) {
        return t.zoneId === body.targetZoneId;
      }
      if (targetMode === "users") {
        return targetSet.has(t.userId);
      }
      return true;
    });

    let webSent = 0;
    let fcmSent = 0;
    let failed = 0;

    await Promise.all(
      recipients.map(async (tok) => {
        if (tok.channel === "web" && tok.subscriptionJson) {
          const result = await sendWebPush(tok.subscriptionJson, {
            title: finalTitle,
            body: msgBody,
            url: "/",
          });
          if (result.ok) webSent += 1;
          else {
            failed += 1;
            if (result.expired) await dbDeletePushToken(tok.id);
          }
        } else if (tok.channel === "fcm") {
          const result = await sendFcmPush(tok.tokenOrEndpoint, {
            title: finalTitle,
            body: msgBody,
            url: "/",
          });
          if (result.ok) fcmSent += 1;
          else {
            failed += 1;
            if (result.expired) await dbDeletePushToken(tok.id);
          }
        }
      }),
    );

    return NextResponse.json(
      {
        ok: true,
        matchedDevices: recipients.length,
        sent: webSent + fcmSent,
        webSent,
        fcmSent,
        failed,
        webPushConfigured: isWebPushConfigured(),
        fcmConfigured: isFcmConfigured(),
      },
      { headers: { "Cache-Control": "no-store" } },
    );
  }

  return NextResponse.json({ error: "إجراء غير مدعوم" }, { status: 400 });
}
