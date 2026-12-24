"use client";

import Link from "next/link";
import Image from "next/image";
import { useThemeMode } from "../lib/use-theme-mode";
import { ThemeToggleButton } from "../theme-toggle";
import { SOCIAL_LINKS } from "../components/social-icons";

export default function PrivacyPage() {
  const { dark, toggleTheme } = useThemeMode();

  return (
    <main className={dark ? "shell dark public-shell" : "shell light public-shell"} dir="rtl">
      <header className="public-header">
        <Link href="/" className="brand brand-button">
          <Image src="/yaqeen-emblem-512.png" width={38} height={38} alt="يقين" className="logo app-icon-rounded" />
          <div>
            <strong>تطبيق يقين</strong>
            <span>سياسة الخصوصية وشروط الاستخدام</span>
          </div>
        </Link>
        <div className="public-actions">
          <ThemeToggleButton dark={dark} label={dark ? "الوضع النهاري" : "الوضع الليلي"} compact onToggle={toggleTheme} />
          <Link href="/" className="secondary-button">العودة</Link>
        </div>
      </header>

      <section className="public-content" style={{ maxWidth: 760, margin: "0 auto", padding: "18px 14px 42px", display: "grid", gap: 14 }}>
        <article className="admin-ads-card" style={{ display: "grid", gap: 14, lineHeight: 1.85 }}>
          <div>
            <h1 style={{ margin: "0 0 6px", fontSize: 22, color: "var(--gold)" }}>
              سياسة الخصوصية وشروط الاستخدام
            </h1>
            <small className="muted">آخر تحديث: ديسمبر 2026 — تطبيق يقين الإسلامي</small>
          </div>

          <section>
            <h2 style={{ fontSize: 16, margin: "0 0 6px", color: "var(--heading)" }}>1. المقدمة</h2>
            <p className="muted" style={{ margin: 0 }}>
              يحترم تطبيق <strong>يقين</strong> خصوصية مستخدميه ويلتزم بحماية البيانات الشخصية وفق أعلى معايير الأمان والتشفير (SSL/HTTPS).
            </p>
          </section>

          <section>
            <h2 style={{ fontSize: 16, margin: "0 0 6px", color: "var(--heading)" }}>2. البيانات التي نجمعها</h2>
            <ul className="muted" style={{ margin: 0, paddingInlineStart: 20 }}>
              <li><strong>الموقع الجغرافي:</strong> يُستخدم فقط لحساب مواقيت الصلاة الدقيقة واتجاه القبلة حسب مدينتك.</li>
              <li><strong>بيانات السحوبات الاختيارية:</strong> الاسم، رقم الهاتف، الجنس، والعمر عند تسجيل المستخدم بمحض إرادته للدخول في السحوبات والمسابقات.</li>
              <li><strong>رموز الإشعارات:</strong> لإرسال تنبيهات الأذان والأذكار وتحدي الاستغفار عند موافقتك.</li>
            </ul>
          </section>

          <section>
            <h2 style={{ fontSize: 16, margin: "0 0 6px", color: "var(--heading)" }}>3. أمان البيانات وعدم مشاركتها</h2>
            <p className="muted" style={{ margin: 0 }}>
              لا نقوم ببيع أو مشاركة أي بيانات شخصية مع أطراف خارجية. يتم حفظ بياناتك عبر اتصال مشفّر وآمن، ويمكنك طلب تعديل أو حذف بياناتك في أي وقت عبر التواصل مع فريق الدعم الفني.
            </p>
          </section>

          <section>
            <h2 style={{ fontSize: 16, margin: "0 0 6px", color: "var(--heading)" }}>4. شروط الاستخدام</h2>
            <p className="muted" style={{ margin: 0 }}>
              تطبيق يقين مجاني وصدقة جارية لنشر القرآن الكريم والأذكار ومواقيت الصلاة. باستخدامك للتطبيق فإنك توافق على استخدامه بشكل لائق وقانوني.
            </p>
          </section>

          <section>
            <h2 style={{ fontSize: 16, margin: "0 0 6px", color: "var(--heading)" }}>5. التواصل وحذف البيانات</h2>
            <p className="muted" style={{ margin: "0 0 10px" }}>
              للاستفسار أو طلب حذف بياناتك من السحوبات والنظام، يمكنك التواصل مباشرة مع الإدارة عبر واتساب:
            </p>
            <a
              href={SOCIAL_LINKS.whatsapp}
              target="_blank"
              rel="noopener noreferrer"
              className="primary-button"
              style={{ display: "inline-flex", width: "fit-content", textDecoration: "none" }}
            >
              تواصل عبر واتساب
            </a>
          </section>
        </article>
      </section>
    </main>
  );
}
