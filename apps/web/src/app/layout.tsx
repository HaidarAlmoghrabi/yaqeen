import type { Metadata, Viewport } from "next";
import { Amiri, Cairo } from "next/font/google";
import { ServiceWorkerRegister } from "./service-worker-register";
import "./globals.css";

const cairo = Cairo({
  subsets: ["arabic", "latin"],
  weight: ["400", "500", "600", "700", "800"],
  variable: "--font-sans",
  display: "swap",
});

const amiri = Amiri({
  subsets: ["arabic", "latin"],
  weight: ["400", "700"],
  variable: "--font-quran",
  display: "swap",
});

export const metadata: Metadata = {
  title: "يقين | القرآن الكريم والقبلة ومواقيت الصلاة",
  description: "تطبيق يقين — القرآن الكريم المزخرف، اتجاه القبلة، مواقيت الصلاة، والأذكار",
  manifest: "/manifest.json?v=5",
  appleWebApp: { capable: true, title: "يقين", statusBarStyle: "black-translucent" },
  icons: {
    icon: [
      { url: "/yaqeen-emblem-192.png", sizes: "192x192", type: "image/png" },
      { url: "/yaqeen-emblem-512.png", sizes: "512x512", type: "image/png" },
    ],
    apple: [{ url: "/yaqeen-apple-180.png", sizes: "180x180", type: "image/png" }],
  },
};

export const viewport: Viewport = {
  colorScheme: "dark light",
  viewportFit: "cover",
  themeColor: "#061A15",
};

const initScript = `(function(){try{var saved=window.localStorage.getItem("yaqeen:theme:v2");var mode=saved==="light"?"light":"dark";var root=document.documentElement;root.dataset.theme=mode;root.classList.toggle("dark",mode==="dark");root.classList.toggle("light",mode==="light");var tc=mode==="light"?"#F4F1E8":"#061A15";root.style.colorScheme="dark light";root.style.backgroundColor=tc;var mtc=document.querySelector('meta[name="theme-color"]');if(mtc)mtc.setAttribute("content",tc);}catch(e){}window.addEventListener("beforeinstallprompt",function(event){event.preventDefault();window.__deferredPrompt=event;window.dispatchEvent(new Event("yaqeen-install-prompt"));},{capture:true});})();`;

export default function RootLayout({ children }: Readonly<{ children: React.ReactNode }>) {
  return (
    <html lang="ar" dir="rtl" data-theme="dark" className={`${cairo.variable} ${amiri.variable} dark`} suppressHydrationWarning>
      <head>
        <meta name="mobile-web-app-capable" content="yes" />
        <meta name="supported-color-schemes" content="dark light" />
        <meta name="darkreader-lock" />
        <script dangerouslySetInnerHTML={{ __html: initScript }} />
      </head>
      <body><ServiceWorkerRegister />{children}</body>
    </html>
  );
}
