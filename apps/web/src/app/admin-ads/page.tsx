"use client";

import { ChangeEvent, FormEvent, useCallback, useEffect, useState } from "react";
import Image from "next/image";
import Link from "next/link";
import type { AnnouncementItem } from "../lib/announcements";
import { useThemeMode } from "../lib/use-theme-mode";
import { ThemeToggleButton } from "../theme-toggle";
import { SyriaLiveMap, type MapUserItem, type RoutePointItem } from "./syria-map";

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
  const [adminTab, setAdminTab] = useState<"ads" | "map">("ads");
  const [mapUsers, setMapUsers] = useState<MapUserItem[]>([]);
  const [mapServerTime, setMapServerTime] = useState<number>(0);
  const [mapLoading, setMapLoading] = useState(false);
  const [showRouteToggle, setShowRouteToggle] = useState(false);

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
        showRouteToggle?: boolean;
      };
      setMapUsers(data.items ?? []);
      setMapServerTime(data.serverTime ?? Date.now());
      if (typeof data.showRouteToggle === "boolean") {
        setShowRouteToggle(data.showRouteToggle);
      }
    } catch {
      // Ignore network errors while polling map.
    } finally {
      setMapLoading(false);
    }
  }, []);

  const toggleRouteVisibility = useCallback(async () => {
    const trimmed = password.trim();
    if (!trimmed) return;
    const next = !showRouteToggle;
    setMapLoading(true);
    try {
      const res = await fetch("/api/presence", {
        method: "POST",
        cache: "no-store",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ action: "set-route-toggle", password: trimmed, showRouteToggle: next }),
      });
      if (!res.ok) return;
      const data = (await res.json()) as { showRouteToggle?: boolean };
      if (typeof data.showRouteToggle === "boolean") {
        setShowRouteToggle(data.showRouteToggle);
      }
    } catch {
      // Ignore network errors.
    } finally {
      setMapLoading(false);
    }
  }, [password, showRouteToggle]);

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

  const loadUserRoute = useCallback(async (userId: string, fromMs?: number, toMs?: number): Promise<RoutePointItem[]> => {
    const trimmed = password.trim();
    if (!trimmed || !userId) return [];
    try {
      const res = await fetch("/api/presence", {
        method: "POST",
        cache: "no-store",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ action: "route", password: trimmed, userId, fromMs, toMs }),
      });
      if (!res.ok) return [];
      const data = (await res.json()) as { points?: RoutePointItem[] };
      return data.points ?? [];
    } catch {
      return [];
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
                📢 إدارة الإعلانات
              </button>
              <button
                type="button"
                role="tab"
                aria-selected={adminTab === "map"}
                className={adminTab === "map" ? "active" : ""}
                onClick={() => setAdminTab("map")}
              >
                🗺️ خريطة سوريا والمستخدمين
              </button>
            </div>

            {adminTab === "map" ? (
              <section className="admin-ads-card">
                <div className="settings-card-head">
                  <h1>خريطة سوريا — التتبع اللحظي</h1>
                  <button type="button" className="secondary-button" onClick={handleLogout}>
                    تسجيل الخروج
                  </button>
                </div>
                <div className="pre-prayer-setting-row">
                  <div>
                    <strong>إظهار زر «مشاركة مسار التوزيع» في الإعدادات</strong>
                    <small>
                      عند الإغلاق يُخفى الزر عن عامة المستخدمين؛ وعند الفتح يظهر ليتمكّن السائقون من تفعيل مشاركة المسار.
                    </small>
                  </div>
                  <button
                    type="button"
                    role="switch"
                    aria-checked={showRouteToggle}
                    className={`pre-prayer-switch ${showRouteToggle ? "on" : ""}`}
                    disabled={mapLoading}
                    onClick={() => void toggleRouteVisibility()}
                  >
                    {showRouteToggle ? "ظاهر ✓" : "مخفي"}
                  </button>
                </div>
                <SyriaLiveMap
                  users={mapUsers}
                  serverTime={mapServerTime}
                  loading={mapLoading}
                  onRefresh={() => void loadPresenceMap(password)}
                  onDeleteUser={(id) => void deleteMapUser(id)}
                  onLoadRoute={loadUserRoute}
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
