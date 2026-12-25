// Scene 11 main: the album cover in place of a concert video. The cover stands as a big 3D card
// on a stage: concert beams in the song's colors sweep behind it, dust drifts in the light, it
// flies in at the block and drifts toward the camera over its reflection, over its own blurred,
// swirling colors (with film grain). Beside it the line is built in 3D: each word drops in from
// above and out of the screen as it is sung, the last one glowing; the previous line falls away.

import { Fragment, useMemo } from "react";
import { Dots } from "../../components/Dots";
import { blockPush, FluidCover, LivingCover, Motes, StageLights, useCoverUrl, useTrack } from "../cover";
import { alpha, GLOW_A, GLOW_B, mix, PAPER } from "../palette";
import { enterMs, fitParagraph } from "../shared";
import type { SceneProps } from "../types";
import "./styles.css";

const COVER_SIZE = "min(68vh, 38vw)";
const BEAM_COLORS = [GLOW_A, GLOW_B, PAPER];

export function Main({ lines, lineIndex, wordIndex, blockSeed, getNow, songLines, songOffset, blockStart, blockEnd }: SceneProps) {
  const track = useTrack();
  const cover = useCoverUrl();
  const line = lineIndex >= 0 ? lines[lineIndex] : undefined;
  const active = line !== undefined ? songOffset + lineIndex : -1;
  const prev = active > 0 ? songLines[active - 1] : undefined;
  const push = useMemo(() => blockPush(songLines, songOffset + blockStart, songOffset + blockEnd, getNow()), [songLines, songOffset, blockStart, blockEnd, getNow]);

  return (
    <div className="lv-cs lv-display absolute inset-0 overflow-hidden" style={{ ["--lv-cs-hot" as string]: mix(GLOW_A, PAPER, 60) }}>
      <FluidCover url={cover} shade={0.5} grain />
      <StageLights seed={blockSeed} getNow={getNow} colors={BEAM_COLORS} fromX={0} toX={54} />
      <Motes seed={blockSeed} getNow={getNow} color={alpha(PAPER, 85)} count={22} />
      <LivingCover
        url={cover}
        size={COVER_SIZE}
        style={{ left: "9vw", top: `calc(45% - ${COVER_SIZE} / 2)` }}
        seed={blockSeed}
        getNow={getNow}
        tilt={1.1}
        glow={alpha(GLOW_A, 40)}
        reflection
        entrance
        push={push}
        title={track?.title}
      />
      <div className="lv-cs-lyrics">
        {line === undefined ? (
          <Dots color={PAPER} size="clamp(10px, 1.8vmin, 26px)" />
        ) : (
          <div className="lv-cs-slot">
            {prev !== undefined && (
              <div key={`out-${prev.start}`} className="lv-cs-line lv-cs-line-out lv-enter" style={{ fontSize: fitParagraph(prev.text, 11, 38, 56) }}>
                {prev.text}
              </div>
            )}
            <div key={line.start} className="lv-cs-line" style={{ fontSize: fitParagraph(line.text, 11, 38, 56) }}>
              {line.words.map((w, k) => (
                // Fragment, not a wrapper span: the word must be a direct child of the line, which
                // gives it its perspective.
                <Fragment key={w.start}>
                  {k > 0 ? " " : ""}
                  <span
                    className={`lv-cs-word ${k <= wordIndex ? "is-in lv-enter" : "is-ahead"}${k === wordIndex ? " is-now" : ""}`}
                    style={k <= wordIndex ? { animationDuration: `${enterMs(w, 220)}ms` } : undefined}
                  >
                    {w.text}
                  </span>
                </Fragment>
              ))}
            </div>
          </div>
        )}
        {track !== null && (
          <div className="lv-cs-meta">
            {track.title} · {track.artist}
          </div>
        )}
      </div>
    </div>
  );
}
