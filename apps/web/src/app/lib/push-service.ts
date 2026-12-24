import { createSign } from "node:crypto";
import * as webpush from "web-push";

export type PushChannel = "web" | "fcm";

export type StoredPushToken = {
  id: string;
  userId: string;
  zoneId: string;
  channel: PushChannel;
  tokenOrEndpoint: string;
  subscriptionJson?: string;
  updatedAt?: string;
};

export type PushPayload = {
  title: string;
  body: string;
  url?: string;
  tag?: string;
  receiptId?: string;
};

export type StoredPushReceipt = {
  id: string;
  notificationId: string;
  userId: string;
  userName: string;
  title: string;
  body: string;
  sentAt: number;
  openedAt?: number;
  channel: PushChannel;
};

// ---------------------------------------------------------------------------
// Config helpers
// ---------------------------------------------------------------------------

function getSupabaseConfig(): { url: string; key: string } | null {
  const url = process.env.SUPABASE_URL?.trim().replace(/\/+$/, "");
  const key = process.env.SUPABASE_SERVICE_ROLE_KEY?.trim();
  if (!url || !key) return null;
  return { url, key };
}

function buildSupabaseHeaders(key: string, extra?: Record<string, string>): HeadersInit {
  const isJwt = key.startsWith("eyJ");
  return {
    apikey: key,
    ...(isJwt ? { Authorization: `Bearer ${key}` } : {}),
    "Content-Type": "application/json",
    ...extra,
  };
}

export function getVapidPublicKey(): string {
  return process.env.VAPID_PUBLIC_KEY?.trim() || "";
}

export function isWebPushConfigured(): boolean {
  return Boolean(
    process.env.VAPID_PUBLIC_KEY?.trim() && process.env.VAPID_PRIVATE_KEY?.trim(),
  );
}

type FcmServiceAccount = {
  project_id: string;
  client_email: string;
  private_key: string;
};

function parseFcmServiceAccount(): FcmServiceAccount | null {
  const raw = process.env.FIREBASE_SERVICE_ACCOUNT_JSON?.trim();
  if (!raw) return null;
  try {
    const parsed = JSON.parse(raw) as Partial<FcmServiceAccount>;
    if (parsed.project_id && parsed.client_email && parsed.private_key) {
      return {
        project_id: parsed.project_id,
        client_email: parsed.client_email,
        private_key: parsed.private_key.replace(/\\n/g, "\n"),
      };
    }
  } catch {
    return null;
  }
  return null;
}

export function isFcmConfigured(): boolean {
  return parseFcmServiceAccount() !== null;
}

// ---------------------------------------------------------------------------
// Supabase CRUD for push_tokens (with memory fallback)
// ---------------------------------------------------------------------------

const memoryTokens = new Map<string, StoredPushToken>();

export async function dbUpsertPushToken(token: StoredPushToken): Promise<boolean> {
  memoryTokens.set(token.id, token);
  const cfg = getSupabaseConfig();
  if (!cfg) return false;
  try {
    const res = await fetch(`${cfg.url}/rest/v1/push_tokens?on_conflict=id`, {
      method: "POST",
      headers: buildSupabaseHeaders(cfg.key, {
        Prefer: "resolution=merge-duplicates,return=minimal",
      }),
      body: JSON.stringify({
        id: token.id,
        user_id: token.userId,
        zone_id: token.zoneId,
        channel: token.channel,
        token_or_endpoint: token.tokenOrEndpoint,
        subscription_json: token.subscriptionJson ?? null,
        updated_at: new Date().toISOString(),
      }),
    });
    return res.ok;
  } catch {
    return false;
  }
}

export async function dbDeletePushToken(id: string): Promise<void> {
  memoryTokens.delete(id);
  const cfg = getSupabaseConfig();
  if (!cfg) return;
  try {
    await fetch(
      `${cfg.url}/rest/v1/push_tokens?id=eq.${encodeURIComponent(id)}`,
      {
        method: "DELETE",
        headers: buildSupabaseHeaders(cfg.key, { Prefer: "return=minimal" }),
      },
    );
  } catch {
    // Ignore cleanup errors
  }
}

export async function dbListPushTokens(): Promise<StoredPushToken[]> {
  const cfg = getSupabaseConfig();
  if (!cfg) return Array.from(memoryTokens.values());
  try {
    const res = await fetch(
      `${cfg.url}/rest/v1/push_tokens?select=*&limit=2000`,
      { headers: buildSupabaseHeaders(cfg.key), cache: "no-store" },
    );
    if (!res.ok) return Array.from(memoryTokens.values());
    const rows = (await res.json()) as {
      id: string;
      user_id: string;
      zone_id: string;
      channel: string;
      token_or_endpoint: string;
      subscription_json?: string | null;
      updated_at?: string | null;
    }[];
    return rows
      .filter((r) => r.channel === "web" || r.channel === "fcm")
      .map((r) => ({
        id: r.id,
        userId: r.user_id,
        zoneId: r.zone_id || "damascus",
        channel: r.channel as PushChannel,
        tokenOrEndpoint: r.token_or_endpoint,
        ...(r.subscription_json ? { subscriptionJson: r.subscription_json } : {}),
        ...(r.updated_at ? { updatedAt: r.updated_at } : {}),
      }));
  } catch {
    return Array.from(memoryTokens.values());
  }
}

// ---------------------------------------------------------------------------
// Web Push (VAPID) sender
// ---------------------------------------------------------------------------

let vapidInitialized = false;

function ensureVapid(): boolean {
  const pub = process.env.VAPID_PUBLIC_KEY?.trim();
  const priv = process.env.VAPID_PRIVATE_KEY?.trim();
  const subject =
    process.env.VAPID_SUBJECT?.trim() || "mailto:admin@yaqeen-44xu.onrender.com";
  if (!pub || !priv) return false;
  if (!vapidInitialized) {
    webpush.setVapidDetails(subject, pub, priv);
    vapidInitialized = true;
  }
  return true;
}

export async function sendWebPush(
  subscriptionJson: string,
  payload: PushPayload,
): Promise<{ ok: boolean; expired?: boolean }> {
  if (!ensureVapid()) return { ok: false };
  try {
    const sub = JSON.parse(subscriptionJson) as webpush.PushSubscription;
    await webpush.sendNotification(
      sub,
      JSON.stringify({
        title: payload.title,
        body: payload.body,
        icon: "/yaqeen-emblem-512.png",
        badge: "/yaqeen-emblem-192.png",
        url: payload.url || "/",
        tag: payload.tag || `yaqeen-${Date.now()}`,
        ...(payload.receiptId ? { receiptId: payload.receiptId } : {}),
      }),
      { TTL: 86_400 },
    );
    return { ok: true };
  } catch (err) {
    const status =
      typeof err === "object" && err !== null && "statusCode" in err
        ? Number((err as { statusCode?: number }).statusCode)
        : 0;
    return { ok: false, expired: status === 404 || status === 410 };
  }
}

// ---------------------------------------------------------------------------
// Firebase Cloud Messaging (FCM HTTP v1) sender using native Node crypto JWT
// ---------------------------------------------------------------------------

let cachedFcmAccessToken: { token: string; expiresAtMs: number } | null = null;

function base64Url(input: string | Buffer): string {
  return Buffer.from(input)
    .toString("base64")
    .replace(/=/g, "")
    .replace(/\+/g, "-")
    .replace(/\//g, "_");
}

async function getFcmAccessToken(sa: FcmServiceAccount): Promise<string | null> {
  if (cachedFcmAccessToken && Date.now() < cachedFcmAccessToken.expiresAtMs - 60_000) {
    return cachedFcmAccessToken.token;
  }
  try {
    const nowSec = Math.floor(Date.now() / 1000);
    const header = base64Url(JSON.stringify({ alg: "RS256", typ: "JWT" }));
    const claims = base64Url(
      JSON.stringify({
        iss: sa.client_email,
        scope: "https://www.googleapis.com/auth/firebase.messaging",
        aud: "https://oauth2.googleapis.com/token",
        iat: nowSec,
        exp: nowSec + 3600,
      }),
    );
    const unsigned = `${header}.${claims}`;
    const signer = createSign("RSA-SHA256");
    signer.update(unsigned);
    const sig = base64Url(signer.sign(sa.private_key));
    const jwt = `${unsigned}.${sig}`;

    const res = await fetch("https://oauth2.googleapis.com/token", {
      method: "POST",
      headers: { "Content-Type": "application/x-www-form-urlencoded" },
      body: new URLSearchParams({
        grant_type: "urn:ietf:params:oauth:grant-type:jwt-bearer",
        assertion: jwt,
      }),
      cache: "no-store",
    });
    if (!res.ok) return null;
    const data = (await res.json()) as { access_token?: string; expires_in?: number };
    if (!data.access_token) return null;
    cachedFcmAccessToken = {
      token: data.access_token,
      expiresAtMs: Date.now() + (data.expires_in ?? 3500) * 1000,
    };
    return data.access_token;
  } catch {
    return null;
  }
}

export async function sendFcmPush(
  deviceToken: string,
  payload: PushPayload,
): Promise<{ ok: boolean; expired?: boolean }> {
  const sa = parseFcmServiceAccount();
  if (!sa) return { ok: false };
  const accessToken = await getFcmAccessToken(sa);
  if (!accessToken) return { ok: false };

  try {
    const res = await fetch(
      `https://fcm.googleapis.com/v1/projects/${encodeURIComponent(sa.project_id)}/messages:send`,
      {
        method: "POST",
        headers: {
          Authorization: `Bearer ${accessToken}`,
          "Content-Type": "application/json",
        },
        body: JSON.stringify({
          message: {
            token: deviceToken,
            notification: {
              title: payload.title,
              body: payload.body,
            },
            data: {
              url: payload.url || "/",
              title: payload.title,
              body: payload.body,
              ...(payload.receiptId ? { receiptId: payload.receiptId } : {}),
            },
            android: {
              priority: "HIGH",
              notification: {
                channel_id: "yaqeen_prayer_alerts",
                color: "#0D5B46",
                sound: "default",
                default_vibrate_timings: true,
              },
            },
          },
        }),
      },
    );
    if (res.ok) return { ok: true };
    const text = await res.text().catch(() => "");
    const expired = res.status === 404 || text.includes("UNREGISTERED");
    return { ok: false, expired };
  } catch {
    return { ok: false };
  }
}

// ---------------------------------------------------------------------------
// Push Delivery & Open/Read Receipts (Supabase + memory fallback)
// ---------------------------------------------------------------------------

const memoryReceipts = new Map<string, StoredPushReceipt>();

export async function dbInsertPushReceipt(receipt: StoredPushReceipt): Promise<void> {
  memoryReceipts.set(receipt.id, receipt);
  const cfg = getSupabaseConfig();
  if (!cfg) return;
  try {
    await fetch(`${cfg.url}/rest/v1/push_receipts?on_conflict=id`, {
      method: "POST",
      headers: buildSupabaseHeaders(cfg.key, {
        Prefer: "resolution=merge-duplicates,return=minimal",
      }),
      body: JSON.stringify({
        id: receipt.id,
        notification_id: receipt.notificationId,
        user_id: receipt.userId,
        user_name: receipt.userName,
        title: receipt.title,
        body: receipt.body,
        sent_at: receipt.sentAt,
        opened_at: receipt.openedAt ?? null,
        channel: receipt.channel,
      }),
    });
  } catch {
    // Ignore DB errors so sending never fails
  }
}

export async function dbMarkPushReceiptOpened(receiptId: string): Promise<boolean> {
  const now = Date.now();
  const mem = memoryReceipts.get(receiptId);
  if (mem && !mem.openedAt) {
    memoryReceipts.set(receiptId, { ...mem, openedAt: now });
  }
  const cfg = getSupabaseConfig();
  if (!cfg) return Boolean(mem);
  try {
    const res = await fetch(
      `${cfg.url}/rest/v1/push_receipts?id=eq.${encodeURIComponent(receiptId)}&opened_at=is.null`,
      {
        method: "PATCH",
        headers: buildSupabaseHeaders(cfg.key, { Prefer: "return=minimal" }),
        body: JSON.stringify({ opened_at: now }),
      },
    );
    return res.ok;
  } catch {
    return false;
  }
}

export async function dbMarkAllUserReceiptsOpened(userId: string): Promise<boolean> {
  const cleanId = userId.trim();
  if (!cleanId) return false;
  const now = Date.now();
  for (const [k, rec] of memoryReceipts.entries()) {
    if (rec.userId === cleanId && !rec.openedAt) {
      memoryReceipts.set(k, { ...rec, openedAt: now });
    }
  }
  const cfg = getSupabaseConfig();
  if (!cfg) return true;
  try {
    const res = await fetch(
      `${cfg.url}/rest/v1/push_receipts?user_id=eq.${encodeURIComponent(cleanId)}&opened_at=is.null`,
      {
        method: "PATCH",
        headers: buildSupabaseHeaders(cfg.key, { Prefer: "return=minimal" }),
        body: JSON.stringify({ opened_at: now }),
      },
    );
    return res.ok;
  } catch {
    return false;
  }
}

export async function dbListPushReceipts(limit = 300): Promise<StoredPushReceipt[]> {
  const cfg = getSupabaseConfig();
  if (!cfg) {
    return Array.from(memoryReceipts.values())
      .sort((a, b) => b.sentAt - a.sentAt)
      .slice(0, limit);
  }
  try {
    const safeLimit = Math.max(1, Math.min(500, Math.round(limit)));
    const res = await fetch(
      `${cfg.url}/rest/v1/push_receipts?select=*&order=sent_at.desc&limit=${safeLimit}`,
      { headers: buildSupabaseHeaders(cfg.key), cache: "no-store" },
    );
    if (!res.ok) {
      return Array.from(memoryReceipts.values())
        .sort((a, b) => b.sentAt - a.sentAt)
        .slice(0, limit);
    }
    const rows = (await res.json()) as {
      id: string;
      notification_id: string;
      user_id: string;
      user_name: string;
      title: string;
      body: string;
      sent_at: number;
      opened_at?: number | null;
      channel: string;
    }[];
    return rows.map((r) => ({
      id: r.id,
      notificationId: r.notification_id,
      userId: r.user_id,
      userName: r.user_name ?? "",
      title: r.title,
      body: r.body,
      sentAt: Number(r.sent_at),
      ...(typeof r.opened_at === "number" && r.opened_at > 0 ? { openedAt: Number(r.opened_at) } : {}),
      channel: r.channel === "fcm" ? "fcm" : "web",
    }));
  } catch {
    return Array.from(memoryReceipts.values())
      .sort((a, b) => b.sentAt - a.sentAt)
      .slice(0, limit);
  }
}
