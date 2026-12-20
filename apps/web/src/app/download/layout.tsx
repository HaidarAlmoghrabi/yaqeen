import type { Metadata } from "next";

export const metadata: Metadata = {
  title: "تثبيت تطبيق يقين | القرآن الكريم والقبلة ومواقيت الصلاة",
  description: "حمّل وثبّت تطبيق يقين مجاناً للأندرويد والآيفون — القرآن الكريم المزخرف، بوصلة القبلة، مواقيت الصلاة، والأذكار",
  openGraph: {
    title: "تثبيت تطبيق يقين | القرآن الكريم والقبلة ومواقيت الصلاة",
    description: "حمّل وثبّت تطبيق يقين مجاناً للأندرويد والآيفون — القرآن الكريم المزخرف، بوصلة القبلة، مواقيت الصلاة، والأذكار",
    url: "https://yaqeen-44xu.onrender.com/download",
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
    title: "تثبيت تطبيق يقين | القرآن الكريم والقبلة ومواقيت الصلاة",
    description: "القرآن الكريم المزخرف، بوصلة القبلة، مواقيت الصلاة، والأذكار — مجاني ويعمل دون إنترنت",
    images: ["/yaqeen-emblem-512.png"],
  },
};

export default function DownloadLayout({ children }: Readonly<{ children: React.ReactNode }>) {
  return children;
}
