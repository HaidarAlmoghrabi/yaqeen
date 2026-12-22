export type CardStyle = "emerald" | "midnight" | "ivory";

let cachedLogoPromise: Promise<HTMLImageElement | null> | null = null;
const renderedCardCache = new Map<string, string>();

function loadCachedLogo(): Promise<HTMLImageElement | null> {
  if (cachedLogoPromise) return cachedLogoPromise;
  cachedLogoPromise = new Promise<HTMLImageElement | null>((resolve) => {
    const timer = window.setTimeout(() => resolve(null), 1200);
    const img = new window.Image();
    img.crossOrigin = "anonymous";
    img.onload = () => {
      window.clearTimeout(timer);
      resolve(img);
    };
    img.onerror = () => {
      window.clearTimeout(timer);
      resolve(null);
    };
    img.src = "/yaqeen-emblem-512.png";
  });
  return cachedLogoPromise;
}

const PALETTES: Record<
  CardStyle,
  { bg1: string; bg2: string; border: string; text: string; accent: string; muted: string }
> = {
  emerald: {
    bg1: "#07241D",
    bg2: "#0E3C31",
    border: "#E2C275",
    text: "#F6F4EC",
    accent: "#E7C97E",
    muted: "#A5C4B9",
  },
  midnight: {
    bg1: "#0C1017",
    bg2: "#18202C",
    border: "#E2C275",
    text: "#F7F5EE",
    accent: "#E7C97E",
    muted: "#A8B2C2",
  },
  ivory: {
    bg1: "#F9F5EA",
    bg2: "#EFE8D6",
    border: "#9C7516",
    text: "#0E2D24",
    accent: "#9C7516",
    muted: "#53685F",
  },
};

function wrapArabicLines(
  ctx: CanvasRenderingContext2D,
  text: string,
  maxWidth: number,
): string[] {
  const words = text.trim().split(/\s+/);
  const lines: string[] = [];
  let current = "";
  for (const word of words) {
    const candidate = current ? `${current} ${word}` : word;
    if (ctx.measureText(candidate).width > maxWidth && current) {
      lines.push(current);
      current = word;
    } else {
      current = candidate;
    }
  }
  if (current) lines.push(current);
  return lines;
}

export async function renderShareCardDataUrl(options: {
  text: string;
  subtitle: string;
  eyebrow: string;
  style: CardStyle;
}): Promise<string> {
  const cacheKey = `${options.style}|${options.eyebrow}|${options.subtitle}|${options.text}`;
  const cached = renderedCardCache.get(cacheKey);
  if (cached) return cached;

  const size = 1080;
  const canvas = document.createElement("canvas");
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext("2d");
  if (!ctx) throw new Error("Canvas context unavailable");

  const p = PALETTES[options.style];

  // Background radial + linear luxury gradient
  const grad = ctx.createLinearGradient(0, 0, size, size);
  grad.addColorStop(0, p.bg1);
  grad.addColorStop(1, p.bg2);
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, size, size);

  const glow = ctx.createRadialGradient(size / 2, size * 0.25, 40, size / 2, size * 0.35, size * 0.65);
  glow.addColorStop(0, options.style === "ivory" ? "rgba(182, 140, 44, 0.14)" : "rgba(226, 194, 117, 0.16)");
  glow.addColorStop(1, "rgba(0,0,0,0)");
  ctx.fillStyle = glow;
  ctx.fillRect(0, 0, size, size);

  // Double ornamental border frame
  ctx.strokeStyle = p.border;
  ctx.lineWidth = 4;
  ctx.strokeRect(46, 46, size - 92, size - 92);
  ctx.globalAlpha = 0.45;
  ctx.lineWidth = 2;
  ctx.strokeRect(64, 64, size - 128, size - 128);
  ctx.globalAlpha = 1;

  // Decorative corner L-accents
  const corners = [
    [64, 64, 1, 1],
    [size - 64, 64, -1, 1],
    [64, size - 64, 1, -1],
    [size - 64, size - 64, -1, -1],
  ] as const;
  ctx.strokeStyle = p.accent;
  ctx.lineWidth = 5;
  for (const [cx, cy, dx, dy] of corners) {
    ctx.beginPath();
    ctx.moveTo(cx, cy + dy * 42);
    ctx.lineTo(cx, cy);
    ctx.lineTo(cx + dx * 42, cy);
    ctx.stroke();
  }

  // Eyebrow badge
  ctx.direction = "rtl";
  ctx.textAlign = "center";
  ctx.fillStyle = p.accent;
  ctx.font = '700 32px "Cairo", "Segoe UI", Tahoma, sans-serif';
  ctx.fillText(options.eyebrow, size / 2, 160);

  // Ornamental divider line under eyebrow
  ctx.strokeStyle = p.border;
  ctx.globalAlpha = 0.5;
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.moveTo(size / 2 - 110, 192);
  ctx.lineTo(size / 2 + 110, 192);
  ctx.stroke();
  ctx.globalAlpha = 1;

  // Main calligraphic quote text (adaptive font size for longer ayahs)
  const len = options.text.length;
  const fontSize = len > 260 ? 38 : len > 170 ? 44 : len > 100 ? 52 : 60;
  const lineHeight = Math.round(fontSize * 1.72);
  ctx.fillStyle = p.text;
  ctx.font = `700 ${fontSize}px "Amiri", Georgia, serif`;
  const lines = wrapArabicLines(ctx, options.text, size - 210);
  const blockHeight = lines.length * lineHeight;
  let y = Math.max(275, Math.round((size - 190 - blockHeight) / 2) + 85);

  for (const line of lines.slice(0, 9)) {
    ctx.fillText(line, size / 2, y);
    y += lineHeight;
  }

  // Subtitle (Surah & Ayah / Source)
  ctx.fillStyle = p.accent;
  ctx.font = '700 30px "Cairo", "Segoe UI", Tahoma, sans-serif';
  ctx.fillText(options.subtitle, size / 2, Math.min(size - 210, y + 36));

  // Brand footer with cached Yaqeen logo (instant on style switch)
  const logoImg = await loadCachedLogo();
  if (logoImg) {
    try {
      const logoSize = 68;
      ctx.save();
      ctx.beginPath();
      ctx.arc(size / 2, size - 135, logoSize / 2, 0, Math.PI * 2);
      ctx.clip();
      ctx.drawImage(logoImg, size / 2 - logoSize / 2, size - 135 - logoSize / 2, logoSize, logoSize);
      ctx.restore();
    } catch {
      // Render cleanly even if logo draw fails.
    }
  }

  ctx.fillStyle = p.muted;
  ctx.font = '700 24px "Cairo", "Segoe UI", Tahoma, sans-serif';
  ctx.fillText("تطبيق يقين  •  القرآن الكريم والقبلة والصلاة", size / 2, size - 78);

  const dataUrl = canvas.toDataURL("image/png");
  if (renderedCardCache.size > 24) {
    renderedCardCache.clear();
  }
  renderedCardCache.set(cacheKey, dataUrl);
  return dataUrl;
}
