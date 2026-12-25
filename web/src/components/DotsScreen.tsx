import type { ScenePalette } from "../scenes/types";
import { Dots } from "./Dots";

const DEFAULT_PALETTE: ScenePalette = { bg: "#0A0A0F", fg: "#ffffff", muted: "rgba(255,255,255,0.6)" };

/** Instrumental track or a long pause (> 4 s): three dots in the active scene's colors (PRD 7.5). */
export function DotsScreen({ palette = DEFAULT_PALETTE }: { palette?: ScenePalette }) {
  return (
    // color: the motif in palette.bg is drawn in currentColor.
    <div className="absolute inset-0 flex items-center justify-center" style={{ background: palette.bg, color: palette.fg }}>
      <Dots color={palette.fg} size="clamp(10px, 1.8vmin, 26px)" />
    </div>
  );
}
