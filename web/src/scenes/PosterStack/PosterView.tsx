// PosterStack, both screens (reference video "Self Aware … 3D Lyrics": its animation; the
// background is our own). The block's words build a tall poster column as they are sung: big
// extruded condensed capitals spelled out letter by letter, small italic serif words sliding in
// at the edges, a colored underline under the sung word and a soft flare on it. The camera flies
// down the column from word to word, turning round it; a new line dollies the camera forward
// through the big letters (they fill the screen white for a moment); on the block's last word it
// pulls far back to show the stack. Main and Sub differ in framing only.

import { useEffect, useMemo, useRef, useState } from "react";
import { DotsScreen } from "../../components/DotsScreen";
import { hashString } from "../../lib/prng";
import { Backdrop, BASE, type BackdropKind } from "../backdrops";
import { useTrack } from "../cover";
import { extrude } from "../depth";
import { alpha, between, GLOW_A, GLOW_B, INK, mix, PAPER } from "../palette";
import { Heart } from "../RingLyric/Heart";
import { phaseDelay } from "../shared";
import type { ScenePalette, SceneProps } from "../types";
import { buildColumn, type Framing, overviewCamera, posterCamera, type Row } from "./layout";
import "./styles.css";

export const PS = "var(--lv-ps)";
const CHOICES = [mix(GLOW_A, PAPER, 52), mix(GLOW_B, PAPER, 52), mix(between(GLOW_A, GLOW_B), PAPER, 52)];
export const PS_PALETTE: ScenePalette = { bg: mix(GLOW_B, INK, 8), fg: PAPER, muted: alpha(PAPER, 60) };
const KINDS: readonly BackdropKind[] = ["silk", "dots", "prism", "ribbons"];
const WHITE = mix(PAPER, INK, 90);
const DRIFT_MS = 13000;
const FOLLOW_MS = 480;
const LINE_MS = 650;
const OVERVIEW_MS = 1200;
const OVERVIEW_MIN_MS = 900; // only a held last word gets the pull-back

interface PosterViewProps {
  scene: SceneProps;
  framing: Framing;
  colW: number; // vh: the column width
  salt: number;
}

export function PosterView(props: PosterViewProps) {
  const { scene } = props;
  if (scene.lineIndex < 0 || scene.word === null) return <DotsScreen palette={PS_PALETTE} />;
  return <PosterStage {...props} />;
}

function PosterStage({ scene, framing, colW, salt }: PosterViewProps) {
  const { lines, lineIndex, blockStart, blockEnd, blockSeed, getNow } = scene;
  const word = scene.word!; // checked by PosterView
  const t0 = useMemo(() => getNow(), [getNow]);
  const rows = useMemo(() => buildColumn(lines, blockStart, blockEnd, blockSeed ^ salt, colW), [lines, blockStart, blockEnd, blockSeed, salt, colW]);
  // A word is its line + its index (start times can repeat: untagged words, duplicate timestamps).
  const lineId = lines[lineIndex]?.index;
  const at = rows.findIndex((r) => r.line === lineId && r.k === word.index);
  const lensRef = useRef<HTMLDivElement>(null);
  const punchRef = useRef<HTMLDivElement>(null);
  const row = rows[at];
  const lineNo = row?.line ?? -1;
  const lastRow = at >= 0 && at === rows.length - 1;
  const overview = lastRow && word.end - word.start >= OVERVIEW_MIN_MS;
  const firstOfLine = row !== undefined && row.k === 0 && at > 0;

  // A new line: the camera dollies forward through the big letters and back (camera space),
  // with a motion blur on the flat lens. One animation of each at a time; cancelled on unmount.
  const anims = useRef<Animation[]>([]);
  const punched = useRef(-1);
  useEffect(() => {
    if (!firstOfLine || punched.current === lineNo) return;
    punched.current = lineNo;
    const punch = punchRef.current;
    const lens = lensRef.current;
    if (punch === null || lens === null || typeof punch.animate !== "function") return;
    for (const a of anims.current) a.cancel();
    anims.current = [
      punch.animate([{ transform: "translateZ(0)" }, { transform: "translateZ(46vh)", offset: 0.42 }, { transform: "translateZ(0)" }], { duration: LINE_MS, easing: "cubic-bezier(0.45, 0, 0.3, 1)" }),
      lens.animate([{ filter: "blur(0px)" }, { filter: "blur(5px)", offset: 0.4 }, { filter: "blur(0px)" }], { duration: LINE_MS, easing: "linear" }),
    ];
  }, [firstOfLine, lineNo]);
  useEffect(() => () => anims.current.forEach((a) => a.cancel()), []);

  if (row === undefined) return <DotsScreen palette={PS_PALETTE} />;
  // Rows on screen: what has been sung of this line and of the line before.
  const curFirst = rows.findIndex((r) => r.line === row.line);
  const prevLine = rows[curFirst - 1]?.line;
  const from = prevLine === undefined ? curFirst : rows.findIndex((r) => r.line === prevLine);
  const shown = rows.slice(from, at + 1);
  const camera = overview ? overviewCamera(shown, colW) : posterCamera(row, blockSeed ^ salt, framing);
  const duration = overview ? OVERVIEW_MS : firstOfLine ? LINE_MS : FOLLOW_MS;
  const color = CHOICES[(blockSeed >>> 0) % CHOICES.length] ?? CHOICES[0]!;
  const kind = KINDS[((blockSeed ^ salt) >>> 0) % KINDS.length] ?? "silk";
  const timed = lines.find((l) => l.index === row.line);
  const lineSeed = hashString(`${timed?.start ?? 0}:${timed?.text ?? ""}`);
  const heartLine = lineSeed % 4 === 0;
  const lineTop = shown.find((r) => r.line === row.line)?.y ?? row.y;

  return (
    <div className="lv-ps-root absolute inset-0 overflow-hidden" style={{ ["--lv-ps" as string]: color, ["--lv-ring" as string]: color, background: BASE, color: PAPER }}>
      <Backdrop key={`bd-${blockSeed}`} kind={kind} seed={(blockSeed ^ salt) >>> 0} t0={t0} />
      <span className="lv-ps-shade" />
      <div className="lv-ps-lens" ref={lensRef}>
        <div key={`st-${blockSeed}`} className="lv-ps-stage">
          <div className="lv-ps-drift" style={{ animationDuration: `${DRIFT_MS}ms`, animationDelay: phaseDelay(t0, DRIFT_MS * 2) }}>
            <div className="lv-ps-punch" ref={punchRef}>
              <div className="lv-ps-cam" style={{ transform: camera, transitionDuration: `${duration}ms`, transitionTimingFunction: overview ? "cubic-bezier(0.2, 0.7, 0.2, 1)" : undefined }}>
                <div className="lv-ps-arrive lv-enter">
                  {heartLine && <Heart key={`h-${row.line}`} x={colW * 0.32} y={lineTop + colW * 0.12} z={-14} sizeVh={colW * 0.36} breakAtMs={lineSeed % 8 === 0 ? 1400 : null} />}
                  <span key={`fl-${row.line}-${row.k}`} className="lv-ps-flare lv-enter" style={{ transform: `translate3d(${(row.x - row.width * 0.32).toFixed(2)}vh, ${(row.y - row.size * 0.3).toFixed(2)}vh, 2vh)`, width: `${(row.size * 1.6).toFixed(1)}vh`, height: `${(row.size * 1.6).toFixed(1)}vh` }} />
                  {shown.map((r) => (
                    <PosterRow key={`${r.line}-${r.k}`} row={r} active={r === row} wordMs={Math.max(80, r.word.end - r.word.start)} />
                  ))}
                  <span
                    key={`u-${row.line}-${row.k}`}
                    className="lv-ps-under lv-enter"
                    style={{ transform: `translate3d(0, ${(row.y + row.size * (row.italic ? 0.55 : 0.5)).toFixed(2)}vh, 0)`, width: `${colW.toFixed(1)}vh`, background: `linear-gradient(90deg, ${PS}, ${alpha(PS, 70)})` }}
                  />
                </div>
              </div>
            </div>
          </div>
        </div>
      </div>
      <Credit />
      <span key={`flash-${blockSeed}`} className="lv-ps-flash lv-enter" style={{ background: mix(PAPER, PS, 80) }} />
    </div>
  );
}

function PosterRow({ row, active, wordMs }: { row: Row; active: boolean; wordMs: number }) {
  const [enter] = useState(active); // the entrance plays once, when the word is sung
  const letters = useMemo(() => [...row.text], [row.text]);
  const color = row.italic ? PAPER : row.tinted ? PS : WHITE;
  const side = row.italic ? mix(PAPER, INK, 40) : mix(row.tinted ? PS : WHITE, INK, 52);
  const glow = active ? `, 0 0 0.25em ${alpha(row.italic ? PAPER : color, 45)}` : "";
  const style = { color, textShadow: `${extrude(side, row.italic ? 0.035 : 0.075, row.italic ? 3 : 6)}${glow}` };
  const step = Math.min(55, (wordMs * 0.5) / Math.max(1, letters.length));
  return (
    <div className="lv-ps-row" style={{ transform: `translate3d(${row.x.toFixed(2)}vh, ${row.y.toFixed(2)}vh, 0)`, fontSize: `${row.size.toFixed(2)}vh` }}>
      {row.italic ? (
        <span className={`lv-ps-serif${enter ? " lv-ps-slide lv-enter" : ""}`} style={style}>
          {row.text}
        </span>
      ) : (
        <span className="lv-ps-bold" style={style}>
          {letters.map((ch, k) => (
            <span key={k} className={enter ? "lv-ps-l lv-enter" : "lv-ps-l"} style={enter ? { animationDelay: `${Math.round(k * step)}ms` } : undefined}>
              {ch === " " ? "\u00a0" : ch}
            </span>
          ))}
        </span>
      )}
    </div>
  );
}

function Credit() {
  const track = useTrack();
  if (track === null) return null;
  return (
    <div className="lv-ps-credit" style={{ color: alpha(PAPER, 50) }}>
      {track.artist} — {track.title}
    </div>
  );
}
