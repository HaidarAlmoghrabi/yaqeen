import { timingSafeEqual } from "node:crypto";
import { NextResponse, type NextRequest } from "next/server";

export const dynamic = "force-dynamic";

export type IstighfarChallenge = {
  id: string;
  phrase: string;
  targetCount: number;
  pointsReward: number;
  startsAt: number;
  endsAt: number;
};

export type UserPointsRow = {
  userId: string;
  userName: string;
  points: number;
  challengesCompleted: number;
  updatedAt?: string;
};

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

// Memory fallbacks so the feature stays smooth even before SQL tables are created
let memActiveChallenge: IstighfarChallenge | null = null;
const memPoints = new Map<string, UserPointsRow>();
const memClaims = new Set<string>();

async function getActiveChallenge(now: number): Promise<IstighfarChallenge | null> {
  const cfg = getSupabaseConfig();
  if (cfg) {
    try {
      const res = await fetch(
        `${cfg.url}/rest/v1/istighfar_challenges?ends_at=gte.${now}&starts_at=lte.${now}&select=*&order=starts_at.desc&limit=1`,
        { headers: buildHeaders(cfg.key), cache: "no-store" },
      );
      if (res.ok) {
        const rows = (await res.json()) as {
          id: string;
          phrase: string;
          target_count: number;
          points_reward: number;
          starts_at: number;
          ends_at: number;
        }[];
        const r = rows[0];
        if (r) {
          return {
            id: r.id,
            phrase: r.phrase,
            targetCount: Number(r.target_count),
            pointsReward: Number(r.points_reward),
            startsAt: Number(r.starts_at),
            endsAt: Number(r.ends_at),
          };
        }
        return null;
      }
    } catch {
      // Fallback to memory
    }
  }
  if (memActiveChallenge && now >= memActiveChallenge.startsAt && now <= memActiveChallenge.endsAt) {
    return memActiveChallenge;
  }
  return null;
}

async function getUserPoints(userId: string): Promise<UserPointsRow> {
  const cfg = getSupabaseConfig();
  if (cfg) {
    try {
      const res = await fetch(
        `${cfg.url}/rest/v1/user_points?user_id=eq.${encodeURIComponent(userId)}&select=*&limit=1`,
        { headers: buildHeaders(cfg.key), cache: "no-store" },
      );
      if (res.ok) {
        const rows = (await res.json()) as {
          user_id: string;
          user_name: string;
          points: number;
          challenges_completed: number;
          updated_at?: string;
        }[];
        const r = rows[0];
        if (r) {
          return {
            userId: r.user_id,
            userName: r.user_name ?? "",
            points: Number(r.points),
            challengesCompleted: Number(r.challenges_completed),
            updatedAt: r.updated_at,
          };
        }
      }
    } catch {}
  }
  return memPoints.get(userId) ?? { userId, userName: "", points: 0, challengesCompleted: 0 };
}

async function hasUserClaimed(challengeId: string, userId: string): Promise<boolean> {
  const claimId = `${challengeId}_${userId}`;
  if (memClaims.has(claimId)) return true;
  const cfg = getSupabaseConfig();
  if (!cfg) return false;
  try {
    const res = await fetch(
      `${cfg.url}/rest/v1/istighfar_claims?id=eq.${encodeURIComponent(claimId)}&select=id&limit=1`,
      { headers: buildHeaders(cfg.key), cache: "no-store" },
    );
    if (res.ok) {
      const rows = (await res.json()) as { id: string }[];
      return rows.length > 0;
    }
  } catch {}
  return false;
}

export async function GET(request: NextRequest) {
  const now = Date.now();
  const userId = request.nextUrl.searchParams.get("userId")?.trim() ?? "";
  const activeChallenge = await getActiveChallenge(now);
  let alreadyClaimed = false;
  let points = 0;
  let challengesCompleted = 0;

  if (userId) {
    const stats = await getUserPoints(userId);
    points = stats.points;
    challengesCompleted = stats.challengesCompleted;
    if (activeChallenge) {
      alreadyClaimed = await hasUserClaimed(activeChallenge.id, userId);
    }
  }

  return NextResponse.json(
    {
      activeChallenge,
      alreadyClaimed,
      points,
      challengesCompleted,
      serverTime: now,
    },
    { headers: { "Cache-Control": "no-store" } },
  );
}

export async function POST(request: NextRequest) {
  let body: {
    action?: string;
    password?: string;
    userId?: string;
    userName?: string;
    challengeId?: string;
    phrase?: string;
    targetCount?: number;
    pointsReward?: number;
    durationMinutes?: number;
  };
  try {
    body = (await request.json()) as typeof body;
  } catch {
    return NextResponse.json({ error: "بيانات غير صالحة" }, { status: 400 });
  }

  const now = Date.now();

  // 1) Public user completes an active timed challenge
  if (body.action === "complete") {
    const userId = (body.userId ?? "").trim().slice(0, 64);
    const userName = (body.userName ?? "").trim().slice(0, 60);
    const challengeId = (body.challengeId ?? "").trim().slice(0, 64);
    if (!userId || !challengeId) {
      return NextResponse.json({ error: "بيانات التحدي ناقصة" }, { status: 400 });
    }

    const active = await getActiveChallenge(now);
    if (!active || active.id !== challengeId) {
      return NextResponse.json(
        { error: "انتهى وقت التحدي — لا تُحتسب النقاط خارج وقت الإشعار." },
        { status: 409 },
      );
    }

    const claimed = await hasUserClaimed(challengeId, userId);
    if (claimed) {
      const current = await getUserPoints(userId);
      return NextResponse.json({
        ok: true,
        alreadyClaimed: true,
        points: current.points,
        challengesCompleted: current.challengesCompleted,
      });
    }

    const claimId = `${challengeId}_${userId}`;
    memClaims.add(claimId);

    const prev = await getUserPoints(userId);
    const nextRow: UserPointsRow = {
      userId,
      userName: userName || prev.userName,
      points: prev.points + active.pointsReward,
      challengesCompleted: prev.challengesCompleted + 1,
      updatedAt: new Date(now).toISOString(),
    };
    memPoints.set(userId, nextRow);

    const cfg = getSupabaseConfig();
    if (cfg) {
      try {
        await fetch(`${cfg.url}/rest/v1/istighfar_claims?on_conflict=id`, {
          method: "POST",
          headers: buildHeaders(cfg.key, { Prefer: "resolution=merge-duplicates,return=minimal" }),
          body: JSON.stringify({
            id: claimId,
            challenge_id: challengeId,
            user_id: userId,
            points_awarded: active.pointsReward,
            claimed_at: now,
          }),
        });
        await fetch(`${cfg.url}/rest/v1/user_points?on_conflict=user_id`, {
          method: "POST",
          headers: buildHeaders(cfg.key, { Prefer: "resolution=merge-duplicates,return=minimal" }),
          body: JSON.stringify({
            user_id: nextRow.userId,
            user_name: nextRow.userName,
            points: nextRow.points,
            challenges_completed: nextRow.challengesCompleted,
            updated_at: nextRow.updatedAt,
          }),
        });
      } catch {
        // Ignore DB error if tables aren't created yet
      }
    }

    return NextResponse.json({
      ok: true,
      pointsAwarded: active.pointsReward,
      points: nextRow.points,
      challengesCompleted: nextRow.challengesCompleted,
    });
  }

  // 1b) Public: Award daily streak (+10) or daily gift box (+5) points once per day
  if (body.action === "award_daily") {
    const userId = (body.userId ?? "").trim().slice(0, 64);
    const userName = (body.userName ?? "").trim().slice(0, 100);
    const rawKind = (body as { kind?: string }).kind;
    const rawDayKey = String((body as { dayKey?: string }).dayKey ?? "").trim().slice(0, 20);
    if (!userId || (rawKind !== "streak" && rawKind !== "gift") || !/^\d{4}-\d{2}-\d{2}$/.test(rawDayKey)) {
      return NextResponse.json({ error: "بيانات غير مكتملة" }, { status: 400 });
    }
    const reward = rawKind === "streak" ? 10 : 5;
    const claimId = `daily_${rawKind}_${rawDayKey}`;
    const already = await hasUserClaimed(claimId, userId);
    const prev = await getUserPoints(userId);
    if (already) {
      return NextResponse.json({
        ok: true,
        alreadyClaimed: true,
        pointsAwarded: 0,
        points: prev.points,
      });
    }

    const fullClaimId = `${claimId}_${userId}`;
    memClaims.add(fullClaimId);

    const nextRow: UserPointsRow = {
      userId,
      userName: userName || prev.userName,
      points: prev.points + reward,
      challengesCompleted: prev.challengesCompleted,
      updatedAt: new Date(now).toISOString(),
    };
    memPoints.set(userId, nextRow);

    const cfg = getSupabaseConfig();
    if (cfg) {
      try {
        await fetch(`${cfg.url}/rest/v1/istighfar_claims?on_conflict=id`, {
          method: "POST",
          headers: buildHeaders(cfg.key, { Prefer: "resolution=merge-duplicates,return=minimal" }),
          body: JSON.stringify({
            id: fullClaimId,
            challenge_id: claimId,
            user_id: userId,
            points_awarded: reward,
            claimed_at: now,
          }),
        });
        await fetch(`${cfg.url}/rest/v1/user_points?on_conflict=user_id`, {
          method: "POST",
          headers: buildHeaders(cfg.key, { Prefer: "resolution=merge-duplicates,return=minimal" }),
          body: JSON.stringify({
            user_id: nextRow.userId,
            user_name: nextRow.userName,
            points: nextRow.points,
            challenges_completed: nextRow.challengesCompleted,
            updated_at: nextRow.updatedAt,
          }),
        });
      } catch {
        // Keep memory fallback
      }
    }

    return NextResponse.json({
      ok: true,
      pointsAwarded: reward,
      points: nextRow.points,
    });
  }

  // Admin actions require password
  if (!verifyPasswordValue(body.password ?? "")) {
    return NextResponse.json({ error: "كلمة مرور الإدارة غير صحيحة" }, { status: 401 });
  }

  // 2) Admin starts a new timed Istighfar challenge window
  if (body.action === "start") {
    const targetCount = Math.max(10, Math.min(1000, Math.round(Number(body.targetCount) || 100)));
    const pointsReward = Math.max(10, Math.min(5000, Math.round(Number(body.pointsReward) || 100)));
    const durationMin = Math.max(5, Math.min(1440, Math.round(Number(body.durationMinutes) || 30)));
    const phrase =
      (body.phrase ?? "").trim().slice(0, 120) || "أستغفر الله العظيم وأتوب إليه";
    const challenge: IstighfarChallenge = {
      id: `ch_${now}_${Math.random().toString(36).slice(2, 7)}`,
      phrase,
      targetCount,
      pointsReward,
      startsAt: now,
      endsAt: now + durationMin * 60_000,
    };
    memActiveChallenge = challenge;

    const cfg = getSupabaseConfig();
    if (cfg) {
      try {
        await fetch(`${cfg.url}/rest/v1/istighfar_challenges`, {
          method: "POST",
          headers: buildHeaders(cfg.key, { Prefer: "return=minimal" }),
          body: JSON.stringify({
            id: challenge.id,
            phrase: challenge.phrase,
            target_count: challenge.targetCount,
            points_reward: challenge.pointsReward,
            starts_at: challenge.startsAt,
            ends_at: challenge.endsAt,
          }),
        });
      } catch {}
    }

    return NextResponse.json({ ok: true, challenge });
  }

  // 3) Admin fetches points leaderboard
  if (body.action === "leaderboard") {
    const cfg = getSupabaseConfig();
    if (cfg) {
      try {
        const res = await fetch(
          `${cfg.url}/rest/v1/user_points?select=*&order=points.desc&limit=200`,
          { headers: buildHeaders(cfg.key), cache: "no-store" },
        );
        if (res.ok) {
          const rows = (await res.json()) as {
            user_id: string;
            user_name: string;
            points: number;
            challenges_completed: number;
            updated_at?: string;
          }[];
          return NextResponse.json({
            items: rows.map((r) => ({
              userId: r.user_id,
              userName: r.user_name ?? "",
              points: Number(r.points),
              challengesCompleted: Number(r.challenges_completed),
              updatedAt: r.updated_at,
            })),
          });
        }
      } catch {}
    }
    const items = Array.from(memPoints.values()).sort((a, b) => b.points - a.points);
    return NextResponse.json({ items });
  }

  return NextResponse.json({ error: "إجراء غير مدعوم" }, { status: 400 });
}
