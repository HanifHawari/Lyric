// Scene 11 sub: the record. The vinyl slides out of its sleeve (the sleeve is the living cover)
// and spins with the cover as its label, the tone arm tracking slowly inward over the song, under
// sweeping stage beams and drifting dust. Beside it the word
// being sung, big, drops in from above while the previous one falls away in a trail; the line
// runs underneath with its sung words lit.

import { Dots } from "../../components/Dots";
import { FluidCover, Motes, StageLights, useCoverUrl, useTrack, Vinyl } from "../cover";
import { alpha, GLOW_A, GLOW_B, mix, PAPER } from "../palette";
import { enterMs, fitFont, Trail, trailMs, wordKey } from "../shared";
import type { SceneProps } from "../types";
import "./styles.css";

const VINYL_SIZE = "min(58vh, 30vw)";
const BEAM_COLORS = [GLOW_B, GLOW_A, PAPER];

export function Sub({ lines, lineIndex, wordIndex, word, prevWords, blockSeed, getNow }: SceneProps) {
  const track = useTrack();
  const cover = useCoverUrl();
  const line = lineIndex >= 0 ? lines[lineIndex] : undefined;
  const last = prevWords[0];
  const hot = mix(GLOW_A, PAPER, 60);

  return (
    <div className="lv-cs lv-display absolute inset-0 overflow-hidden" style={{ ["--lv-cs-hot" as string]: hot }}>
      <FluidCover url={cover} shade={0.55} />
      <StageLights seed={blockSeed} getNow={getNow} colors={BEAM_COLORS} fromX={0} toX={52} count={5} />
      <Motes seed={blockSeed} getNow={getNow} color={alpha(PAPER, 85)} />
      <Vinyl
        url={cover}
        size={VINYL_SIZE}
        style={{ left: "5vw", top: `calc(50% - ${VINYL_SIZE} / 2)` }}
        seed={blockSeed}
        getNow={getNow}
        durationMs={track?.durationMs ?? 0}
        title={track?.title}
      />
      <div className="lv-csv-col">
        {line === undefined || word === null ? (
          <Dots color={PAPER} size="clamp(8px, 1.6vmin, 22px)" />
        ) : (
          <>
            <div className="lv-csv-stage">
              {last !== undefined && (
                <Trail
                  key={wordKey(last)}
                  text={last.text}
                  color={alpha(PAPER, 85)}
                  fontSize={fitFont(last.text, "17vh", 38)}
                  style={{ left: "50%", top: "50%" }}
                  durationMs={trailMs(word)}
                />
              )}
              <div
                key={wordKey(word)}
                className="lv-csv-word lv-drop-in lv-enter"
                style={{ fontSize: fitFont(word.text, "17vh", 38), animationDuration: `${enterMs(word)}ms` }}
              >
                {word.text}
              </div>
            </div>
            <div className="lv-csv-line">
              {line.words.map((w, k) => (
                <span key={w.start} className={k < wordIndex ? "is-sung" : k === wordIndex ? "is-now" : "is-ahead"}>
                  {k > 0 ? " " : ""}
                  {w.text}
                </span>
              ))}
            </div>
          </>
        )}
      </div>
    </div>
  );
}
