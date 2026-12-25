// Scene 7: Relay. The monitor (left) and the laptop (right) pass the lyric between them across
// the bezel. A line starts as a row of 3D cards on one screen; as each word is sung it pops
// toward the viewer, spins edge-on and slips out through the bezel edge, comes out of the other
// screen's edge and lands in its slot with a shockwave, until the first screen is empty and the
// sentence stands on the other. The next line flips in on that screen (the landed cards flip
// away like a split-flap board) and its words fly back. Floor grid underneath, glowing bezel.
//
// Timing: every flight is mounted once per line with CSS delays derived from one song-time read
// (getNow at line start), so nothing re-renders per frame; per-word renders change nothing in
// the DOM. A seek inside a line remounts it (useJumpEpoch) to re-derive the delays.

import { type RefObject, useLayoutEffect, useMemo, useRef } from "react";
import { DotsScreen } from "../../components/DotsScreen";
import type { TimedLine } from "../../lib/timing";
import { extrude, FloorGrid } from "../depth";
import type { Flow } from "../motion";
import { alpha, GLOW_A, GLOW_B, INK, mix, PAPER } from "../palette";
import { fitParagraph } from "../shared";
import type { ScenePalette, SceneProps } from "../types";
import "./styles.css";
import {
  EXIT_MS,
  FLIP_OUT_STAGGER_MS,
  flightOf,
  GHOST_LAGS_MS,
  hotUntil,
  revealAt,
  type RelaySide,
  relayDirection,
  sourceSide,
} from "./timeline";

export const RELAY_PALETTE: ScenePalette = { bg: INK, fg: PAPER, muted: alpha(PAPER, 60) };

const GHOST_OPACITY = [0.3, 0.14] as const;
const WAITING_TEXT = mix(PAPER, INK, 70);
const BEZEL_EXTRA = 0.05; // of the screen width: cards travel this far past the edge
const ms = (value: number) => `${Math.round(value)}ms`;

/**
 * Counts seeks: bumps when the cursor jumps inside the same line (backwards, skipping words, or
 * onto the next word long after it began: a short seek forward, or one made while paused). The
 * line's flights are keyed by it, so they remount with fresh delays. Equal values (re-renders,
 * StrictMode double renders) are not jumps. Reads the clock only when the word moves on by one.
 */
const LATE_STEP_MS = 400; // a word change noticed this long after the word's start was a seek
function useJumpEpoch(lineKey: number, wordIndex: number, wordStart: number | undefined, getNow: () => number): number {
  const ref = useRef({ lineKey, wordIndex, epoch: 0 });
  const last = ref.current;
  const step = last.lineKey === lineKey && wordIndex === last.wordIndex + 1;
  const late = step && wordStart !== undefined && getNow() - wordStart > LATE_STEP_MS;
  if (last.lineKey === lineKey && (wordIndex < last.wordIndex || wordIndex > last.wordIndex + 1 || late)) last.epoch += 1;
  last.lineKey = lineKey;
  last.wordIndex = wordIndex;
  return last.epoch;
}

/**
 * Writes each slot's distance to (and past) this screen's bezel edge into --lv-dx, in px: the
 * monitor's bezel is its right edge, the laptop's its left edge. Measured before paint and on
 * resize; slots themselves are never transformed until they flip out, so layout boxes are true.
 */
function useBezelOffsets(stageRef: RefObject<HTMLDivElement | null>, screen: RelaySide, deps: readonly unknown[]) {
  useLayoutEffect(() => {
    const stage = stageRef.current;
    if (stage === null) return;
    const measure = () => {
      const box = stage.getBoundingClientRect();
      const extra = box.width * BEZEL_EXTRA;
      for (const slot of stage.querySelectorAll<HTMLElement>("[data-relay-slot]")) {
        const r = slot.getBoundingClientRect();
        const dx = screen === "main" ? box.right - r.left + extra : box.left - r.right - extra;
        slot.style.setProperty("--lv-dx", `${dx.toFixed(1)}px`);
      }
    };
    measure();
    window.addEventListener("resize", measure);
    return () => window.removeEventListener("resize", measure);
  }, [stageRef, screen, ...deps]); // deps: whatever changes the slots (fixed length)
}

interface CardProps {
  line: TimedLine;
  index: number;
  t0: number; // song time the delays are relative to
}

/** A word waiting on the source screen, then lifting and flying out through the bezel. */
function SourceCard({ line, index, t0 }: CardProps) {
  const word = line.words[index]!; // index comes from line.words.map
  const flight = flightOf(word);
  const reveal = revealAt(line, index) - t0;
  return (
    <span className="lv-relay-slot" data-relay-slot="">
      <span className="lv-relay-reveal" style={{ animationDelay: ms(reveal) }}>
        {GHOST_LAGS_MS.map((lag, g) => (
          <span
            key={g}
            className="lv-relay-card lv-relay-ghost-out"
            style={{ animationDelay: ms(flight.exit - t0 + lag), ["--lv-ghost-o" as string]: GHOST_OPACITY[g] }}
            aria-hidden="true"
          >
            {word.text}
          </span>
        ))}
        <span className="lv-relay-card lv-relay-out" style={{ animationDelay: `${ms(flight.lift - t0)}, ${ms(flight.exit - t0)}` }}>
          {word.text}
          <span className="lv-relay-hot lv-relay-hot-on" style={{ animationDelay: ms(flight.lift - t0) }} aria-hidden="true">
            {word.text}
          </span>
        </span>
      </span>
    </span>
  );
}

/** A slot on the destination screen: empty until its word flies in from the bezel and lands. */
function DestCard({ line, index, t0, flipOutAt }: CardProps & { flipOutAt: number | null }) {
  const word = line.words[index]!; // index comes from line.words.map
  const flight = flightOf(word);
  const flipStyle = flipOutAt === null ? undefined : { animationDelay: ms(flipOutAt - t0 + index * FLIP_OUT_STAGGER_MS) };
  return (
    <span className={flipOutAt === null ? "lv-relay-slot" : "lv-relay-slot lv-relay-flipout"} style={flipStyle} data-relay-slot="">
      <span className="lv-relay-shock" style={{ animationDelay: ms(flight.land - t0) }} aria-hidden="true" />
      {GHOST_LAGS_MS.map((lag, g) => (
        <span
          key={g}
          className="lv-relay-card lv-relay-ghost-in"
          style={{ animationDelay: ms(flight.enter - t0 + lag), ["--lv-ghost-o" as string]: GHOST_OPACITY[g] }}
          aria-hidden="true"
        >
          {word.text}
        </span>
      ))}
      <span className="lv-relay-card lv-relay-in" style={{ animationDelay: ms(flight.enter - t0) }}>
        {word.text}
        <span className="lv-relay-hot lv-relay-hot-off" style={{ animationDelay: ms(hotUntil(line, index) - t0) }} aria-hidden="true">
          {word.text}
        </span>
      </span>
    </span>
  );
}

interface LayerProps {
  line: TimedLine;
  role: "source" | "dest";
  direction: Flow;
  t0: number;
  flipOutAt?: number | null; // previous line only: when its cards flip away
}

function LineLayer({ line, role, direction, t0, flipOutAt = null }: LayerProps) {
  return (
    <div
      className="lv-relay-layer"
      style={{
        fontSize: fitParagraph(line.text, 15, 84, 50),
        color: role === "source" ? WAITING_TEXT : PAPER, // waiting words a step back from landed ones
        ["--lv-dir" as string]: direction,
      }}
    >
      <div className="lv-relay-words">
        {line.words.map((word, i) =>
          role === "source" ? (
            <SourceCard key={word.index} line={line} index={i} t0={t0} />
          ) : (
            <DestCard key={word.index} line={line} index={i} t0={t0} flipOutAt={flipOutAt} />
          ),
        )}
      </div>
    </div>
  );
}

/** Bezel glow on this screen's inner edge, flaring each time a word passes through. */
function BezelEdge({ screen, line, role, t0 }: { screen: RelaySide; line: TimedLine; role: "source" | "dest"; t0: number }) {
  return (
    <div className={screen === "main" ? "lv-relay-edge is-right" : "lv-relay-edge is-left"} aria-hidden="true">
      <div className="lv-relay-portal" />
      {line.words.map((word) => {
        const flight = flightOf(word);
        const at = role === "source" ? flight.cross - EXIT_MS * 0.2 : flight.enter;
        return <span key={word.index} className="lv-relay-portal lv-relay-pulse" style={{ animationDelay: ms(at - t0) }} />;
      })}
    </div>
  );
}

export function RelayView({ screen, lines, lineIndex, wordIndex, blockStart, flow, getNow }: SceneProps & { screen: RelaySide }) {
  const line = lineIndex >= 0 ? lines[lineIndex] : undefined;
  const epoch = useJumpEpoch(line?.index ?? -1, wordIndex, line?.words[wordIndex]?.start, getNow);
  // One song-time read per line (and per seek): every delay below is relative to it.
  const t0 = useMemo(() => (line === undefined ? 0 : getNow()), [line, epoch, getNow]);
  const stageRef = useRef<HTMLDivElement>(null);
  // The previous line stays on this screen only if it landed here (this screen was its
  // destination) and this scene showed it (it is inside the block).
  const prev = lineIndex - 1 >= blockStart ? lines[lineIndex - 1] : undefined;
  useBezelOffsets(stageRef, screen, [line, prev, epoch]);

  if (line === undefined) return <DotsScreen palette={RELAY_PALETTE} />;

  const direction = relayDirection(flow, lineIndex, blockStart);
  const role = sourceSide(direction) === screen ? "source" : "dest";
  const showPrev = prev !== undefined && role === "source"; // this screen was prev's destination

  return (
    <div
      ref={stageRef}
      className="lv-display lv-relay-stage"
      style={{
        background: INK,
        color: PAPER,
        textShadow: extrude(mix(GLOW_A, INK, 42), 0.1, 5),
        ["--lv-relay-hot" as string]: GLOW_A, // vivid on ink (>= 4.5:1, test_theme), pink on gray covers
        ["--lv-relay-hot-glow" as string]: alpha(GLOW_A, 60),
        ["--lv-relay-portal" as string]: GLOW_A,
      }}
      data-relay-role={role}
    >
      <FloorGrid background={INK} line={alpha(GLOW_B, 80)} glow={alpha(GLOW_A, 40)} horizon="64%" />
      {showPrev && (
        <LineLayer
          key={`out-${prev.index}-${epoch}`}
          line={prev}
          role="dest"
          direction={-direction as Flow}
          t0={t0}
          flipOutAt={line.start - 20}
        />
      )}
      <LineLayer key={`line-${line.index}-${epoch}`} line={line} role={role} direction={direction} t0={t0} />
      <BezelEdge key={`edge-${line.index}-${epoch}`} screen={screen} line={line} role={role} t0={t0} />
    </div>
  );
}
