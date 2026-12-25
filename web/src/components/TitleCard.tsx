import type { TrackInfo } from "../lib/protocol";
import type { ScenePalette } from "../scenes/types";
import { Dots } from "./Dots";

export type TitleCardMode = "loading" | "ambient";

const DEFAULT_PALETTE: ScenePalette = { bg: "#0A0A0F", fg: "#ffffff", muted: "rgba(255,255,255,0.6)" };

interface TitleCardProps {
  track: TrackInfo;
  /** loading: lyrics on their way / intro, with dots. ambient: no synced lyrics, slow breathing. */
  mode: TitleCardMode;
  /** Colors of the song's first scene (docs/SCENES.md: title follows the first scene's palette). */
  palette?: ScenePalette;
}

/** Big title + artist (PRD 7.5 loading / not found / plain states). */
export function TitleCard({ track, mode, palette = DEFAULT_PALETTE }: TitleCardProps) {
  return (
    <div
      className="lv-display absolute inset-0 flex flex-col items-center justify-center text-center"
      style={{ padding: "6vmin 6vw", gap: "2vmin", background: palette.bg, color: palette.fg }}
    >
      <div className={`flex flex-col items-center ${mode === "ambient" ? "lv-breathe" : ""}`} style={{ gap: "2.4vmin" }}>
        <h1 className="leading-[1.05]" style={{ fontSize: "clamp(2rem, 8vmin, 9rem)" }}>
          {track.title}
        </h1>
        <p className="font-bold tracking-normal" style={{ fontSize: "clamp(1rem, 3.2vmin, 3.5rem)", color: palette.muted }}>
          {track.artist}
        </p>
      </div>
      {mode === "loading" && (
        <div style={{ marginTop: "3vmin" }}>
          <Dots color={palette.fg} />
        </div>
      )}
    </div>
  );
}
