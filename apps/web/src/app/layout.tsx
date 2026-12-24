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
  metadataBase: new URL("https://yaqeen-44xu.onrender.com"),
  title: "يقين | القرآن الكريم والقبلة ومواقيت الصلاة",
  description: "تطبيق يقين — القرآن الكريم المزخرف، اتجاه القبلة، مواقيت الصلاة، والأذكار",
  manifest: "/manifest.json?v=6",
  appleWebApp: { capable: true, title: "يقين", statusBarStyle: "black-translucent" },
  icons: {
    icon: [
      { url: "/yaqeen-circle-192.png", sizes: "192x192", type: "image/png" },
      { url: "/yaqeen-circle-512.png", sizes: "512x512", type: "image/png" },
    ],
    apple: [{ url: "/yaqeen-apple-180.png", sizes: "180x180", type: "image/png" }],
  },
  openGraph: {
    title: "يقين | القرآن الكريم والقبلة ومواقيت الصلاة",
    description: "القرآن الكريم المزخرف، بوصلة القبلة الدقيقة، مواقيت الصلاة، الأذكار والختمة اليومية — مجاني ويعمل دون إنترنت",
    url: "https://yaqeen-44xu.onrender.com",
    siteName: "يقين",
    locale: "ar_SY",
    type: "website",
    images: [
      {
        url: "/yaqeen-emblem-512.png",
        width: 512,
        height: 512,
        alt: "أيقونة تطبيق يقين",
      },
    ],
  },
  twitter: {
    card: "summary",
    title: "يقين | القرآن الكريم والقبلة ومواقيت الصلاة",
    description: "القرآن الكريم المزخرف، بوصلة القبلة الدقيقة، مواقيت الصلاة، والأذكار",
    images: ["/yaqeen-emblem-512.png"],
  },
};

export const viewport: Viewport = {
  width: "device-width",
  initialScale: 1,
  minimumScale: 1,
  maximumScale: 1,
  userScalable: false,
  viewportFit: "cover",
  themeColor: "#061A15",
};

const initScript = `(function(){try{var saved=window.localStorage.getItem("yaqeen:theme:v2");var mode=saved==="light"?"light":"dark";var cs=mode==="light"?"only light":"only dark";var tc=mode==="light"?"#F4F1E8":"#061A15";var root=document.documentElement;root.dataset.theme=mode;root.classList.toggle("dark",mode==="dark");root.classList.toggle("light",mode==="light");root.style.colorScheme=cs;root.style.backgroundColor=tc;var mcs=document.querySelector('meta[name="color-scheme"]');if(mcs)mcs.setAttribute("content",cs);var mscs=document.querySelector('meta[name="supported-color-schemes"]');if(mscs)mscs.setAttribute("content",cs);var mtc=document.querySelector('meta[name="theme-color"]');if(mtc)mtc.setAttribute("content",tc);}catch(e){}window.addEventListener("beforeinstallprompt",function(event){event.preventDefault();window.__deferredPrompt=event;window.dispatchEvent(new Event("yaqeen-install-prompt"));},{capture:true});})();`;

export default function RootLayout({ children }: Readonly<{ children: React.ReactNode }>) {
  return (
    <html lang="ar" dir="rtl" data-theme="dark" className={`${cairo.variable} ${amiri.variable} dark`} suppressHydrationWarning>
      <head>
        <meta name="mobile-web-app-capable" content="yes" />
        <meta name="color-scheme" content="only dark" />
        <meta name="supported-color-schemes" content="only dark" />
        <meta name="darkreader-lock" />
        <script dangerouslySetInnerHTML={{ __html: initScript }} />
      </head>
      <body><ServiceWorkerRegister />{children}</body>
    </html>
  );
}
