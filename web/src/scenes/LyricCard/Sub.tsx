// Scene 10 sub: the album cover on a stage beside the line being sung: concert beams in the
// song's colors sweep behind it and dust drifts in the light; the cover flies in at the block,
// drifts toward the camera, turns slowly over its reflection and its own blurred colors. The line
// is sung word by word in amber (the card's color on the monitor), the words to come in white.

import { useMemo } from "react";
import { Dots } from "../../components/Dots";
import { blockPush, FluidCover, LivingCover, Motes, StageLights, useCoverUrl, useTrack } from "../cover";
import { AMBER, alpha, GLOW_A, GLOW_B, PAPER } from "../palette";
import { enterMs, fitParagraph } from "../shared";
import type { SceneProps } from "../types";
import { AHEAD_TEXT, CARD_TEXT } from "./look";
import "./styles.css";

const COVER_SIZE = "min(66vh, 38vw)";

const BEAM_COLORS = [GLOW_A, AMBER, GLOW_B];

export function Sub({ lines, lineIndex, wordIndex, word, blockSeed, getNow, songLines, songOffset, blockStart, blockEnd }: SceneProps) {
  const track = useTrack();
  const cover = useCoverUrl();
  const line = lineIndex >= 0 ? lines[lineIndex] : undefined;
  const active = line !== undefined ? songOffset + lineIndex : -1;
  const prev = active > 0 ? songLines[active - 1] : undefined;
  const next = active >= 0 ? songLines[active + 1] : undefined;
  const push = useMemo(() => blockPush(songLines, songOffset + blockStart, songOffset + blockEnd, getNow()), [songLines, songOffset, blockStart, blockEnd, getNow]);

  return (
    <div
      className="lv-lc absolute inset-0 overflow-hidden"
      style={{ ["--lv-lc-amber" as string]: AMBER, ["--lv-lc-ahead" as string]: AHEAD_TEXT, ["--lv-lc-text" as string]: CARD_TEXT }}
    >
      <FluidCover url={cover} shade={0.55} />
      <StageLights seed={blockSeed} getNow={getNow} colors={BEAM_COLORS} fromX={2} toX={50} count={5} />
      <Motes seed={blockSeed} getNow={getNow} color={alpha(PAPER, 85)} />
      <LivingCover
        url={cover}
        size={COVER_SIZE}
        style={{ left: "7vw", top: `calc(45% - ${COVER_SIZE} / 2)` }}
        seed={blockSeed}
        getNow={getNow}
        glow={alpha(AMBER, 28)}
        reflection
        entrance
        push={push}
        title={track?.title}
      />
      <div className="lv-lcs-text">
        <div>
          <div className="lv-lcs-title">{track?.title}</div>
          <div className="lv-lcs-artist">Lagu {track?.artist}</div>
        </div>
        {line === undefined ? (
          <Dots color={AMBER} size="clamp(8px, 1.6vmin, 22px)" />
        ) : (
          <>
            <div className="lv-lcs-side">{prev?.text ?? "\u00a0"}</div>
            <div key={line.index} className="lv-lcs-line lv-drop-in lv-enter" style={{ fontSize: fitParagraph(line.text, 9, 40, 40) }}>
              {line.words.map((w, k) => (
                <span key={w.start}>
                  {k > 0 ? " " : ""}
                  <span
                    className={k < wordIndex ? "is-sung" : k === wordIndex ? "is-now lv-enter" : "is-ahead"}
                    style={k === wordIndex ? { animationDuration: `${enterMs(word)}ms` } : undefined}
                  >
                    {w.text}
                  </span>
                </span>
              ))}
            </div>
            <div className="lv-lcs-side">{next?.text ?? "\u00a0"}</div>
          </>
        )}
      </div>
    </div>
  );
}
