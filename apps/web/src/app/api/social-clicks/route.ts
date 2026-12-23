import { timingSafeEqual } from "node:crypto";
import { NextResponse, type NextRequest } from "next/server";

export const dynamic = "force-dynamic";

export type SocialPlatform = "instagram" | "whatsapp" | "telegram";

export type SocialClickRow = {
  id: string;
  userId: string;
  userName: string;
  platform: SocialPlatform;
  source: string;
  clickedAt: number;
};

const VALID_PLATFORMS = new Set<SocialPlatform>(["instagram", "whatsapp", "telegram"]);

// Memory fallback if Supabase table isn't created yet
const memClicks: SocialClickRow[] = [];

function getSupabaseConfig(): { url: string; key: string } | null {
  const url = process.env.SUPABASE_URL?.trim().replace(/\/+$/, "");
  const key = process.env.SUPABASE_SERVICE_ROLE_KEY?.trim();
  if (!url || !key) return null;
  return { url, key };
}

function buildHeaders(key: string, extra?: Record<string, string>): HeadersInit {
  const isJwt = key.startsWith("eyJ");
  return {
    apikey: key,
    ...(isJwt ? { Authorization: `Bearer ${key}` } : {}),
    "Content-Type": "application/json",
    ...extra,
  };
}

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

async function saveClick(row: SocialClickRow): Promise<boolean> {
  memClicks.unshift(row);
  if (memClicks.length > 500) memClicks.length = 500;

  const cfg = getSupabaseConfig();
  if (!cfg) return false;

  try {
    const res = await fetch(`${cfg.url}/rest/v1/social_clicks`, {
      method: "POST",
      headers: buildHeaders(cfg.key, { Prefer: "return=minimal" }),
      body: JSON.stringify({
        id: row.id,
        user_id: row.userId,
        user_name: row.userName,
        platform: row.platform,
        source: row.source,
        clicked_at: row.clickedAt,
      }),
    });
    return res.ok;
  } catch {
    return false;
  }
}

async function listClicks(): Promise<{ items: SocialClickRow[]; persistent: boolean }> {
  const cfg = getSupabaseConfig();
  if (cfg) {
    try {
      const res = await fetch(
        `${cfg.url}/rest/v1/social_clicks?select=*&order=clicked_at.desc&limit=500`,
        { headers: buildHeaders(cfg.key), cache: "no-store" },
      );
      if (res.ok) {
        const rows = (await res.json()) as {
          id: string;
          user_id: string;
          user_name: string;
          platform: string;
          source: string;
          clicked_at: number;
        }[];
        const items: SocialClickRow[] = rows
          .filter((r) => VALID_PLATFORMS.has(r.platform as SocialPlatform))
          .map((r) => ({
            id: r.id,
            userId: r.user_id,
            userName: r.user_name ?? "",
            platform: r.platform as SocialPlatform,
            source: r.source ?? "",
            clickedAt: Number(r.clicked_at),
          }));
        return { items, persistent: true };
      }
    } catch {
      // Fallback to memory
    }
  }
  return { items: [...memClicks], persistent: false };
}

export async function POST(req: NextRequest) {
  try {
    const body = (await req.json()) as {
      action?: string;
      password?: string;
      userId?: string;
      userName?: string;
      platform?: string;
      source?: string;
    };

    const action = body.action ?? "track";

    if (action === "list") {
      if (!verifyPasswordValue(body.password ?? "")) {
        return NextResponse.json({ error: "كلمة المرور غير صحيحة" }, { status: 401 });
      }
      const { items, persistent } = await listClicks();
      return NextResponse.json({ items, persistent });
    }

    const platform = String(body.platform ?? "").toLowerCase() as SocialPlatform;
    if (!VALID_PLATFORMS.has(platform)) {
      return NextResponse.json({ error: "Invalid platform" }, { status: 400 });
    }

    const userId = String(body.userId ?? "anonymous").slice(0, 120) || "anonymous";
    const userName = String(body.userName ?? "").trim().slice(0, 120) || "زائر غير مسجّل";
    const source = String(body.source ?? "app").slice(0, 40);

    const row: SocialClickRow = {
      id: `sc-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`,
      userId,
      userName,
      platform,
      source,
      clickedAt: Date.now(),
    };

    const persisted = await saveClick(row);
    return NextResponse.json({ ok: true, persisted });
  } catch {
    return NextResponse.json({ error: "Invalid request" }, { status: 400 });
  }
}
