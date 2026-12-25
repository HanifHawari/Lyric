// CodeLyric, both screens (reference video "… VS Code Python 3D Lyric Video": its animation; the
// background is our own). The block's lines become Python (code.ts) typed into a dark editor as
// they are sung: a glowing caret runs along each word, strings get a teal snippet box, an
// autocomplete list pops up now and then. The editor page lies tilted in 3D and the camera rides
// along with the caret, close, the other lines out of focus; a new line pans down and back with a
// motion blur. On the block's held last word the camera pulls back over the whole file and a
// terminal opens. Main and Sub differ in framing only.

import { type CSSProperties, type ReactNode, useEffect, useMemo, useRef, useState } from "react";
import { DotsScreen } from "../../components/DotsScreen";
import { mulberry32 } from "../../lib/prng";
import { useTrack } from "../cover";
import { alpha, GLOW_A, GLOW_B, mix, PAPER, SYN_BG, SYN_DIM, SYN_FN, SYN_ID, SYN_KW, SYN_METHOD, SYN_PLAIN, SYN_PUNC, SYN_STR } from "../palette";
import type { ScenePalette, SceneProps } from "../types";
import { buildCode, type CodeLine, ident, type Seg, segChars, snakeName, type Tok, typingGroups } from "./code";
import "./styles.css";

export const CODE_PALETTE: ScenePalette = { bg: SYN_BG, fg: SYN_PLAIN, muted: SYN_DIM };
const TOK: Record<Tok, string> = { kw: SYN_KW, fn: SYN_FN, id: SYN_ID, method: SYN_METHOD, str: SYN_STR, punc: SYN_PUNC, plain: SYN_PLAIN };
const GUTTER = 6; // ch: line number + margin
const LH = 1.6; // em per code line
const LINE_MS = 520;
const OVERVIEW_MS = 1300;
const OVERVIEW_MIN_MS = 900;
const TERM_EM = 0.55; // the terminal's font size (styles.css), in code em

export interface Framing {
  fs: number; // vh: code font size
  zoom: number; // vh toward the page
  ox: number; // vh: where the caret sits from the center (right of center leaves the typed text in view)
  swing: number; // 0..1: how hard the page is turned
}

interface CodeViewProps {
  scene: SceneProps;
  framing: Framing;
  salt: number;
}

export function CodeView(props: CodeViewProps) {
  const { scene } = props;
  if (scene.lineIndex < 0 || scene.word === null) return <DotsScreen palette={CODE_PALETTE} />;
  return <Editor {...props} />;
}

function Editor({ scene, framing, salt }: CodeViewProps) {
  const { lines, lineIndex, wordIndex, blockStart, blockEnd, blockSeed } = scene;
  const word = scene.word!; // checked by CodeView
  const line = lines[lineIndex]!;
  const track = useTrack();
  const fn = snakeName(track?.title);
  const code = useMemo(() => buildCode(lines, blockStart, blockEnd, blockSeed ^ salt, fn), [lines, blockStart, blockEnd, blockSeed, salt, fn]);
  const row = code.findIndex((c) => c.lyric === line.index);
  const lensRef = useRef<HTMLDivElement>(null);

  const cur = code[row];
  const groups = useMemo(() => (cur === undefined ? [] : typingGroups(cur.segs, line.words.length)), [cur, line.words.length]);
  const at = Math.max(0, Math.min(wordIndex, groups.length - 1));
  const typedBefore = groups.slice(0, at).reduce((n, g) => n + segChars(g), 0);
  const group = groups[at] ?? [];
  const chars = segChars(group);
  const wordMs = Math.max(60, word.end - word.start);
  const typeMs = Math.round(Math.min(wordMs * 0.8, Math.max(110, chars * 42)));
  const col = (cur?.indent ?? 1) * 4 + typedBefore + chars;
  const lastWord = lineIndex === blockEnd && wordIndex === line.words.length - 1;
  const overview = lastWord && wordMs >= OVERVIEW_MIN_MS;
  const newLine = at === 0 && row > 1;

  // A new line: motion blur on the flat lens while the camera pans down and back.
  const blur = useRef<Animation | null>(null);
  const blurred = useRef(-1);
  useEffect(() => {
    if (!newLine || blurred.current === row) return;
    blurred.current = row;
    const lens = lensRef.current;
    if (lens === null || typeof lens.animate !== "function") return;
    blur.current?.cancel();
    blur.current = lens.animate([{ filter: "blur(0px)" }, { filter: "blur(4px)", offset: 0.45 }, { filter: "blur(0px)" }], { duration: LINE_MS, easing: "linear" });
  }, [newLine, row]);
  useEffect(() => () => blur.current?.cancel(), []);

  if (cur === undefined) return <DotsScreen palette={CODE_PALETTE} />;
  const rng = mulberry32((blockSeed ^ salt ^ Math.imul(row + 1, 0x2c1b3c6d)) >>> 0);
  const rx = 9 + rng() * 7;
  const ry = -(12 + rng() * 12) * framing.swing;
  const rz = -(1.5 + rng() * 3.5) * framing.swing;
  const camera = overview
    ? cam(0, -2, Math.min(30, 110 * (1 - (code.length + 4) * LH * framing.fs / 72)), 6, -10, -2, GUTTER + 18, (code.length + 2) / 2)
    : cam(framing.ox, 0, framing.zoom, rx, ry, rz, GUTTER + col, row);
  const duration = overview ? OVERVIEW_MS : newLine ? LINE_MS : Math.max(160, typeMs);
  const ease = overview ? "cubic-bezier(0.2, 0.7, 0.2, 1)" : newLine ? "cubic-bezier(0.65, 0, 0.35, 1)" : "cubic-bezier(0.25, 0.6, 0.4, 1)";
  const caretColor = TOK[group.find((s) => s.word >= 0)?.tok ?? "plain"];
  const inString = group.some((s) => s.word >= 0 && s.tok === "str");
  const wordRng = mulberry32(word.start | 0);
  const suggestTok = group.find((s) => s.word >= 0)?.tok;
  const suggest = !overview && (suggestTok === "method" || suggestTok === "id") && wordMs > 380 && wordRng() < 0.4;

  return (
    <div className="lv-cl-root absolute inset-0 overflow-hidden" style={{ background: SYN_BG, color: SYN_PLAIN }}>
      <span className="lv-cl-glow" style={{ background: `radial-gradient(ellipse 60% 50% at 55% 45%, ${alpha(mix(GLOW_A, GLOW_B, 50), 16)}, transparent 70%)` }} />
      <div className="lv-cl-lens" ref={lensRef}>
        <div key={`st-${blockSeed}`} className="lv-cl-stage">
          <div className="lv-cl-cam" style={{ fontSize: `${framing.fs}vh`, transform: camera, transitionDuration: `${duration}ms`, transitionTimingFunction: ease }}>
            <div className="lv-cl-page lv-enter">
              <Chrome fn={fn} />
              {code.slice(0, row + 1).map((c, r) => (
                <CodeRow key={r} line={c} r={r} dist={overview ? 0 : Math.abs(row - r)} active={r === row && !overview}>
                  {r < row ? <Segs segs={c.segs} /> : r === row ? (
                    <>
                      <Segs segs={groups.slice(0, at).flat()} />
                      <Typing key={`${line.index}-${word.index}`} segs={group} ms={typeMs} caret={caretColor} snippet={inString} suggest={suggest ? suggestions(code, group, wordRng) : null} />
                    </>
                  ) : null}
                </CodeRow>
              ))}
              {overview && <Terminal fn={fn} lines={code.length} top={(code.length + 0.6) * LH} />}
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}

const cam = (ox: number, oy: number, z: number, rx: number, ry: number, rz: number, col: number, row: number): string =>
  `translate3d(${ox.toFixed(2)}vh, ${oy.toFixed(2)}vh, ${z.toFixed(2)}vh) rotateX(${rx.toFixed(2)}deg) rotateY(${ry.toFixed(2)}deg) rotateZ(${rz.toFixed(2)}deg) ` +
  `translate3d(calc(-1ch * ${col.toFixed(2)}), calc(-1em * ${(row * LH + LH / 2).toFixed(3)}), 0)`;

function CodeRow({ line, r, dist, active, children }: { line: CodeLine; r: number; dist: number; active: boolean; children: ReactNode }) {
  const style: CSSProperties = { top: `${(r * LH).toFixed(3)}em` };
  if (dist > 0) {
    style.filter = `blur(${Math.min(5, 1.2 + dist * 1.3).toFixed(2)}px)`; // depth of field
    style.opacity = Math.max(0.3, 0.9 - dist * 0.18);
  }
  return (
    <div className={`lv-cl-row${active ? " is-active" : ""}`} style={style}>
      <span className="lv-cl-num">{r + 1}</span>
      <span className="lv-cl-code">
        {"    ".repeat(line.indent)}
        {children}
      </span>
    </div>
  );
}

function Segs({ segs }: { segs: readonly Seg[] }) {
  return (
    <>
      {segs.map((s, i) => (
        <span key={i} style={{ color: TOK[s.tok] }}>
          {s.text}
        </span>
      ))}
    </>
  );
}

/** The word being typed: revealed character by character (clip + steps, no layout), the caret
 *  stepping along with it, then blinking. */
function Typing({ segs, ms, caret, snippet, suggest }: { segs: readonly Seg[]; ms: number; caret: string; snippet: boolean; suggest: string[] | null }) {
  const [n] = useState(() => Math.max(1, segChars(segs)));
  const typed = (
    <span className="lv-cl-type lv-enter" style={{ animationDuration: `${ms}ms`, animationTimingFunction: `steps(${n}, end)` }}>
      <Segs segs={segs} />
    </span>
  );
  return (
    <>
      {snippet ? <span className="lv-cl-snip">{typed}</span> : typed}
      <span
        className="lv-cl-caret lv-enter"
        style={{ ["--lv-n" as string]: String(n), background: caret, boxShadow: `0 0 0.35em ${caret}`, animationDuration: `${ms}ms, 1000ms`, animationDelay: `0ms, ${ms}ms`, animationTimingFunction: `steps(${n}, end), step-end` }}
      >
        {suggest !== null && (
          <span className="lv-cl-suggest lv-enter">
            {suggest.map((s, i) => (
              <span key={i} className={i === 0 ? "is-on" : undefined}>
                <i style={{ background: i === 0 ? SYN_METHOD : SYN_FN }} />
                {s}
              </span>
            ))}
          </span>
        )}
      </span>
    </>
  );
}

function suggestions(code: readonly CodeLine[], group: readonly Seg[], rng: () => number): string[] {
  const own = ident(group.find((s) => s.word >= 0)?.text ?? "");
  const pool = [...new Set(code.flatMap((c) => c.segs.filter((s) => s.tok === "id" || s.tok === "method").map((s) => ident(s.text))))].filter((s) => s.length > 1 && s !== own);
  const picks: string[] = [];
  while (picks.length < 2 && pool.length > 0) picks.push(pool.splice(Math.floor(rng() * pool.length), 1)[0]!);
  return [own || "lyric", ...picks];
}

/** Tab bar and breadcrumbs above the first line. */
function Chrome({ fn }: { fn: string }) {
  return (
    <>
      <div className="lv-cl-tabs" style={{ color: SYN_DIM }}>
        <span className="is-on" style={{ color: SYN_PLAIN, borderColor: GLOW_A }}>
          <i style={{ background: SYN_FN }} />
          {fn}.py
        </span>
        <span>
          <i style={{ background: SYN_KW }} />
          lyrics.py
        </span>
      </div>
      <div className="lv-cl-crumbs" style={{ color: SYN_DIM }}>
        src › {fn}.py › <b style={{ color: SYN_KW }}>ƒ</b> {fn}
      </div>
    </>
  );
}

function Terminal({ fn, lines, top }: { fn: string; lines: number; top: number }) {
  return (
    <div className="lv-cl-term lv-enter" style={{ top: `${(top / TERM_EM).toFixed(3)}em`, color: SYN_PLAIN }}>
      <div className="lv-cl-term-tabs" style={{ color: SYN_DIM }}>
        <span>PROBLEMS</span>
        <span>OUTPUT</span>
        <span className="is-on" style={{ color: PAPER, borderColor: GLOW_A }}>
          TERMINAL
        </span>
        <span>PORTS</span>
      </div>
      <div>
        <span style={{ color: SYN_ID }}>PS C:\lyric&gt;</span> python {fn}.py
      </div>
      <div style={{ color: SYN_STR }}>✓ {lines - 1} lines compiled</div>
      <div style={{ color: SYN_DIM }}>exit code 0</div>
    </div>
  );
}
