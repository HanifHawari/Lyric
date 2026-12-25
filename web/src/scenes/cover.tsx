// Album-cover visuals for the cover scenes (LyricCard, CoverStage). The cover is the song's own,
// the one theme/sync.ts reads its colors from (the helper serves it at /art/<trackId>), brought
// to life with looks borrowed from music players and film:
// - FluidCover: Apple Music's lyrics backdrop: the cover blurred into color fields that swirl.
// - LivingCover: the cover as a card on a stage: it flies in at a new block and drifts toward the
//   camera, turns slowly with a light and a glare that follow it (the holographic trading-card
//   look), the picture pans / zooms inside (Ken Burns) under a drifting film light leak, and it
//   stands on a glossy floor.
// - StageLights / Motes: concert moving-head beams in the song's colors and dust in the light.
// - Vinyl: the record slides out of its sleeve and spins at 33 1/3 rpm with the cover as label;
//   the tone arm tracks slowly inward over the song, as on a real turntable.
// Loops are CSS animations (frozen by .lv-paused); their phase comes from the song position, so
// they are where they should be after a reload. React re-renders only on word / line changes.

import { type CSSProperties, useEffect, useMemo, useRef, useState } from "react";
import { config } from "../config";
import { mulberry32 } from "../lib/prng";
import type { TrackInfo } from "../lib/protocol";
import type { TimedLine } from "../lib/timing";
import { usePlayback } from "../store/playback";
import { ACCENT, alpha, DEEP, GLOW_A, GLOW_B, INK, PRIMARY } from "./palette";
import "./cover.css";

/** The playing song (null while idle). */
export function useTrack(): TrackInfo | null {
  return usePlayback((v) => v.track);
}

/** Absolute URL of the playing song's cover, or null while it has none (yet). */
export function useCoverUrl(): string | null {
  const track = usePlayback((v) => v.track);
  const art = usePlayback((v) => v.art);
  return useMemo(() => {
    if (track === null || art === null || art.trackId !== track.id || art.url === null) return null;
    return new URL(art.url, config.helperUrl).href;
  }, [track, art]);
}

/** Negative animation delay that puts a loop of `cycleMs` at the song's position `nowMs`. */
const phaseDelay = (nowMs: number, cycleMs: number) => `${-Math.round(((nowMs % cycleMs) + cycleMs) % cycleMs)}ms`;

// Loop lengths (ms). Alternating loops take two runs for a full cycle.
const TILT_X_MS = 11000;
const TILT_Y_MS = 17000;
const KEN_BURNS_MS = 26000;
const GLARE_MS = 7500;
const LEAK_MS = 13000;
const SPIN_MS = 1800; // 33 1/3 rpm

// ---------------------------------------------------------------------------------------------
// FluidCover

const FLUID_PX = 40; // blurred cover size: the GPU stretches it smoothly to the whole screen
const FLUID_CACHE = 6;

/** The blurred cover twice: full square (base layer) and faded to a soft round spot (layers on top). */
interface FluidArt {
  full: ImageBitmap;
  spot: ImageBitmap;
}

const fluidCache = new Map<string, Promise<FluidArt>>();

/** Small, blurred, more saturated copies of the cover (computed once per cover). */
function fluidArt(url: string): Promise<FluidArt> {
  const known = fluidCache.get(url);
  if (known !== undefined) return known;
  const made = (async () => {
    const response = await fetch(url);
    if (!response.ok) throw new Error(`HTTP ${response.status}`);
    const source = await createImageBitmap(await response.blob(), { resizeWidth: 96, resizeHeight: 96, resizeQuality: "medium" });
    try {
      const canvas = new OffscreenCanvas(FLUID_PX, FLUID_PX);
      const ctx = canvas.getContext("2d");
      if (ctx === null) throw new Error("2d canvas unavailable");
      const paint = () => {
        ctx.globalCompositeOperation = "source-over";
        ctx.filter = "blur(2px) saturate(1.5)";
        const bleed = FLUID_PX * 0.15; // drawn past the edges so the blur never pulls in black
        ctx.drawImage(source, -bleed, -bleed, FLUID_PX + 2 * bleed, FLUID_PX + 2 * bleed);
        ctx.filter = "none";
      };
      paint();
      const full = canvas.transferToImageBitmap();
      paint();
      // Keep only a round, soft-edged spot: the smaller layers then never show a square edge.
      const half = FLUID_PX / 2;
      const fade = ctx.createRadialGradient(half, half, 0, half, half, half);
      fade.addColorStop(0, "rgba(0, 0, 0, 1)");
      fade.addColorStop(0.5, "rgba(0, 0, 0, 0.85)");
      fade.addColorStop(1, "rgba(0, 0, 0, 0)");
      ctx.globalCompositeOperation = "destination-in";
      ctx.fillStyle = fade;
      ctx.fillRect(0, 0, FLUID_PX, FLUID_PX);
      return { full, spot: canvas.transferToImageBitmap() };
    } finally {
      source.close();
    }
  })();
  fluidCache.set(url, made);
  made.catch(() => fluidCache.delete(url));
  while (fluidCache.size > FLUID_CACHE) {
    const oldest = fluidCache.keys().next().value as string; // non-empty: size > 0
    const evicted = fluidCache.get(oldest);
    fluidCache.delete(oldest);
    void evicted?.then(
      (art) => {
        art.full.close();
        art.spot.close();
      },
      () => undefined,
    );
  }
  return made;
}

function useFluidArt(url: string | null): FluidArt | null {
  const [state, setState] = useState<{ url: string; art: FluidArt } | null>(null);
  useEffect(() => {
    if (url === null) return;
    let alive = true;
    fluidArt(url).then(
      (art) => {
        if (alive) setState({ url, art });
      },
      (error: unknown) => console.warn("cover backdrop unavailable", error),
    );
    return () => {
      alive = false;
    };
  }, [url]);
  return state !== null && state.url === url ? state.art : null;
}

/** One swirling layer: a tiny canvas the compositor scales up (no per-frame blur). */
function FluidLayer({ bitmap, index }: { bitmap: ImageBitmap; index: number }) {
  const ref = useRef<HTMLCanvasElement>(null);
  useEffect(() => {
    const ctx = ref.current?.getContext("2d");
    if (ctx === null || ctx === undefined) return;
    ctx.clearRect(0, 0, FLUID_PX, FLUID_PX);
    ctx.drawImage(bitmap, 0, 0);
  }, [bitmap]);
  return <canvas ref={ref} width={FLUID_PX} height={FLUID_PX} className={`lv-fluid-layer lv-fluid-layer-${index}`} />;
}

// Without a cover: the song's glow colors in the same slow swirl.
const FLUID_FALLBACK = [
  `radial-gradient(ellipse 55% 60% at 22% 30%, ${alpha(GLOW_A, 80)}, transparent 70%)`,
  `radial-gradient(ellipse 60% 55% at 78% 70%, ${alpha(GLOW_B, 70)}, transparent 70%)`,
  `radial-gradient(ellipse 70% 70% at 60% 20%, ${alpha(PRIMARY, 70)}, transparent 70%)`,
  INK,
].join(", ");

interface FluidCoverProps {
  url: string | null;
  /** Darkening on top (0-1), so white text stays readable on any cover. */
  shade?: number;
  /** Film grain on top. */
  grain?: boolean;
}

/** Full-screen backdrop: the cover blurred into slowly swirling color fields (Apple Music). */
export function FluidCover({ url, shade = 0.45, grain = false }: FluidCoverProps) {
  const art = useFluidArt(url);
  return (
    <div className="lv-fluid" aria-hidden="true">
      <div className="lv-fluid-fallback" style={{ background: FLUID_FALLBACK }} />
      {art !== null && (
        <div key={url} className="lv-fluid-layers lv-enter">
          {[0, 1, 2].map((i) => (
            <FluidLayer key={i} bitmap={i === 0 ? art.full : art.spot} index={i} />
          ))}
        </div>
      )}
      <div
        className="lv-fluid-shade"
        style={{
          background: `radial-gradient(ellipse 85% 75% at 50% 45%, rgba(0,0,0,${shade * 0.7}), rgba(0,0,0,${Math.min(0.92, shade + 0.3)}))`,
        }}
      />
      {grain && <div className="lv-grain" />}
    </div>
  );
}

// ---------------------------------------------------------------------------------------------
// LivingCover

const coverImage = (url: string | null): CSSProperties =>
  url !== null
    ? { backgroundImage: `url("${url}")` }
    : { backgroundImage: `linear-gradient(135deg, ${PRIMARY}, ${DEEP} 70%, ${ACCENT} 140%)` };

/** Big initial letters drawn on the stand-in cover. */
function initials(title: string | undefined): string {
  const words = (title ?? "").split(/\s+/).filter((word) => /[\p{L}\p{N}]/u.test(word));
  return words
    .slice(0, 2)
    .map((word) => [...word.replace(/[^\p{L}\p{N}]/gu, "")][0] ?? "")
    .join("")
    .toUpperCase();
}

/** Slow dolly toward the viewer over a block, in step with the song (null: block unknown). */
export interface CoverPush {
  durationMs: number;
  delayMs: number;
}

/** The push for the block of song lines first..last (indices into songLines). */
export function blockPush(songLines: readonly TimedLine[], first: number, last: number, now: number): CoverPush {
  const start = songLines[first]?.start ?? now;
  const end = songLines[last]?.end ?? start + 8000;
  return { durationMs: Math.max(4000, end - start), delayMs: Math.round(start - now) };
}

interface LivingCoverProps {
  url: string | null;
  /** Side of the square (CSS length). */
  size: string;
  /** Position inside the scene (left / top / transform...). */
  style?: CSSProperties;
  seed: number;
  getNow: () => number;
  /** Tilt strength (1 = about 7 / 13 degrees). */
  tilt?: number;
  radius?: string;
  /** Colored glow around the card. */
  glow?: string;
  /** Mirror image on a glossy floor under the card. */
  reflection?: boolean;
  /** Fly in from the back when mounted (a new block). */
  entrance?: boolean;
  /** Slow dolly toward the viewer over the block. */
  push?: CoverPush | null;
  title?: string;
}

/**
 * The album cover as a living card: it flies in, drifts toward the camera over the block, turns
 * slowly in a Lissajous loop with a light and a glare that follow it, the picture pans and zooms
 * inside (Ken Burns) under a drifting film light leak, and it can stand on a glossy floor.
 */
export function LivingCover({
  url,
  size,
  style,
  seed,
  getNow,
  tilt = 1,
  radius = "2.2%",
  glow = alpha(GLOW_A, 35),
  reflection = false,
  entrance = false,
  push = null,
  title,
}: LivingCoverProps) {
  const t0 = useMemo(() => getNow(), [getNow]);
  // Ken Burns drift direction per block: toward one of the four corners.
  const drift = useMemo(() => ({ x: seed & 1 ? "3.5%" : "-3.5%", y: seed & 2 ? "2.5%" : "-2.5%" }), [seed]);

  const tiltX = phaseDelay(t0, TILT_X_MS * 2);
  const tiltY = phaseDelay(t0, TILT_Y_MS * 2);
  const kenBurns = phaseDelay(t0, KEN_BURNS_MS * 2);
  return (
    <div
      className="lv-cover"
      style={{
        width: size,
        height: size,
        ...style,
        ["--lv-cover-size" as string]: size,
        ["--lv-cover-radius" as string]: radius,
        ["--lv-cover-glow" as string]: glow,
        ["--lv-cover-leak" as string]: GLOW_A,
        ["--lv-tilt" as string]: tilt,
        ["--lv-kb-x" as string]: drift.x,
        ["--lv-kb-y" as string]: drift.y,
      }}
      aria-hidden="true"
    >
      <div className={`lv-cover-3d${entrance ? " lv-cover-enter lv-enter" : ""}`}>
        <div
          className={`lv-cover-3d${push !== null ? " lv-cover-push" : ""}`}
          style={push !== null ? { animationDuration: `${push.durationMs}ms`, animationDelay: `${push.delayMs}ms` } : undefined}
        >
          <div className="lv-cover-3d lv-cover-tilt-x" style={{ animationDelay: tiltX }}>
            <div className="lv-cover-3d lv-cover-tilt-y" style={{ animationDelay: tiltY }}>
              <div className="lv-cover-shadow" />
              <div className="lv-cover-face">
                <div className="lv-cover-kb" style={{ ...coverImage(url), animationDelay: kenBurns }} />
                {url === null && <div className="lv-cover-initials">{initials(title)}</div>}
                <div className="lv-cover-leak" style={{ animationDelay: phaseDelay(t0 + seed, LEAK_MS * 2) }} />
                <div className="lv-cover-light" style={{ animationDelay: tiltY }} />
                <div className="lv-cover-glare" style={{ animationDelay: phaseDelay(t0, GLARE_MS) }} />
              </div>
              {reflection && (
                <div className="lv-cover-reflect">
                  <div className="lv-cover-reflect-flip">
                    <div className="lv-cover-kb" style={{ ...coverImage(url), animationDelay: kenBurns }} />
                  </div>
                </div>
              )}
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}

// ---------------------------------------------------------------------------------------------
// Stage: concert light beams and dust motes around the cover

interface Beam {
  x: number; // % of the stage width
  width: number; // vmin, at the top of the cone
  from: number; // degrees
  to: number;
  durationMs: number;
  color: string;
  alpha: number;
}

interface StageLightsProps {
  seed: number;
  getNow: () => number;
  colors: readonly string[];
  /** Where the beams stand, in % of the stage width. */
  fromX?: number;
  toX?: number;
  count?: number;
}

/** Concert moving-head beams rising from below the stage and sweeping slowly (song colors). */
export function StageLights({ seed, getNow, colors, fromX = 8, toX = 92, count = 6 }: StageLightsProps) {
  const t0 = useMemo(() => getNow(), [getNow]);
  const beams = useMemo<Beam[]>(() => {
    const rng = mulberry32(seed ^ 0x2545f491);
    return Array.from({ length: count }, (_, i) => {
      const x = fromX + ((i + 0.5) * (toX - fromX)) / count + (rng() - 0.5) * 6;
      const lean = (x < 50 ? 1 : -1) * (6 + rng() * 12); // lean toward the middle
      const swing = 10 + rng() * 16;
      return {
        x,
        width: 22 + rng() * 14,
        from: lean - swing,
        to: lean + swing,
        durationMs: Math.round(5200 + rng() * 4400),
        color: colors[i % colors.length] ?? "#fff",
        alpha: 0.2 + rng() * 0.16,
      };
    });
  }, [seed, colors, fromX, toX, count]);

  return (
    <div className="lv-stage" aria-hidden="true">
      {beams.map((beam, i) => (
        <div
          key={i}
          className="lv-beam"
          style={{
            left: `${beam.x}%`,
            width: `${beam.width}vmin`,
            marginLeft: `${-beam.width / 2}vmin`,
            opacity: beam.alpha,
            animationDuration: `${beam.durationMs}ms`,
            animationDelay: phaseDelay(t0, beam.durationMs * 2),
            ["--lv-beam-color" as string]: beam.color,
            ["--lv-beam-from" as string]: `${beam.from.toFixed(1)}deg`,
            ["--lv-beam-to" as string]: `${beam.to.toFixed(1)}deg`,
          }}
        />
      ))}
    </div>
  );
}

interface MotesProps {
  seed: number;
  getNow: () => number;
  color: string;
  count?: number;
}

/** Dust in the stage light: small glowing specks rising slowly and swaying. */
export function Motes({ seed, getNow, color, count = 18 }: MotesProps) {
  const t0 = useMemo(() => getNow(), [getNow]);
  const motes = useMemo(() => {
    const rng = mulberry32(seed ^ 0x68e31da4);
    return Array.from({ length: count }, () => {
      const riseMs = Math.round(11000 + rng() * 9000);
      const swayMs = Math.round(2800 + rng() * 3200);
      return {
        x: rng() * 100,
        size: 0.25 + rng() * 0.5,
        riseMs,
        riseDelay: phaseDelay(t0 + rng() * riseMs, riseMs),
        swayMs,
        swayDelay: phaseDelay(t0 + rng() * swayMs, swayMs * 2),
        sway: 1 + rng() * 3,
        alpha: 0.35 + rng() * 0.55,
      };
    });
  }, [seed, count, t0]);

  return (
    <div className="lv-motes" style={{ color }} aria-hidden="true">
      {motes.map((mote, i) => (
        <div key={i} className="lv-mote-rise" style={{ left: `${mote.x}%`, animationDuration: `${mote.riseMs}ms`, animationDelay: mote.riseDelay }}>
          <div
            className="lv-mote"
            style={{
              width: `${mote.size}vmin`,
              height: `${mote.size}vmin`,
              opacity: mote.alpha,
              animationDuration: `${mote.swayMs}ms`,
              animationDelay: mote.swayDelay,
              ["--lv-sway" as string]: `${mote.sway.toFixed(2)}vw`,
            }}
          />
        </div>
      ))}
    </div>
  );
}

// ---------------------------------------------------------------------------------------------
// Vinyl

interface VinylProps {
  url: string | null;
  /** Diameter of the record (CSS length); the sleeve is the same size. */
  size: string;
  style?: CSSProperties;
  seed: number;
  getNow: () => number;
  /** Song length (ms; 0 = unknown): the tone arm tracks inward over it. */
  durationMs: number;
  title?: string;
}

/**
 * A record half out of its sleeve: the sleeve is the living cover, the record spins with the
 * cover as its label under a still sheen (the light stays, the record turns), and the tone arm
 * moves from the outer grooves toward the label over the song: steady, never per word.
 */
export function Vinyl({ url, size, style, seed, getNow, durationMs, title }: VinylProps) {
  const t0 = useMemo(() => getNow(), [getNow]);
  const track: CSSProperties | undefined =
    durationMs > 0 ? { animationDuration: `${Math.round(durationMs)}ms`, animationDelay: `${-Math.round(Math.min(t0, durationMs))}ms` } : undefined;

  return (
    <div className="lv-vinyl" style={{ width: size, height: size, ...style, ["--lv-vinyl-size" as string]: size }} aria-hidden="true">
      <div className="lv-vinyl-record lv-enter">
        <div className="lv-vinyl-disc" style={{ animationDelay: phaseDelay(t0, SPIN_MS) }}>
          <div className="lv-vinyl-label" style={coverImage(url)}>
            {url === null && <span className="lv-vinyl-initials">{initials(title)}</span>}
          </div>
        </div>
        <div className="lv-vinyl-sheen" />
        <div className="lv-vinyl-hole" />
      </div>
      <LivingCover url={url} size={size} seed={seed} getNow={getNow} tilt={0.35} radius="1.2%" title={title} style={{ left: 0, top: 0 }} />
      <div className="lv-vinyl-arm-swing lv-enter">
        <div className={`lv-vinyl-arm${track !== undefined ? " lv-vinyl-arm-track" : ""}`} style={track}>
          <div className="lv-vinyl-arm-base" />
          <div className="lv-vinyl-arm-rod" />
          <div className="lv-vinyl-arm-head" />
        </div>
      </div>
    </div>
  );
}
