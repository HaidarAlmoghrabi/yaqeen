export type AnnouncementItem = {
  id: string;
  title: string;
  body: string;
  badge?: string;
  imageUrl?: string;
  createdAt: string;
};

export const DEFAULT_ANNOUNCEMENTS: AnnouncementItem[] = [
  {
    id: "welcome-yaqeen",
    title: "أهلاً بكم في تطبيق يقين",
    body: "رفيقك اليومي للقرآن الكريم المزخرف، اتجاه القبلة الدقيق، مواقيت الصلاة، وأذكار الصباح والمساء.",
    badge: "ترحيب",
    createdAt: "2026-12-20T08:00:00.000Z",
  },
];
