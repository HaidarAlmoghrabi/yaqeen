export type SurahMetadata = {
  number: number;
  arabicName: string;
  englishName: string;
  revelationType: "Meccan" | "Medinan";
  ayahCount: number;
  startPage: number;
};

export type JuzMetadata = {
  number: number;
  nameAr: string;
  nameEn: string;
  surahNumber: number;
  ayahNumber: number;
  startPage: number;
};

export type QuranAyah = {
  number: number;
  numberInSurah: number;
  text: string;
};

export type QuranSurah = {
  number: number;
  name: string;
  englishName: string;
  ayahs: QuranAyah[];
};

export const QURAN_SURAHS: SurahMetadata[] = [
  [1,"الفاتحة","Al-Fatihah","Meccan",7,1],[2,"البقرة","Al-Baqarah","Medinan",286,2],[3,"آل عمران","Ali 'Imran","Medinan",200,50],[4,"النساء","An-Nisa","Medinan",176,77],[5,"المائدة","Al-Ma'idah","Medinan",120,106],[6,"الأنعام","Al-An'am","Meccan",165,128],[7,"الأعراف","Al-A'raf","Meccan",206,151],[8,"الأنفال","Al-Anfal","Medinan",75,177],[9,"التوبة","At-Tawbah","Medinan",129,187],[10,"يونس","Yunus","Meccan",109,208],
  [11,"هود","Hud","Meccan",123,221],[12,"يوسف","Yusuf","Meccan",111,235],[13,"الرعد","Ar-Ra'd","Medinan",43,249],[14,"إبراهيم","Ibrahim","Meccan",52,255],[15,"الحجر","Al-Hijr","Meccan",99,262],[16,"النحل","An-Nahl","Meccan",128,267],[17,"الإسراء","Al-Isra","Meccan",111,282],[18,"الكهف","Al-Kahf","Meccan",110,293],[19,"مريم","Maryam","Meccan",98,305],[20,"طه","Ta-Ha","Meccan",135,312],
  [21,"الأنبياء","Al-Anbiya","Meccan",112,322],[22,"الحج","Al-Hajj","Medinan",78,332],[23,"المؤمنون","Al-Mu'minun","Meccan",118,342],[24,"النور","An-Nur","Medinan",64,350],[25,"الفرقان","Al-Furqan","Meccan",77,359],[26,"الشعراء","Ash-Shu'ara","Meccan",227,367],[27,"النمل","An-Naml","Meccan",93,377],[28,"القصص","Al-Qasas","Meccan",88,385],[29,"العنكبوت","Al-Ankabut","Meccan",69,396],[30,"الروم","Ar-Rum","Meccan",60,404],
  [31,"لقمان","Luqman","Meccan",34,411],[32,"السجدة","As-Sajdah","Meccan",30,415],[33,"الأحزاب","Al-Ahzab","Medinan",73,418],[34,"سبأ","Saba","Meccan",54,428],[35,"فاطر","Fatir","Meccan",45,434],[36,"يس","Ya-Sin","Meccan",83,440],[37,"الصافات","As-Saffat","Meccan",182,446],[38,"ص","Sad","Meccan",88,453],[39,"الزمر","Az-Zumar","Meccan",75,458],[40,"غافر","Ghafir","Meccan",85,467],
  [41,"فصلت","Fussilat","Meccan",54,477],[42,"الشورى","Ash-Shuraa","Meccan",53,483],[43,"الزخرف","Az-Zukhruf","Meccan",89,489],[44,"الدخان","Ad-Dukhan","Meccan",59,496],[45,"الجاثية","Al-Jathiyah","Meccan",37,499],[46,"الأحقاف","Al-Ahqaf","Meccan",35,502],[47,"محمد","Muhammad","Medinan",38,507],[48,"الفتح","Al-Fath","Medinan",29,511],[49,"الحجرات","Al-Hujurat","Medinan",18,515],[50,"ق","Qaf","Meccan",45,518],
  [51,"الذاريات","Adh-Dhariyat","Meccan",60,520],[52,"الطور","At-Tur","Meccan",49,523],[53,"النجم","An-Najm","Meccan",62,526],[54,"القمر","Al-Qamar","Meccan",55,528],[55,"الرحمن","Ar-Rahman","Medinan",78,531],[56,"الواقعة","Al-Waqi'ah","Meccan",96,534],[57,"الحديد","Al-Hadid","Medinan",29,537],[58,"المجادلة","Al-Mujadilah","Medinan",22,542],[59,"الحشر","Al-Hashr","Medinan",24,545],[60,"الممتحنة","Al-Mumtahanah","Medinan",13,549],
  [61,"الصف","As-Saff","Medinan",14,551],[62,"الجمعة","Al-Jumu'ah","Medinan",11,553],[63,"المنافقون","Al-Munafiqun","Medinan",11,554],[64,"التغابن","At-Taghabun","Medinan",18,556],[65,"الطلاق","At-Talaq","Medinan",12,558],[66,"التحريم","At-Tahrim","Medinan",12,560],[67,"الملك","Al-Mulk","Meccan",30,562],[68,"القلم","Al-Qalam","Meccan",52,564],[69,"الحاقة","Al-Haqqah","Meccan",52,566],[70,"المعارج","Al-Ma'arij","Meccan",44,568],
  [71,"نوح","Nuh","Meccan",28,570],[72,"الجن","Al-Jinn","Meccan",28,572],[73,"المزمل","Al-Muzzammil","Meccan",20,574],[74,"المدثر","Al-Muddaththir","Meccan",56,575],[75,"القيامة","Al-Qiyamah","Meccan",40,577],[76,"الإنسان","Al-Insan","Medinan",31,578],[77,"المرسلات","Al-Mursalat","Meccan",50,580],[78,"النبأ","An-Naba","Meccan",40,582],[79,"النازعات","An-Nazi'at","Meccan",46,583],[80,"عبس","Abasa","Meccan",42,585],
  [81,"التكوير","At-Takwir","Meccan",29,586],[82,"الانفطار","Al-Infitar","Meccan",19,587],[83,"المطففين","Al-Mutaffifin","Meccan",36,587],[84,"الانشقاق","Al-Inshiqaq","Meccan",25,589],[85,"البروج","Al-Buruj","Meccan",22,590],[86,"الطارق","At-Tariq","Meccan",17,591],[87,"الأعلى","Al-A'la","Meccan",19,591],[88,"الغاشية","Al-Ghashiyah","Meccan",26,592],[89,"الفجر","Al-Fajr","Meccan",30,593],[90,"البلد","Al-Balad","Meccan",20,594],
  [91,"الشمس","Ash-Shams","Meccan",15,595],[92,"الليل","Al-Layl","Meccan",21,595],[93,"الضحى","Ad-Duha","Meccan",11,596],[94,"الشرح","Ash-Sharh","Meccan",8,596],[95,"التين","At-Tin","Meccan",8,597],[96,"العلق","Al-Alaq","Meccan",19,597],[97,"القدر","Al-Qadr","Meccan",5,598],[98,"البينة","Al-Bayyinah","Medinan",8,598],[99,"الزلزلة","Az-Zalzalah","Medinan",8,599],[100,"العاديات","Al-Adiyat","Meccan",11,599],
  [101,"القارعة","Al-Qari'ah","Meccan",11,600],[102,"التكاثر","At-Takathur","Meccan",8,600],[103,"العصر","Al-Asr","Meccan",3,601],[104,"الهمزة","Al-Humazah","Meccan",9,601],[105,"الفيل","Al-Fil","Meccan",5,601],[106,"قريش","Quraysh","Meccan",4,602],[107,"الماعون","Al-Ma'un","Meccan",7,602],[108,"الكوثر","Al-Kawthar","Meccan",3,602],[109,"الكافرون","Al-Kafirun","Meccan",6,603],[110,"النصر","An-Nasr","Medinan",3,603],
  [111,"المسد","Al-Masad","Meccan",5,603],[112,"الإخلاص","Al-Ikhlas","Meccan",4,604],[113,"الفلق","Al-Falaq","Meccan",5,604],[114,"الناس","An-Nas","Meccan",6,604],
].map(([number, arabicName, englishName, revelationType, ayahCount, startPage]) => ({
  number: number as number,
  arabicName: arabicName as string,
  englishName: englishName as string,
  revelationType: revelationType as "Meccan" | "Medinan",
  ayahCount: ayahCount as number,
  startPage: startPage as number,
}));

export const QURAN_AJZA: JuzMetadata[] = [
  [1,"الجزء الأول","Juz 1",1,1,1],[2,"الجزء الثاني","Juz 2",2,142,22],[3,"الجزء الثالث","Juz 3",2,253,42],
  [4,"الجزء الرابع","Juz 4",3,93,62],[5,"الجزء الخامس","Juz 5",4,24,82],[6,"الجزء السادس","Juz 6",4,148,102],
  [7,"الجزء السابع","Juz 7",5,82,121],[8,"الجزء الثامن","Juz 8",6,111,142],[9,"الجزء التاسع","Juz 9",7,88,162],
  [10,"الجزء العاشر","Juz 10",8,41,182],[11,"الجزء الحادي عشر","Juz 11",9,93,201],[12,"الجزء الثاني عشر","Juz 12",11,6,222],
  [13,"الجزء الثالث عشر","Juz 13",12,53,242],[14,"الجزء الرابع عشر","Juz 14",15,1,262],[15,"الجزء الخامس عشر","Juz 15",17,1,282],
  [16,"الجزء السادس عشر","Juz 16",18,75,302],[17,"الجزء السابع عشر","Juz 17",21,1,322],[18,"الجزء الثامن عشر","Juz 18",23,1,342],
  [19,"الجزء التاسع عشر","Juz 19",25,21,362],[20,"الجزء العشرون","Juz 20",27,56,382],[21,"الجزء الحادي والعشرون","Juz 21",29,46,402],
  [22,"الجزء الثاني والعشرون","Juz 22",33,31,422],[23,"الجزء الثالث والعشرون","Juz 23",36,28,442],[24,"الجزء الرابع والعشرون","Juz 24",39,32,462],
  [25,"الجزء الخامس والعشرون","Juz 25",41,47,482],[26,"الجزء السادس والعشرون","Juz 26",46,1,502],[27,"الجزء السابع والعشرون","Juz 27",51,31,522],
  [28,"الجزء الثامن والعشرون","Juz 28",58,1,542],[29,"الجزء التاسع والعشرون","Juz 29",67,1,562],[30,"الجزء الثلاثون","Juz 30",78,1,582],
].map(([number, nameAr, nameEn, surahNumber, ayahNumber, startPage]) => ({
  number: number as number,
  nameAr: nameAr as string,
  nameEn: nameEn as string,
  surahNumber: surahNumber as number,
  ayahNumber: ayahNumber as number,
  startPage: startPage as number,
}));

const FULL_QURAN_CACHE = "yaqeen-quran-text-v1";
const FULL_QURAN_KEY = "https://yaqeen.local/offline/full-quran-uthmani.json";

export async function isFullQuranCachedOffline(): Promise<boolean> {
  if (typeof caches === "undefined") return false;
  try {
    const cache = await caches.open(FULL_QURAN_CACHE);
    const hit = await cache.match(FULL_QURAN_KEY);
    return Boolean(hit);
  } catch {
    return false;
  }
}

export async function downloadFullQuranOffline(): Promise<boolean> {
  if (typeof caches === "undefined") return false;
  try {
    const response = await fetch("https://api.alquran.cloud/v1/quran/quran-uthmani");
    if (!response.ok) return false;
    const payload = (await response.json()) as {
      data?: { surahs?: { number: number; name: string; englishName: string; ayahs: QuranAyah[] }[] };
    };
    const surahs = payload.data?.surahs;
    if (!Array.isArray(surahs) || surahs.length < 114) return false;

    const map: Record<number, QuranSurah> = {};
    for (const s of surahs) {
      map[s.number] = {
        number: s.number,
        name: s.name,
        englishName: s.englishName,
        ayahs: s.ayahs,
      };
    }

    const cache = await caches.open(FULL_QURAN_CACHE);
    await cache.put(
      FULL_QURAN_KEY,
      new Response(JSON.stringify(map), {
        headers: { "Content-Type": "application/json" },
      }),
    );
    return true;
  } catch {
    return false;
  }
}

async function readSurahFromFullCache(number: number): Promise<QuranSurah | null> {
  if (typeof caches === "undefined") return null;
  try {
    const cache = await caches.open(FULL_QURAN_CACHE);
    const hit = await cache.match(FULL_QURAN_KEY);
    if (!hit) return null;
    const map = (await hit.json()) as Record<number, QuranSurah>;
    return map[number] ?? null;
  } catch {
    return null;
  }
}

export async function fetchSurah(number: number): Promise<QuranSurah> {
  const cacheKey = `yaqeen:quran:surah:${number}`;
  const cached = localStorage.getItem(cacheKey);
  if (cached) {
    try { return JSON.parse(cached) as QuranSurah; } catch { localStorage.removeItem(cacheKey); }
  }
  const fromFull = await readSurahFromFullCache(number);
  if (fromFull) return fromFull;

  const response = await fetch(`https://api.alquran.cloud/v1/surah/${number}/quran-uthmani`);
  if (!response.ok) throw new Error("تعذر تحميل السورة");
  const payload = await response.json() as {
    data: { number: number; name: string; englishName: string; ayahs: QuranAyah[] };
  };
  const surah: QuranSurah = {
    number: payload.data.number,
    name: payload.data.name,
    englishName: payload.data.englishName,
    ayahs: payload.data.ayahs,
  };
  try {
    localStorage.setItem(cacheKey, JSON.stringify(surah));
  } catch {
    // Ignore localStorage quota error when full cache is already used
  }
  return surah;
}
