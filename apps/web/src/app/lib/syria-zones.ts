export type SyriaZone = {
  id: string;
  nameAr: string;
  nameEn: string;
  lat: number;
  lon: number;
};

// Geographic bounding box covering Syria strictly
export const SYRIA_BOUNDS = {
  minLat: 32.1,
  maxLat: 37.38,
  minLon: 35.55,
  maxLon: 42.45,
};

export const SYRIA_ZONES: SyriaZone[] = [
  { id: "damascus", nameAr: "دمشق", nameEn: "Damascus", lat: 33.5138, lon: 36.2765 },
  { id: "rif-dimashq", nameAr: "ريف دمشق", nameEn: "Rif Dimashq", lat: 33.58, lon: 36.55 },
  { id: "aleppo", nameAr: "حلب", nameEn: "Aleppo", lat: 36.2021, lon: 37.1343 },
  { id: "homs", nameAr: "حمص", nameEn: "Homs", lat: 34.7324, lon: 36.7137 },
  { id: "hama", nameAr: "حماة", nameEn: "Hama", lat: 35.1318, lon: 36.7578 },
  { id: "latakia", nameAr: "اللاذقية", nameEn: "Latakia", lat: 35.5317, lon: 35.7918 },
  { id: "tartus", nameAr: "طرطوس", nameEn: "Tartus", lat: 34.8959, lon: 35.8867 },
  { id: "idlib", nameAr: "إدلب", nameEn: "Idlib", lat: 35.9306, lon: 36.6339 },
  { id: "daraa", nameAr: "درعا", nameEn: "Daraa", lat: 32.6189, lon: 36.1021 },
  { id: "sweida", nameAr: "السويداء", nameEn: "As-Suwayda", lat: 32.7089, lon: 36.5695 },
  { id: "quneitra", nameAr: "القنيطرة", nameEn: "Quneitra", lat: 33.1259, lon: 35.8246 },
  { id: "deir-ez-zor", nameAr: "دير الزور", nameEn: "Deir ez-Zor", lat: 35.3359, lon: 40.1408 },
  { id: "raqqa", nameAr: "الرقة", nameEn: "Raqqa", lat: 35.9528, lon: 39.0079 },
  { id: "hasakah", nameAr: "الحسكة", nameEn: "Al-Hasakah", lat: 36.5024, lon: 40.7477 },
];

export function getSyriaZoneById(id: string | null | undefined): SyriaZone {
  return SYRIA_ZONES.find((z) => z.id === id) ?? SYRIA_ZONES[0];
}

export function isInsideSyriaBounds(lat: number, lon: number): boolean {
  return (
    Number.isFinite(lat) &&
    Number.isFinite(lon) &&
    lat >= SYRIA_BOUNDS.minLat &&
    lat <= SYRIA_BOUNDS.maxLat &&
    lon >= SYRIA_BOUNDS.minLon &&
    lon <= SYRIA_BOUNDS.maxLon
  );
}

/**
 * Projects a lat/lon coordinate inside Syria to SVG viewBox (0..800, 0..640).
 */
export function projectSyriaPoint(lat: number, lon: number, width = 800, height = 640): { x: number; y: number } {
  const padX = 56;
  const padY = 48;
  const innerW = width - padX * 2;
  const innerH = height - padY * 2;
  const clampedLon = Math.min(SYRIA_BOUNDS.maxLon, Math.max(SYRIA_BOUNDS.minLon, lon));
  const clampedLat = Math.min(SYRIA_BOUNDS.maxLat, Math.max(SYRIA_BOUNDS.minLat, lat));
  const x = padX + ((clampedLon - SYRIA_BOUNDS.minLon) / (SYRIA_BOUNDS.maxLon - SYRIA_BOUNDS.minLon)) * innerW;
  const y = padY + ((SYRIA_BOUNDS.maxLat - clampedLat) / (SYRIA_BOUNDS.maxLat - SYRIA_BOUNDS.minLat)) * innerH;
  return { x, y };
}
