"use client";

import { ChangeEvent, FormEvent, useCallback, useEffect, useState } from "react";
import Image from "next/image";
import Link from "next/link";
import type { AnnouncementItem } from "../lib/announcements";
import { useThemeMode } from "../lib/use-theme-mode";
import { ThemeToggleButton } from "../theme-toggle";
import { SYRIA_ZONES } from "../lib/syria-zones";
import {
  SyriaLiveMap,
  type LocationHistoryPoint,
  type MapUserItem,
} from "./syria-map";
import { WinnerDrawAndSchedulerPanel } from "./winner-draw-panel";
import { SocialClicksPanel } from "./social-clicks-panel";
import { HistoricalTrackingPanel } from "./historical-tracking-panel";
import { ScheduledPushPanel } from "./scheduled-push-panel";
import { VersionsPanel } from "./versions-panel";
import type { SocialClickRow } from "../api/social-clicks/route";
import { PUSH_TEMPLATES } from "./push-templates";

const PASS_STORAGE_KEY = "yaqeen:ads-admin-pass";

async function compressImageToDataUrl(file: File): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onerror = () => reject(new Error("تعذر قراءة الصورة"));
    reader.onload = () => {
      const img = new window.Image();
      img.onerror = () => reject(new Error("صيغة الصورة غير مدعومة"));
      img.onload = () => {
        const maxWidth = 1080;
        const scale = img.width > maxWidth ? maxWidth / img.width : 1;
        const canvas = document.createElement("canvas");
        canvas.width = Math.round(img.width * scale);
        canvas.height = Math.round(img.height * scale);
        const ctx = canvas.getContext("2d");
        if (!ctx) {
          reject(new Error("تعذر معالجة الصورة"));
          return;
        }
        ctx.drawImage(img, 0, 0, canvas.width, canvas.height);
        resolve(canvas.toDataURL("image/jpeg", 0.82));
      };
      img.src = String(reader.result);
    };
    reader.readAsDataURL(file);
  });
}

export default function AdminAdsPage() {
  const { dark, toggleTheme } = useThemeMode();
  const [password, setPassword] = useState("");
  const [unlocked, setUnlocked] = useState(false);
  const [verifying, setVerifying] = useState(false);
  const [items, setItems] = useState<AnnouncementItem[]>([]);
  const [contentMode, setContentMode] = useState<"image" | "text">("image");
  const [title, setTitle] = useState("");
  const [body, setBody] = useState("");
  const [imageUrl, setImageUrl] = useState("");
  const [busy, setBusy] = useState(false);
  const [status, setStatus] = useState("");
  const [error, setError] = useState("");
  const [adminTab, setAdminTab] = useState<
    "ads" | "map" | "history" | "push" | "draw" | "social" | "versions"
  >("ads");
  const [socialClicks, setSocialClicks] = useState<SocialClickRow[]>([]);
  const [socialPersistent, setSocialPersistent] = useState<boolean | null>(null);
  const [socialLoading, setSocialLoading] = useState(false);
  const [pushTitle, setPushTitle] = useState("");
  const [pushBody, setPushBody] = useState("");
  const [pushTargetMode, setPushTargetMode] = useState<"all" | "zone" | "users">("all");
  const [pushTargetZone, setPushTargetZone] = useState("damascus");
  const [pushTargetUserIds, setPushTargetUserIds] = useState<string[]>([]);
  const [pushBusy, setPushBusy] = useState(false);
  const [pushStatus, setPushStatus] = useState("");
  const [pushError, setPushError] = useState("");
  const [pushStats, setPushStats] = useState<{
    webCount: number;
    fcmCount: number;
    totalCount: number;
    webPushConfigured: boolean;
    fcmConfigured: boolean;
  } | null>(null);
  const [pushReceipts, setPushReceipts] = useState<
    {
      id: string;
      notificationId: string;
      userId: string;
      userName: string;
      title: string;
      body: string;
      sentAt: number;
      openedAt?: number;
      channel: "web" | "fcm";
    }[]
  >([]);
  const [receiptsLoading, setReceiptsLoading] = useState(false);
  const [attachChallenge, setAttachChallenge] = useState(false);
  const [challengeTarget, setChallengeTarget] = useState(100);
  const [challengeDuration, setChallengeDuration] = useState(30);
  const [challengeReward, setChallengeReward] = useState(100);
  const [leaderboard, setLeaderboard] = useState<
    { userId: string; userName: string; points: number; challengesCompleted: number }[]
  >([]);
  const [mapUsers, setMapUsers] = useState<MapUserItem[]>([]);
  const [mapServerTime, setMapServerTime] = useState<number>(0);
  const [mapLoading, setMapLoading] = useState(false);
  const [mapDbError, setMapDbError] = useState<string | null>(null);
  const [mapPersistent, setMapPersistent] = useState<boolean | null>(null);

  const loadSocialClicks = useCallback(async (pwd: string) => {
    const trimmed = pwd.trim();
    if (!trimmed) return;
    setSocialLoading(true);
    try {
      const res = await fetch("/api/social-clicks", {
        method: "POST",
        cache: "no-store",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ action: "list", password: trimmed }),
      });
      if (!res.ok) return;
      const data = (await res.json()) as {
        items?: SocialClickRow[];
        persistent?: boolean;
      };
      setSocialClicks(data.items ?? []);
      if (typeof data.persistent === "boolean") setSocialPersistent(data.persistent);
    } catch {
      // Ignore network errors
    } finally {
      setSocialLoading(false);
    }
  }, []);

  const loadLeaderboard = useCallback(async (pwd: string) => {
    const trimmed = pwd.trim();
    if (!trimmed) return;
    try {
      const res = await fetch("/api/challenge", {
        method: "POST",
        cache: "no-store",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ action: "leaderboard", password: trimmed }),
      });
      if (!res.ok) return;
      const data = (await res.json()) as {
        items?: { userId: string; userName: string; points: number; challengesCompleted: number }[];
      };
      setLeaderboard(data.items ?? []);
    } catch {}
  }, []);

  const loadPushReceipts = useCallback(async (pwd: string) => {
    const trimmed = pwd.trim();
    if (!trimmed) return;
    setReceiptsLoading(true);
    try {
      const res = await fetch("/api/push", {
        method: "POST",
        cache: "no-store",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ action: "receipts", password: trimmed }),
      });
      if (!res.ok) return;
      const data = (await res.json()) as {
        items?: {
          id: string;
          notificationId: string;
          userId: string;
          userName: string;
          title: string;
          body: string;
          sentAt: number;
          openedAt?: number;
          channel: "web" | "fcm";
        }[];
      };
      setPushReceipts(data.items ?? []);
    } catch {
      // Ignore network errors
    } finally {
      setReceiptsLoading(false);
    }
  }, []);

  const loadPushStats = useCallback(async (pwd: string) => {
    const trimmed = pwd.trim();
    if (!trimmed) return;
    try {
      const res = await fetch("/api/push", {
        method: "POST",
        cache: "no-store",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ action: "stats", password: trimmed }),
      });
      if (!res.ok) return;
      const data = (await res.json()) as {
        webCount?: number;
        fcmCount?: number;
        totalCount?: number;
        webPushConfigured?: boolean;
        fcmConfigured?: boolean;
      };
      setPushStats({
        webCount: data.webCount ?? 0,
        fcmCount: data.fcmCount ?? 0,
        totalCount: data.totalCount ?? 0,
        webPushConfigured: Boolean(data.webPushConfigured),
        fcmConfigured: Boolean(data.fcmConfigured),
      });
    } catch {}
  }, []);

  async function handleSendPush(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const cleanedBody = pushBody.trim();
    if (!cleanedBody) {
      setPushError("يرجى كتابة نص الإشعار.");
      return;
    }
    if (pushTargetMode === "users" && pushTargetUserIds.length === 0) {
      setPushError("يرجى تحديد شخص واحد على الأقل.");
      return;
    }
    setPushBusy(true);
    setPushError("");
    setPushStatus("");
    try {
      const res = await fetch("/api/push", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          action: "send",
          password: password.trim(),
          title: pushTitle.trim(),
          body: cleanedBody,
          targetMode: pushTargetMode,
          targetZoneId: pushTargetZone,
          targetUserIds: pushTargetUserIds,
        }),
      });
      const data = (await res.json()) as {
        error?: string;
        matchedDevices?: number;
        sent?: number;
        webSent?: number;
        fcmSent?: number;
        failed?: number;
        webPushConfigured?: boolean;
        fcmConfigured?: boolean;
      };
      if (!res.ok) {
        setPushError(data.error ?? "تعذر إرسال الإشعار.");
        return;
      }
      if (attachChallenge) {
        await fetch("/api/challenge", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            action: "start",
            password: password.trim(),
            phrase: "أستغفر الله العظيم وأتوب إليه",
            targetCount: challengeTarget,
            durationMinutes: challengeDuration,
            pointsReward: challengeReward,
          }),
        }).catch(() => {});
        void loadLeaderboard(password);
      }
      if (!data.webPushConfigured && !data.fcmConfigured) {
        setPushError(
          "مفاتيح الإشعارات (VAPID / FCM) غير مضافة في Render بعد — يرجى إضافتها ليصل الإشعار والأجهزة مغلقة.",
        );
      } else {
        setPushStatus(
          `✅ تم الإرسال إلى ${data.sent ?? 0} من أصل ${data.matchedDevices ?? 0} جهاز (الويب/الآيفون: ${data.webSent ?? 0} • أندرويد APK: ${data.fcmSent ?? 0})`,
        );
      }
      void loadPushStats(password);
      void loadPushReceipts(password);
    } catch {
      setPushError("حدث خطأ في الشبكة أثناء الإرسال.");
    } finally {
      setPushBusy(false);
    }
  }

  const loadPresenceMap = useCallback(async (pwd: string) => {
    const trimmed = pwd.trim();
    if (!trimmed) return;
    setMapLoading(true);
    try {
      const res = await fetch("/api/presence", {
        method: "POST",
        cache: "no-store",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ action: "list", password: trimmed }),
      });
      if (!res.ok) return;
      const data = (await res.json()) as {
        items?: MapUserItem[];
        serverTime?: number;
        persistent?: boolean;
        dbError?: string | null;
      };
      setMapUsers(data.items ?? []);
      setMapServerTime(data.serverTime ?? Date.now());
      if (typeof data.persistent === "boolean") setMapPersistent(data.persistent);
      setMapDbError(data.dbError ?? null);
    } catch {
      // Ignore network errors while polling map.
    } finally {
      setMapLoading(false);
    }
  }, []);

  const loadUserHistory = useCallback(
    async (id: string): Promise<LocationHistoryPoint[]> => {
      const trimmed = password.trim();
      if (!trimmed || !id) return [];
      try {
        const res = await fetch("/api/presence", {
          method: "POST",
          cache: "no-store",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ action: "history", password: trimmed, id }),
        });
        if (!res.ok) return [];
        const data = (await res.json()) as { items?: LocationHistoryPoint[] };
        return data.items ?? [];
      } catch {
        return [];
      }
    },
    [password],
  );

  const renameMapUser = useCallback(
    async (id: string, firstName: string, lastName: string) => {
      const trimmed = password.trim();
      if (!trimmed || !id || !firstName.trim()) return;
      setMapLoading(true);
      try {
        const res = await fetch("/api/presence", {
          method: "POST",
          cache: "no-store",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            action: "rename",
            password: trimmed,
            id,
            firstName: firstName.trim(),
            lastName: lastName.trim(),
          }),
        });
        if (!res.ok) return;
        const data = (await res.json()) as { items?: MapUserItem[]; serverTime?: number };
        setMapUsers(data.items ?? []);
        setMapServerTime(data.serverTime ?? Date.now());
      } catch {
        // Ignore network errors while renaming.
      } finally {
        setMapLoading(false);
      }
    },
    [password],
  );

  const deleteMapUser = useCallback(async (id: string) => {
    const trimmed = password.trim();
    if (!trimmed || !id) return;
    setMapLoading(true);
    try {
      const res = await fetch("/api/presence", {
        method: "POST",
        cache: "no-store",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ action: "delete", password: trimmed, id }),
      });
      if (!res.ok) return;
      const data = (await res.json()) as { items?: MapUserItem[]; serverTime?: number };
      setMapUsers(data.items ?? []);
      setMapServerTime(data.serverTime ?? Date.now());
    } catch {
      // Ignore network errors while deleting.
    } finally {
      setMapLoading(false);
    }
  }, [password]);

  useEffect(() => {
    if (!unlocked || adminTab !== "map") return;
    void loadPresenceMap(password);
    const id = window.setInterval(() => {
      void loadPresenceMap(password);
    }, 15_000);
    return () => window.clearInterval(id);
  }, [unlocked, adminTab, password, loadPresenceMap]);

  const loadAnnouncements = useCallback(async () => {
    try {
      const res = await fetch("/api/announcements", { cache: "no-store" });
      if (!res.ok) return;
      const data = (await res.json()) as { items?: AnnouncementItem[] };
      setItems(data.items ?? []);
    } catch {
      // Ignore network errors on load.
    }
  }, []);

  // Always verify password via JSON body (UTF-8 safe — never fails on Arabic characters in headers!)
  const verifyPasswordOnServer = useCallback(async (candidate: string): Promise<boolean> => {
    const trimmed = candidate.trim();
    if (!trimmed) return false;
    try {
      const res = await fetch("/api/announcements", {
        method: "POST",
        cache: "no-store",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ action: "verify", password: trimmed }),
      });
      return res.ok;
    } catch {
      return false;
    }
  }, []);

  useEffect(() => {
    void loadAnnouncements();
    try {
      const saved = sessionStorage.getItem(PASS_STORAGE_KEY);
      if (saved) {
        setVerifying(true);
        void verifyPasswordOnServer(saved).then((ok) => {
          setVerifying(false);
          if (ok) {
            setPassword(saved);
            setUnlocked(true);
          } else {
            sessionStorage.removeItem(PASS_STORAGE_KEY);
            setUnlocked(false);
          }
        });
      }
    } catch {
      // Ignore sessionStorage errors.
    }
  }, [loadAnnouncements, verifyPasswordOnServer]);

  async function handleLoginSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const candidate = password.trim();
    if (!candidate) return;
    setVerifying(true);
    setError("");
    const ok = await verifyPasswordOnServer(candidate);
    setVerifying(false);
    if (!ok) {
      sessionStorage.removeItem(PASS_STORAGE_KEY);
      setUnlocked(false);
      setError("كلمة المرور غير صحيحة — يرجى التأكد والمحاولة مرة أخرى");
      return;
    }
    try {
      sessionStorage.setItem(PASS_STORAGE_KEY, candidate);
    } catch {}
    setUnlocked(true);
  }

  function handleLogout() {
    try {
      sessionStorage.removeItem(PASS_STORAGE_KEY);
    } catch {}
    setPassword("");
    setUnlocked(false);
    setStatus("");
    setError("");
  }

  async function handleFileChange(event: ChangeEvent<HTMLInputElement>) {
    const file = event.target.files?.[0];
    if (!file) return;
    setError("");
    try {
      const compressed = await compressImageToDataUrl(file);
      setImageUrl(compressed);
    } catch (err) {
      setError(err instanceof Error ? err.message : "تعذر تحميل الصورة");
    }
  }

  async function publishAnnouncement(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setBusy(true);
    setError("");
    setStatus("");
    try {
      const payload = {
        password: password.trim(),
        title: title.trim(),
        body: contentMode === "text" ? body.trim() : "",
        imageUrl: contentMode === "image" ? imageUrl : "",
      };
      const res = await fetch("/api/announcements", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(payload),
      });
      const data = (await res.json()) as { items?: AnnouncementItem[]; error?: string };
      if (!res.ok) {
        if (res.status === 401) {
          setUnlocked(false);
          sessionStorage.removeItem(PASS_STORAGE_KEY);
        }
        throw new Error(data.error ?? "تعذر نشر الإعلان");
      }
      setItems(data.items ?? []);
      setTitle("");
      setBody("");
      setImageUrl("");
      setStatus("تم نشر الإعلان بنجاح وسيظهر فوراً في الصفحة الرئيسية ✓");
    } catch (err) {
      setError(err instanceof Error ? err.message : "حدث خطأ غير متوقع");
    } finally {
      setBusy(false);
    }
  }

  async function deleteAnnouncement(id: string) {
    setBusy(true);
    setError("");
    setStatus("");
    try {
      const res = await fetch("/api/announcements", {
        method: "DELETE",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ id, password: password.trim() }),
      });
      const data = (await res.json()) as { items?: AnnouncementItem[]; error?: string };
      if (!res.ok) {
        if (res.status === 401) {
          setUnlocked(false);
          sessionStorage.removeItem(PASS_STORAGE_KEY);
        }
        throw new Error(data.error ?? "تعذر حذف الإعلان");
      }
      setItems(data.items ?? []);
      setStatus("تم حذف الإعلان بنجاح ✓");
    } catch (err) {
      setError(err instanceof Error ? err.message : "تعذر حذف الإعلان");
    } finally {
      setBusy(false);
    }
  }

  const canPublish =
    Boolean(title.trim()) &&
    (contentMode === "image" ? Boolean(imageUrl) : Boolean(body.trim()));

  return (
    <main className={dark ? "shell dark public-shell" : "shell light public-shell"} dir="rtl">
      <header className="public-header">
        <Link href="/" className="brand brand-button">
          <Image src="/yaqeen-emblem-512.png" width={40} height={40} alt="يقين" className="logo app-icon-rounded" />
          <div>
            <strong>لوحة إعلانات يقين</strong>
            <span>نشر إعلان بصورة أو نص بخطوة واحدة</span>
          </div>
        </Link>
        <div className="public-actions">
          <ThemeToggleButton dark={dark} label={dark ? "الوضع النهاري" : "الوضع الليلي"} compact onToggle={toggleTheme} />
          <Link href="/" className="secondary-button">العودة للتطبيق</Link>
        </div>
      </header>

      <section className="public-content admin-ads-layout">
        {!unlocked ? (
          <form className="admin-ads-card" onSubmit={(event) => void handleLoginSubmit(event)}>
            <h1>دخول إدارة الإعلانات</h1>
            <p className="muted">أدخل كلمة مرور الإدارة لنشر أو حذف الإعلانات الظاهرة في الرئيسية.</p>
            <label>
              كلمة المرور
              <input
                type="password"
                value={password}
                onChange={(event) => {
                  setPassword(event.target.value);
                  if (error) setError("");
                }}
                placeholder="أدخل كلمة المرور"
                required
              />
            </label>
            {error && <p className="error-message" role="alert">{error}</p>}
            <button type="submit" className="primary-button" disabled={verifying}>
              {verifying ? "جارٍ التحقق…" : "دخول"}
            </button>
          </form>
        ) : (
          <>
            <div className="index-segmented admin-main-tabs" role="tablist" aria-label="أقسام لوحة التحكم">
              <button
                type="button"
                role="tab"
                aria-selected={adminTab === "ads"}
                className={adminTab === "ads" ? "active" : ""}
                onClick={() => setAdminTab("ads")}
              >
                📢 الإعلانات
              </button>
              <button
                type="button"
                role="tab"
                aria-selected={adminTab === "map"}
                className={adminTab === "map" ? "active" : ""}
                onClick={() => setAdminTab("map")}
              >
                🗺️ الخريطة
              </button>
              <button
                type="button"
                role="tab"
                aria-selected={adminTab === "history"}
                className={adminTab === "history" ? "active" : ""}
                onClick={() => {
                  setAdminTab("history");
                  void loadPresenceMap(password);
                }}
              >
                📍 التتبع التاريخي
              </button>
              <button
                type="button"
                role="tab"
                aria-selected={adminTab === "push"}
                className={adminTab === "push" ? "active" : ""}
                onClick={() => {
                  setAdminTab("push");
                  void loadPresenceMap(password);
                  void loadPushStats(password);
                  void loadPushReceipts(password);
                  void loadLeaderboard(password);
                }}
              >
                🕌 إشعارات
              </button>
              <button
                type="button"
                role="tab"
                aria-selected={adminTab === "draw"}
                className={adminTab === "draw" ? "active" : ""}
                onClick={() => {
                  setAdminTab("draw");
                  void loadPresenceMap(password);
                  void loadLeaderboard(password);
                }}
              >
                🎲 السحب
              </button>
              <button
                type="button"
                role="tab"
                aria-selected={adminTab === "social"}
                className={adminTab === "social" ? "active" : ""}
                onClick={() => {
                  setAdminTab("social");
                  void loadSocialClicks(password);
                }}
              >
                📱 التواصل
              </button>
              <button
                type="button"
                role="tab"
                aria-selected={adminTab === "versions"}
                className={adminTab === "versions" ? "active" : ""}
                onClick={() => setAdminTab("versions")}
              >
                🚀 الإصدارات
              </button>
            </div>

            {adminTab === "social" ? (
              <SocialClicksPanel
                items={socialClicks}
                persistent={socialPersistent}
                loading={socialLoading}
                onRefresh={() => void loadSocialClicks(password)}
              />
            ) : adminTab === "draw" ? (
              <WinnerDrawAndSchedulerPanel
                password={password}
                users={mapUsers}
                leaderboard={leaderboard}
                onSent={() => {
                  void loadPushReceipts(password);
                  void loadPushStats(password);
                }}
              />
            ) : adminTab === "push" ? (
              <>
              <form className="admin-ads-card" onSubmit={(e) => void handleSendPush(e)}>
                <div className="settings-card-head">
                  <div>
                    <h1>🕌 إرسال إشعار أنيق للمستخدمين</h1>
                    <p className="muted" style={{ margin: "4px 0 0" }}>
                      يصل الإشعار مع أيقونة المسجد وشعار تطبيق يقين حتى لو كان التطبيق مغلقاً.
                    </p>
                  </div>
                  <button type="button" className="secondary-button" onClick={handleLogout}>
                    تسجيل الخروج
                  </button>
                </div>

                {/* Channel Readiness Status Pills */}
                <div style={{ display: "flex", flexWrap: "wrap", gap: 8 }}>
                  <span
                    style={{
                      padding: "6px 12px",
                      borderRadius: 99,
                      fontSize: 12,
                      fontWeight: 700,
                      border: "1px solid var(--border)",
                      background: pushStats?.webPushConfigured
                        ? "rgba(60, 216, 156, 0.16)"
                        : "var(--gold-bg)",
                      color: pushStats?.webPushConfigured ? "var(--green)" : "var(--gold)",
                    }}
                  >
                    🌐 Web / آيفون PWA:{" "}
                    {pushStats?.webPushConfigured
                      ? `جاهز (${pushStats.webCount} جهاز)`
                      : "بانتظار مفاتيح VAPID"}
                  </span>
                  <span
                    style={{
                      padding: "6px 12px",
                      borderRadius: 99,
                      fontSize: 12,
                      fontWeight: 700,
                      border: "1px solid var(--border)",
                      background: pushStats?.fcmConfigured
                        ? "rgba(60, 216, 156, 0.16)"
                        : "var(--gold-bg)",
                      color: pushStats?.fcmConfigured ? "var(--green)" : "var(--gold)",
                    }}
                  >
                    🤖 Android APK (FCM):{" "}
                    {pushStats?.fcmConfigured
                      ? `جاهز (${pushStats.fcmCount} جهاز)`
                      : "بانتظار ربط Firebase"}
                  </span>
                </div>

                {/* Live Notification Preview Card */}
                <div
                  style={{
                    display: "flex",
                    alignItems: "center",
                    gap: 12,
                    padding: 13,
                    borderRadius: 16,
                    border: "1.5px solid var(--gold-soft)",
                    background: "var(--surface2)",
                  }}
                >
                  <Image
                    src="/yaqeen-emblem-192.png"
                    width={46}
                    height={46}
                    alt="يقين"
                    className="app-icon-rounded"
                  />
                  <div style={{ minWidth: 0, flex: 1 }}>
                    <strong style={{ color: "var(--gold)", fontSize: 14, display: "block" }}>
                      🕌 {pushTitle.trim() || "تطبيق يقين"}
                    </strong>
                    <small style={{ color: "var(--text)", fontSize: 12.5, lineHeight: 1.5 }}>
                      {pushBody.trim() || "معاينة شكل الإشعار كما سيصل على هاتف المستخدم…"}
                    </small>
                  </div>
                </div>

                {/* Target Audience Selector */}
                <div className="index-segmented" role="tablist" aria-label="اختيار المستلمين">
                  <button
                    type="button"
                    className={pushTargetMode === "all" ? "active" : ""}
                    onClick={() => setPushTargetMode("all")}
                  >
                    الجميع
                  </button>
                  <button
                    type="button"
                    className={pushTargetMode === "zone" ? "active" : ""}
                    onClick={() => setPushTargetMode("zone")}
                  >
                    مدينة محددة
                  </button>
                  <button
                    type="button"
                    className={pushTargetMode === "users" ? "active" : ""}
                    onClick={() => setPushTargetMode("users")}
                  >
                    أشخاص محددون ({pushTargetUserIds.length})
                  </button>
                </div>

                {pushTargetMode === "zone" && (
                  <label>
                    اختر المدينة
                    <select
                      className="settings-city-select"
                      value={pushTargetZone}
                      onChange={(e) => setPushTargetZone(e.target.value)}
                    >
                      {SYRIA_ZONES.map((z) => (
                        <option key={z.id} value={z.id}>
                          {z.nameAr}
                        </option>
                      ))}
                    </select>
                  </label>
                )}

                {pushTargetMode === "users" && (
                  <div
                    style={{
                      display: "grid",
                      gap: 6,
                      maxHeight: 220,
                      overflowY: "auto",
                      padding: 10,
                      borderRadius: 13,
                      border: "1px solid var(--border)",
                      background: "var(--input-bg)",
                    }}
                  >
                    {mapUsers.length === 0 ? (
                      <small className="muted">لا يوجد مستخدمون مسجّلون بعد.</small>
                    ) : (
                      mapUsers.map((u) => {
                        const checked = pushTargetUserIds.includes(u.id);
                        return (
                          <label
                            key={u.id}
                            style={{
                              display: "flex",
                              alignItems: "center",
                              gap: 10,
                              padding: "7px 10px",
                              borderRadius: 10,
                              background: checked ? "var(--gold-bg)" : "transparent",
                              cursor: "pointer",
                              fontSize: 13,
                            }}
                          >
                            <input
                              type="checkbox"
                              checked={checked}
                              onChange={() =>
                                setPushTargetUserIds((prev) =>
                                  checked ? prev.filter((id) => id !== u.id) : [...prev, u.id],
                                )
                              }
                            />
                            <strong>{`${u.firstName} ${u.lastName}`.trim()}</strong>
                            <small className="muted">
                              {u.zoneNameAr}
                              {u.phone ? ` • ${u.phone}` : ""}
                            </small>
                          </label>
                        );
                      })
                    )}
                  </div>
                )}

                {/* Ready-made 1-tap notification templates */}
                <div style={{ display: "grid", gap: 7 }}>
                  <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", gap: 8 }}>
                    <small style={{ color: "var(--gold)", fontWeight: 800, fontSize: 12.5 }}>
                      ⚡ قوالب إشعارات جاهزة (اضغط لتعبئة العنوان والنص فوراً):
                    </small>
                    {(pushTitle || pushBody) && (
                      <button
                        type="button"
                        onClick={() => {
                          setPushTitle("");
                          setPushBody("");
                          setAttachChallenge(false);
                        }}
                        style={{
                          background: "transparent",
                          border: 0,
                          color: "var(--muted)",
                          fontSize: 11.5,
                          fontWeight: 700,
                          cursor: "pointer",
                          padding: 0,
                        }}
                      >
                        مسح ✕
                      </button>
                    )}
                  </div>
                  <div style={{ display: "flex", flexWrap: "wrap", gap: 6 }}>
                    {PUSH_TEMPLATES.map((tpl) => {
                      const active = pushTitle === tpl.title && pushBody === tpl.body;
                      return (
                        <button
                          type="button"
                          key={tpl.id}
                          onClick={() => {
                            setPushTitle(tpl.title);
                            setPushBody(tpl.body);
                            setAttachChallenge(Boolean(tpl.withChallenge));
                            setPushError("");
                          }}
                          style={{
                            padding: "6px 11px",
                            borderRadius: 999,
                            fontSize: 12,
                            fontWeight: 700,
                            border: `1px solid ${active ? "var(--gold)" : "var(--border-strong)"}`,
                            background: active ? "var(--gold-bg)" : "var(--surface2)",
                            color: active ? "var(--gold)" : "var(--heading)",
                            cursor: "pointer",
                            whiteSpace: "nowrap",
                          }}
                        >
                          {tpl.chip}
                        </button>
                      );
                    })}
                  </div>
                </div>

                <label>
                  عنوان الإشعار (اختياري)
                  <input
                    type="text"
                    value={pushTitle}
                    onChange={(e) => setPushTitle(e.target.value)}
                    placeholder="مثال: رسالة من تطبيق يقين"
                    maxLength={120}
                  />
                </label>

                <label>
                  نص الإشعار *
                  <textarea
                    rows={3}
                    value={pushBody}
                    onChange={(e) => setPushBody(e.target.value)}
                    placeholder="اكتب الكلام الذي تريد إرساله للمستخدمين…"
                    maxLength={600}
                    required
                  />
                </label>

                {/* Optional Timed Istighfar Challenge Trigger */}
                <div
                  style={{
                    display: "grid",
                    gap: 10,
                    padding: 12,
                    borderRadius: 14,
                    border: attachChallenge ? "1.5px solid var(--gold)" : "1px solid var(--border)",
                    background: attachChallenge ? "var(--gold-bg)" : "var(--surface2)",
                  }}
                >
                  <label
                    style={{
                      display: "flex",
                      alignItems: "center",
                      gap: 10,
                      cursor: "pointer",
                      fontWeight: 700,
                      color: "var(--gold)",
                    }}
                  >
                    <input
                      type="checkbox"
                      checked={attachChallenge}
                      onChange={(e) => setAttachChallenge(e.target.checked)}
                    />
                    <span>🏆 إرفاق تحدي استغفار موقوت (يكسب نقاطاً للسحب فقط خلال هذه المدة)</span>
                  </label>
                  {attachChallenge && (
                    <div
                      style={{
                        display: "grid",
                        gridTemplateColumns: "repeat(auto-fit, minmax(120px, 1fr))",
                        gap: 8,
                      }}
                    >
                      <label style={{ fontSize: 12 }}>
                        عدد الاستغفار
                        <input
                          type="number"
                          min={10}
                          max={1000}
                          value={challengeTarget}
                          onChange={(e) => setChallengeTarget(Number(e.target.value) || 100)}
                        />
                      </label>
                      <label style={{ fontSize: 12 }}>
                        مدة التحدي (دقيقة)
                        <input
                          type="number"
                          min={5}
                          max={1440}
                          value={challengeDuration}
                          onChange={(e) => setChallengeDuration(Number(e.target.value) || 30)}
                        />
                      </label>
                      <label style={{ fontSize: 12 }}>
                        النقاط المكافأة
                        <input
                          type="number"
                          min={10}
                          max={5000}
                          value={challengeReward}
                          onChange={(e) => setChallengeReward(Number(e.target.value) || 100)}
                        />
                      </label>
                    </div>
                  )}
                </div>

                {pushError && (
                  <p className="error-message" role="alert">
                    {pushError}
                  </p>
                )}
                {pushStatus && <p className="notice">{pushStatus}</p>}

                <button type="submit" className="primary-button" disabled={pushBusy}>
                  {pushBusy ? "جارٍ الإرسال…" : "🕌 إرسال الإشعار الآن"}
                </button>
              </form>

              {/* Notification Delivery & Read Receipts Log */}
              <section className="admin-ads-card">
                <div className="settings-card-head">
                  <div>
                    <h2>📊 سجل الإشعارات وحالة القراءة</h2>
                    <small className="muted">
                      يوضح لكل إشعار: كم شخصاً وصله وكم شخصاً ضغط عليه وفتحه فعلياً.
                    </small>
                  </div>
                  <button
                    type="button"
                    className="secondary-button"
                    disabled={receiptsLoading}
                    onClick={() => void loadPushReceipts(password)}
                  >
                    {receiptsLoading ? "تحديث…" : "↻ تحديث"}
                  </button>
                </div>

                {pushReceipts.length === 0 ? (
                  <p className="muted">لا توجد إشعارات مرسلة مسجّلة بعد.</p>
                ) : (
                  <div style={{ display: "grid", gap: 10, maxHeight: 420, overflowY: "auto" }}>
                    {Array.from(
                      pushReceipts.reduce((acc, r) => {
                        const list = acc.get(r.notificationId) ?? [];
                        list.push(r);
                        acc.set(r.notificationId, list);
                        return acc;
                      }, new Map<string, typeof pushReceipts>()),
                    ).map(([notifId, group]) => {
                      const first = group[0];
                      const openedCount = group.filter((r) => Boolean(r.openedAt)).length;
                      const formatNumeric = (ts: number) => {
                        const d = new Date(ts);
                        const day = String(d.getDate()).padStart(2, "0");
                        const mon = String(d.getMonth() + 1).padStart(2, "0");
                        const yr = d.getFullYear();
                        const t = new Intl.DateTimeFormat("ar-SY", {
                          hour: "2-digit",
                          minute: "2-digit",
                          hour12: true,
                          numberingSystem: "latn",
                        }).format(d);
                        return `${day}/${mon}/${yr} • ${t}`;
                      };
                      return (
                        <div
                          key={notifId}
                          style={{
                            padding: 13,
                            borderRadius: 14,
                            border: "1px solid var(--border)",
                            background: "var(--surface2)",
                            display: "grid",
                            gap: 8,
                          }}
                        >
                          <div
                            style={{
                              display: "flex",
                              flexWrap: "wrap",
                              justifyContent: "space-between",
                              alignItems: "center",
                              gap: 8,
                            }}
                          >
                            <div>
                              <strong style={{ color: "var(--gold)", fontSize: 13.5 }}>
                                {first.title}
                              </strong>
                              <small className="muted" style={{ display: "block", fontSize: 11.5 }}>
                                {formatNumeric(first.sentAt)}
                              </small>
                            </div>
                            <span
                              style={{
                                padding: "4px 10px",
                                borderRadius: 99,
                                fontSize: 11.5,
                                fontWeight: 700,
                                background: "var(--badge-bg)",
                                border: "1px solid var(--border-strong)",
                                color: "var(--heading)",
                              }}
                            >
                              تم الإرسال: {group.length} • تم الفتح: {openedCount}
                            </span>
                          </div>
                          <small style={{ color: "var(--text)", fontSize: 12.5 }}>{first.body}</small>
                          <div style={{ display: "grid", gap: 5 }}>
                            {group.map((r) => (
                              <div
                                key={r.id}
                                style={{
                                  display: "flex",
                                  flexWrap: "wrap",
                                  alignItems: "center",
                                  justifyContent: "space-between",
                                  gap: 6,
                                  padding: "6px 10px",
                                  borderRadius: 10,
                                  background: "var(--input-bg)",
                                  fontSize: 12,
                                }}
                              >
                                <strong>{r.userName || r.userId.slice(0, 8)}</strong>
                                <span
                                  style={{
                                    color: r.openedAt ? "var(--green)" : "var(--muted)",
                                    fontWeight: 700,
                                  }}
                                >
                                  {r.openedAt
                                    ? `✓ تمت القراءة (${formatNumeric(r.openedAt)})`
                                    : "⏳ لم يُفتح بعد"}
                                </span>
                              </div>
                            ))}
                          </div>
                        </div>
                      );
                    })}
                  </div>
                )}
              </section>

              {/* Points Leaderboard for Gift Draws */}
              <section className="admin-ads-card">
                <div className="settings-card-head">
                  <div>
                    <h2>🏆 لوحة النقاط والتحديات</h2>
                    <small className="muted">
                      تجميع النقاط للمستخدمين الذين أتمّوا تحديات الاستغفار في وقتها المحدّد.
                    </small>
                  </div>
                  <button
                    type="button"
                    className="secondary-button"
                    onClick={() => void loadLeaderboard(password)}
                  >
                    ↻ تحديث
                  </button>
                </div>
                {leaderboard.length === 0 ? (
                  <p className="muted">لا توجد نقاط مسجّلة بعد.</p>
                ) : (
                  <div style={{ display: "grid", gap: 6 }}>
                    {leaderboard.map((row, idx) => (
                      <div
                        key={row.userId}
                        style={{
                          display: "flex",
                          alignItems: "center",
                          justifyContent: "space-between",
                          padding: "9px 12px",
                          borderRadius: 12,
                          border: "1px solid var(--border)",
                          background: idx === 0 ? "var(--gold-bg)" : "var(--surface2)",
                        }}
                      >
                        <div style={{ display: "flex", alignItems: "center", gap: 10 }}>
                          <strong style={{ color: "var(--gold)", minWidth: 24 }}>#{idx + 1}</strong>
                          <div>
                            <strong>{row.userName || row.userId.slice(0, 8)}</strong>
                            <small className="muted" style={{ display: "block", fontSize: 11 }}>
                              أتمّ {row.challengesCompleted} تحدي
                            </small>
                          </div>
                        </div>
                        <strong style={{ color: "var(--gold)", fontSize: 14 }}>
                          ⭐ {row.points} نقطة
                        </strong>
                      </div>
                    ))}
                  </div>
                )}
              </section>
              <ScheduledPushPanel
                password={password}
                onSent={() => {
                  void loadPushReceipts(password);
                  void loadPushStats(password);
                }}
                onUseTemplate={(tplTitle, tplBody) => {
                  setPushTitle(tplTitle);
                  setPushBody(tplBody);
                  setPushError("");
                }}
              />
              </>
            ) : adminTab === "versions" ? (
              <VersionsPanel password={password} />
            ) : adminTab === "history" ? (
              <HistoricalTrackingPanel
                password={password}
                users={mapUsers}
                onRefreshUsers={() => void loadPresenceMap(password)}
              />
            ) : adminTab === "map" ? (
              <section className="admin-ads-card">
                <div className="settings-card-head">
                  <h1>خريطة سوريا — التتبع اللحظي</h1>
                  <button type="button" className="secondary-button" onClick={handleLogout}>
                    تسجيل الخروج
                  </button>
                </div>
                {mapDbError ? (
                  <p className="error-message" role="alert">
                    تنبيه قاعدة البيانات (Supabase): {mapDbError}
                  </p>
                ) : mapPersistent === false ? (
                  <p className="error-message" role="alert">
                    تعذر الاتصال بقاعدة البيانات الدائمة — يعرض حالياً الذاكرة المؤقتة فقط.
                  </p>
                ) : null}
                <SyriaLiveMap
                  users={mapUsers}
                  serverTime={mapServerTime}
                  loading={mapLoading}
                  onRefresh={() => void loadPresenceMap(password)}
                  onDeleteUser={(id) => void deleteMapUser(id)}
                  onRenameUser={(id, firstName, lastName) => void renameMapUser(id, firstName, lastName)}
                  onLoadHistory={loadUserHistory}
                />
              </section>
            ) : (
              <>
            <form className="admin-ads-card" onSubmit={publishAnnouncement}>
              <div className="settings-card-head">
                <h1>نشر إعلان جديد</h1>
                <button type="button" className="secondary-button" onClick={handleLogout}>
                  تسجيل الخروج
                </button>
              </div>

              <label>
                عنوان الإعلان
                <input
                  value={title}
                  onChange={(event) => setTitle(event.target.value)}
                  placeholder="اكتب عنوان الإعلان هنا…"
                  maxLength={140}
                  required
                />
              </label>

              <div className="index-segmented" role="tablist" aria-label="نوع الإعلان">
                <button
                  type="button"
                  role="tab"
                  aria-selected={contentMode === "image"}
                  className={contentMode === "image" ? "active" : ""}
                  onClick={() => setContentMode("image")}
                >
                  📷 رفع صورة
                </button>
                <button
                  type="button"
                  role="tab"
                  aria-selected={contentMode === "text"}
                  className={contentMode === "text" ? "active" : ""}
                  onClick={() => setContentMode("text")}
                >
                  ✍️ كتابة كلام
                </button>
              </div>

              {contentMode === "image" ? (
                <div className="admin-upload-box">
                  <label className="admin-upload-label">
                    <span>اختر صورة الإعلان من جهازك</span>
                    <input type="file" accept="image/*" onChange={(event) => void handleFileChange(event)} />
                  </label>
                  {imageUrl && (
                    <div className="admin-image-preview">
                      {/* eslint-disable-next-line @next/next/no-img-element */}
                      <img src={imageUrl} alt="معاينة الصورة" />
                      <button type="button" className="secondary-button" onClick={() => setImageUrl("")}>
                        إزالة الصورة
                      </button>
                    </div>
                  )}
                </div>
              ) : (
                <label>
                  نص الإعلان
                  <textarea
                    rows={4}
                    value={body}
                    onChange={(event) => setBody(event.target.value)}
                    placeholder="اكتب نص الإعلان هنا…"
                    maxLength={2000}
                  />
                </label>
              )}

              {error && <p className="error-message" role="alert">{error}</p>}
              {status && <p className="notice">{status}</p>}

              <button type="submit" className="primary-button" disabled={busy || !canPublish}>
                {busy ? "جارٍ النشر…" : "نشر الإعلان الآن"}
              </button>
            </form>

            <section className="admin-ads-card">
              <h2>الإعلانات المنشورة حالياً ({items.length})</h2>
              {items.length === 0 ? (
                <p className="muted">لا توجد إعلانات حالياً.</p>
              ) : (
                <div className="admin-ads-list">
                  {items.map((item) => (
                    <article key={item.id} className="admin-ad-row">
                      {item.imageUrl && (
                        // eslint-disable-next-line @next/next/no-img-element
                        <img src={item.imageUrl} alt={item.title} />
                      )}
                      <div className="admin-ad-info">
                        <strong>{item.title}</strong>
                        {item.body && <small>{item.body}</small>}
                      </div>
                      <button
                        type="button"
                        className="secondary-button danger-btn"
                        disabled={busy}
                        onClick={() => void deleteAnnouncement(item.id)}
                      >
                        حذف
                      </button>
                    </article>
                  ))}
                </div>
              )}
            </section>
              </>
            )}
          </>
        )}
      </section>
    </main>
  );
}
