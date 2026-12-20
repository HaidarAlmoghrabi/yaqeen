export type QuranReciter = {
  id: string;
  name: string;
  baseUrl: string;
  /** Optional list of Surah numbers not recorded by this reciter (auto-falls back cleanly). */
  missingSurahs?: number[];
};

export const QURAN_RECITERS: QuranReciter[] = [
  { id: "islam", name: "إسلام صبحي", baseUrl: "https://cdn.mp3quran.net/audio/islam-sobhi/r1/", missingSurahs: [37, 39, 40, 45, 65] },
  { id: "yasser", name: "ياسر الدوسري", baseUrl: "https://cdn.mp3quran.net/audio/yasser-dosari/r1/" },
  { id: "afs", name: "مشاري العفاسي", baseUrl: "https://server8.mp3quran.net/afs/" },
  { id: "maher", name: "ماهر المعيقلي", baseUrl: "https://server12.mp3quran.net/maher/" },
  { id: "husr", name: "محمود خليل الحصري", baseUrl: "https://server13.mp3quran.net/husr/" },
  { id: "minsh", name: "محمد صديق المنشاوي", baseUrl: "https://server10.mp3quran.net/minsh/" },
  { id: "basit", name: "عبد الباسط عبد الصمد", baseUrl: "https://server7.mp3quran.net/basit/" },
];

export function resolveReciterForSurah(reciter: QuranReciter, surah: number): {
  reciter: QuranReciter;
  fellBack: boolean;
} {
  if (reciter.missingSurahs?.includes(surah)) {
    const fallback = QURAN_RECITERS.find((r) => r.id === "yasser") ?? QURAN_RECITERS[0];
    return { reciter: fallback, fellBack: true };
  }
  return { reciter, fellBack: false };
}

export function quranAudioUrl(reciter: QuranReciter, surah: number) {
  const { reciter: resolved } = resolveReciterForSurah(reciter, surah);
  return `${resolved.baseUrl}${String(surah).padStart(3, "0")}.mp3`;
}

export function formatAudioDuration(seconds: number) {
  const totalSeconds = Math.max(0, Math.floor(seconds));
  const hours = Math.floor(totalSeconds / 3600);
  const minutes = Math.floor((totalSeconds % 3600) / 60);
  const remainingSeconds = totalSeconds % 60;
  const clock = `${String(minutes).padStart(2, "0")}:${String(remainingSeconds).padStart(2, "0")}`;
  return hours ? `${hours}:${clock}` : clock;
}
