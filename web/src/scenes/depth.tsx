// 3D backdrops shared by the depth scenes (Relay, WordDrum, WarpTunnel). Pure CSS 3D: a
// perspective container, transformed planes, and looping transform animations, so nothing here
// re-renders while the song plays. Colors come in as CSS colors (song roles from palette.ts).

import { useMemo } from "react";
import { mulberry32 } from "../lib/prng";
import "./depth.css";

/** Extruded-letter look: stacked text shadows in `side`, ending in a soft drop shadow. */
export function extrude(side: string, depthEm = 0.1, layers = 5): string {
  const parts: string[] = [];
  for (let i = 1; i <= layers; i++) parts.push(`0 ${((depthEm * i) / layers).toFixed(3)}em 0 ${side}`);
  parts.push(`0 ${(depthEm * 1.6).toFixed(3)}em ${(depthEm * 1.2).toFixed(3)}em rgba(0, 0, 0, 0.55)`);
  return parts.join(", ");
}

interface FloorGridProps {
  background: string; // the scene's background color (the far floor fades into it)
  line: string; // grid line color
  glow: string; // horizon glow color
  horizon?: string; // where the floor meets the sky, from the top (CSS length)
  speedMs?: number; // time for the grid to run one cell toward the viewer
}

/** Synthwave floor: a perspective grid running toward the viewer under a glowing horizon. */
export function FloorGrid({ background, line, glow, horizon = "58%", speedMs = 1400 }: FloorGridProps) {
  return (
    <div
      className="lv-floor"
      aria-hidden="true"
      style={{
        ["--lv-floor-bg" as string]: background,
        ["--lv-floor-line" as string]: line,
        ["--lv-floor-glow" as string]: glow,
        ["--lv-horizon" as string]: horizon,
      }}
    >
      <div className="lv-floor-plane">
        <div className="lv-floor-grid" style={{ animationDuration: `${speedMs}ms` }} />
      </div>
      <div className="lv-floor-fade" />
      <div className="lv-floor-sun" />
      <div className="lv-floor-line" />
    </div>
  );
}

const STAR_COUNT = 48;

interface StarfieldProps {
  color: string;
  seed: number; // star layout (deterministic: both tabs agree)
  speedMs?: number; // time for one star to travel from the far end to the viewer
}

/** Warp-speed stars: dots rushing out of the center toward the viewer, streaking as they come. */
export function Starfield({ color, seed, speedMs = 2600 }: StarfieldProps) {
  const stars = useMemo(() => {
    const rng = mulberry32(seed ^ 0x5bd1e995);
    return Array.from({ length: STAR_COUNT }, (_, i) => ({
      angle: Math.round(rng() * 360), // direction it flies out in
      reach: Math.round(48 + rng() * 50), // vmin: far enough to leave the screen
      delay: -Math.round((i / STAR_COUNT) * speedMs + rng() * 300),
      size: 0.22 + rng() * 0.3,
    }));
  }, [seed, speedMs]);

  return (
    <div className="lv-stars" aria-hidden="true" style={{ color }}>
      {stars.map((star, i) => (
        // `rotate` points the streak's long axis outward; the animation then moves it along that
        // axis (individual transforms apply before `transform`).
        <span
          key={i}
          className="lv-star"
          style={{
            width: `${star.size.toFixed(2)}vmin`,
            height: `${(star.size * 7).toFixed(2)}vmin`,
            rotate: `${star.angle}deg`,
            animationDuration: `${speedMs}ms`,
            animationDelay: `${star.delay}ms`,
            ["--lv-star-reach" as string]: `${star.reach}vmin`,
          }}
        />
      ))}
    </div>
  );
}
