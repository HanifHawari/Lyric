// Color math for the song themes: sRGB <-> OKLab / OKLCH (Björn Ottosson's matrices), sRGB gamut
// fitting and WCAG contrast. OKLCH keeps lightness perceptual, so "a light version of this hue"
// looks equally light whatever the hue is.

/** OKLCH color: l 0..1, c 0..~0.37, h in degrees. */
export interface Lch {
  l: number;
  c: number;
  h: number;
}

const toLinear = (v: number) => (v <= 0.04045 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4);
const toGamma = (v: number) => (v <= 0.0031308 ? 12.92 * v : 1.055 * v ** (1 / 2.4) - 0.055);

/** 8-bit sRGB -> OKLab [L, a, b]. */
export function rgbToOklab(r: number, g: number, b: number): [number, number, number] {
  const lr = toLinear(r / 255);
  const lg = toLinear(g / 255);
  const lb = toLinear(b / 255);
  const l = Math.cbrt(0.4122214708 * lr + 0.5363325363 * lg + 0.0514459929 * lb);
  const m = Math.cbrt(0.2119034982 * lr + 0.6806995451 * lg + 0.1073969566 * lb);
  const s = Math.cbrt(0.0883024619 * lr + 0.2817188376 * lg + 0.6299787005 * lb);
  return [
    0.2104542553 * l + 0.793617785 * m - 0.0040720468 * s,
    1.9779984951 * l - 2.428592205 * m + 0.4505937099 * s,
    0.0259040371 * l + 0.7827717662 * m - 0.808675766 * s,
  ];
}

/** OKLab [L, a, b] -> OKLCH. */
export function labToLch(L: number, a: number, b: number): Lch {
  const h = (Math.atan2(b, a) * 180) / Math.PI;
  return { l: L, c: Math.hypot(a, b), h: h < 0 ? h + 360 : h };
}

/** OKLCH -> linear sRGB (may fall outside 0..1 when out of gamut). */
function lchToLinear({ l, c, h }: Lch): [number, number, number] {
  const rad = (h * Math.PI) / 180;
  const a = c * Math.cos(rad);
  const b = c * Math.sin(rad);
  const l_ = (l + 0.3963377774 * a + 0.2158037573 * b) ** 3;
  const m_ = (l - 0.1055613458 * a - 0.0638541728 * b) ** 3;
  const s_ = (l - 0.0894841775 * a - 1.291485548 * b) ** 3;
  return [
    4.0767416621 * l_ - 3.3077115913 * m_ + 0.2309699292 * s_,
    -1.2684380046 * l_ + 2.6097574011 * m_ - 0.3413193965 * s_,
    -0.0041960863 * l_ - 0.7034186147 * m_ + 1.707614701 * s_,
  ];
}

const EPS = 1e-4;
const inGamut = (rgb: readonly number[]) => rgb.every((v) => v >= -EPS && v <= 1 + EPS);

/** Highest chroma that hue `h` reaches at lightness `l` inside sRGB. */
export function maxChroma(l: number, h: number): number {
  let lo = 0;
  let hi = 0.4;
  for (let i = 0; i < 16; i++) {
    const mid = (lo + hi) / 2;
    if (inGamut(lchToLinear({ l, c: mid, h }))) lo = mid;
    else hi = mid;
  }
  return lo;
}

/** Lightness at which hue `h` is most saturated (yellow ~0.97, blue ~0.45). */
export function cuspLightness(h: number): number {
  let best = 0.5;
  let bestChroma = -1;
  for (let l = 0.2; l <= 0.98; l += 0.02) {
    const c = maxChroma(l, h);
    if (c > bestChroma) {
      bestChroma = c;
      best = l;
    }
  }
  return best;
}

const clamp = (v: number, min: number, max: number) => Math.min(max, Math.max(min, v));

/** Same lightness and hue, chroma reduced until the color is displayable. */
export function fitGamut(color: Lch): Lch {
  const l = clamp(color.l, 0, 1);
  return { l, c: Math.min(Math.max(0, color.c), maxChroma(l, color.h)), h: color.h };
}

export function toHex(color: Lch): string {
  const rgb = lchToLinear(fitGamut(color));
  return `#${rgb
    .map((v) => Math.round(clamp(toGamma(clamp(v, 0, 1)), 0, 1) * 255).toString(16).padStart(2, "0"))
    .join("")}`;
}

export function hexToLch(hex: string): Lch {
  const n = Number.parseInt(hex.replace("#", ""), 16);
  return labToLch(...rgbToOklab((n >> 16) & 255, (n >> 8) & 255, n & 255));
}

/** WCAG relative luminance. */
function luminance(color: Lch): number {
  const [r, g, b] = lchToLinear(fitGamut(color)).map((v) => clamp(v, 0, 1)) as [number, number, number];
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
}

/** WCAG contrast ratio, 1..21. */
export function contrast(a: Lch, b: Lch): number {
  const [hi, lo] = [luminance(a), luminance(b)].sort((x, y) => y - x) as [number, number];
  return (hi + 0.05) / (lo + 0.05);
}

/** Angle between two hues, 0..180. */
export function hueDistance(a: number, b: number): number {
  const d = Math.abs(a - b) % 360;
  return d > 180 ? 360 - d : d;
}
