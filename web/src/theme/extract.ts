// Read the colors of an album cover: which hues it is made of, how much of each, how light.
// The cover is shrunk to 40x40 (plenty for color, cheap to scan) and its pixels are grouped by
// OKLCH hue; gray / black / white pixels only count toward the overall lightness.

import { labToLch, rgbToOklab } from "./color";

export interface Swatch {
  l: number; // mean OKLCH lightness of the group
  c: number; // mean chroma
  h: number; // mean hue (degrees)
  share: number; // fraction of the cover's pixels
}

export interface CoverColors {
  swatches: Swatch[]; // colored groups, most characteristic first
  lightness: number; // mean lightness of the whole cover
  colorful: number; // fraction of pixels with a visible color
  tint: Swatch | null; // overall cast of a near-gray cover (sepia, cold blue...), if any
}

const SIZE = 40;
const HUE_BINS = 24; // 15 degrees each
const MIN_CHROMA = 0.04; // below this a pixel reads as gray
const TINT_CHROMA = 0.012;
const MIN_SHARE = 0.008;

interface Bin {
  n: number;
  l: number;
  a: number;
  b: number;
  c: number;
}

const emptyBin = (): Bin => ({ n: 0, l: 0, a: 0, b: 0, c: 0 });

function toSwatch(bin: Bin, total: number): Swatch {
  const { h } = labToLch(0, bin.a / bin.n, bin.b / bin.n);
  return { l: bin.l / bin.n, c: bin.c / bin.n, h, share: bin.n / total };
}

/** Analyze RGBA pixels (ImageData.data layout). Pure, so it can be tested without a browser. */
export function analyzePixels(rgba: ArrayLike<number>): CoverColors {
  const bins = Array.from({ length: HUE_BINS }, emptyBin);
  const tint = emptyBin();
  let total = 0;
  let lightSum = 0;
  let colored = 0;

  for (let i = 0; i + 3 < rgba.length; i += 4) {
    if ((rgba[i + 3] ?? 0) < 128) continue; // transparent
    const [L, a, b] = rgbToOklab(rgba[i] ?? 0, rgba[i + 1] ?? 0, rgba[i + 2] ?? 0);
    const c = Math.hypot(a, b);
    total++;
    lightSum += L;
    if (c >= TINT_CHROMA) {
      tint.n++;
      tint.l += L;
      tint.a += a;
      tint.b += b;
      tint.c += c;
    }
    if (c < MIN_CHROMA) continue;
    colored++;
    const { h } = labToLch(L, a, b);
    const bin = bins[Math.floor(h / (360 / HUE_BINS)) % HUE_BINS]!; // index always in range
    bin.n++;
    bin.l += L;
    bin.a += a;
    bin.b += b;
    bin.c += c;
  }
  if (total === 0) return { swatches: [], lightness: 0.5, colorful: 0, tint: null };

  // Greedy peaks: the fullest bin absorbs its two neighbours (a 45 degree family), repeat.
  const taken = new Set<number>();
  const order = bins.map((bin, i) => ({ bin, i })).sort((x, y) => y.bin.n - x.bin.n);
  const swatches: Swatch[] = [];
  for (const { i } of order) {
    if (taken.has(i) || bins[i]!.n === 0) continue;
    const group = emptyBin();
    for (const j of [i - 1, i, i + 1]) {
      const k = (j + HUE_BINS) % HUE_BINS;
      if (taken.has(k)) continue;
      taken.add(k);
      const bin = bins[k]!;
      group.n += bin.n;
      group.l += bin.l;
      group.a += bin.a;
      group.b += bin.b;
      group.c += bin.c;
    }
    if (group.n / total >= MIN_SHARE) swatches.push(toSwatch(group, total));
  }
  // Characteristic = big AND saturated; a small, very saturated accent still ranks well.
  const score = (s: Swatch) => Math.sqrt(s.share) * s.c;
  swatches.sort((x, y) => score(y) - score(x));

  return {
    swatches,
    lightness: lightSum / total,
    colorful: colored / total,
    tint: tint.n / total >= 0.2 ? toSwatch(tint, total) : null,
  };
}

/** Decode an image file (Blob) and analyze it. Browser only. */
export async function readCover(image: Blob): Promise<CoverColors> {
  const bitmap = await createImageBitmap(image, { resizeWidth: SIZE, resizeHeight: SIZE, resizeQuality: "medium" });
  try {
    const canvas = new OffscreenCanvas(SIZE, SIZE);
    const ctx = canvas.getContext("2d", { willReadFrequently: true });
    if (ctx === null) throw new Error("2d canvas unavailable");
    ctx.drawImage(bitmap, 0, 0);
    return analyzePixels(ctx.getImageData(0, 0, SIZE, SIZE).data);
  } finally {
    bitmap.close();
  }
}
