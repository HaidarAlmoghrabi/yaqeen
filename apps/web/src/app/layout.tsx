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
  title: "يقين | القرآن الكريم والروزنامة",
  description: "تطبيق يقين — القرآن الكريم، مواقيت الصلاة، والروزنامة الهجرية والميلادية",
  manifest: "/manifest.json",
  appleWebApp: { capable: true, title: "يقين", statusBarStyle: "default" },
  icons: {
    icon: [
      { url: "/icon-192.png", sizes: "192x192", type: "image/png" },
      { url: "/icon-512.png", sizes: "512x512", type: "image/png" },
    ],
    apple: "/icon-192.png",
  },
};

export const viewport: Viewport = {
  colorScheme: "only light",
  viewportFit: "cover",
  themeColor: "#F6F3EB",
};

const initScript = `(function(){try{var saved=window.localStorage.getItem("yaqeen:theme")||window.localStorage.getItem("al-maher:theme");var mode=saved==="dark"?"dark":"light";var root=document.documentElement;root.dataset.theme=mode;root.classList.toggle("dark",mode==="dark");root.classList.toggle("light",mode==="light");var cs=mode==="dark"?"only dark":"only light";var tc=mode==="dark"?"#081C17":"#F6F3EB";root.style.colorScheme=cs;var mcs=document.querySelector('meta[name="color-scheme"]');if(mcs)mcs.setAttribute("content",cs);var mtc=document.querySelector('meta[name="theme-color"]');if(mtc)mtc.setAttribute("content",tc);}catch(e){}window.addEventListener("beforeinstallprompt",function(event){event.preventDefault();window.__deferredPrompt=event;window.dispatchEvent(new Event("yaqeen-install-prompt"));},{capture:true});})();`;

export default function RootLayout({ children }: Readonly<{ children: React.ReactNode }>) {
  return (
    <html lang="ar" dir="rtl" data-theme="light" className={`${cairo.variable} ${amiri.variable} light`} suppressHydrationWarning>
      <head>
        <script dangerouslySetInnerHTML={{ __html: initScript }} />
      </head>
      <body><ServiceWorkerRegister />{children}</body>
    </html>
  );
}
