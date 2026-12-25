import { useMemo, useState } from "react";
import type { ScreenKind } from "../config";
import { clock } from "../lib/clock";
import type { LyricCursor, TimedLine, TimedWord } from "../lib/timing";
import { type Flow, flowFor, sweepDelayMs, transitionFor } from "../scenes/motion";
import { blockForLine, resolveScene, type ScenePlan } from "../scenes/plan";
import type { SceneProps } from "../scenes/types";

const getNow = () => clock.now(); // stable identity: scenes may use it as a memo dependency
const PREV_WORDS = 3;

interface SceneStageProps {
  screen: ScreenKind;
  lines: TimedLine[];
  plan: ScenePlan;
  cursor: LyricCursor; // phase "line" or "gap" (gap = long pause: scenes show their dots)
  nudge: number;
  paused: boolean;
}

/** Up to `count` words before (lineIndex, wordIndex), most recent first, across line breaks. */
function previousWords(lines: readonly TimedLine[], lineIndex: number, wordIndex: number, count: number): TimedWord[] {
  const out: TimedWord[] = [];
  for (let l = lineIndex, w = wordIndex - 1; l >= 0 && out.length < count; l--) {
    const words = lines[l]?.words ?? [];
    if (l !== lineIndex) w = words.length - 1;
    for (; w >= 0 && out.length < count; w--) {
      const word = words[w];
      if (word !== undefined) out.push(word);
    }
  }
  return out;
}

/**
 * Renders the active block's scene. Between blocks: a hard cut, a short white flash, or a sweep:
 * a panel in the new scene's color slides off sideways, first on the screen the flow starts
 * from, then on the other, so it crosses from the monitor to the laptop or back (PRD 7.4).
 */
export function SceneStage({ screen, lines, plan, cursor, nudge, paused }: SceneStageProps) {
  const block = blockForLine(plan, cursor.lineIndex);

  const props = useMemo<SceneProps | null>(() => {
    if (block === undefined) return null;
    const from = Math.max(0, block.firstLine - 1); // one context line before and after the block
    const to = Math.min(lines.length - 1, block.lastLine + 1);
    const inLine = cursor.phase === "line";
    const line = inLine ? lines[cursor.lineIndex] : undefined;
    return {
      lines: lines.slice(from, to + 1),
      lineIndex: inLine ? cursor.lineIndex - from : -1,
      wordIndex: inLine ? cursor.wordIndex : -1,
      word: line?.words[cursor.wordIndex] ?? null,
      prevWords: inLine ? previousWords(lines, cursor.lineIndex, cursor.wordIndex, PREV_WORDS) : [],
      blockSeed: block.seed,
      runSeed: plan.blocks[block.run]?.seed ?? block.seed,
      getNow,
      paused,
      blockStart: block.firstLine - from,
      blockEnd: block.lastLine - from,
      flow: flowFor(block.seed),
      songLines: lines,
      songOffset: from,
      stanzaOf: plan.lineToBlock,
    };
  }, [block, lines, cursor, paused, plan]);

  if (block === undefined || props === null) return null;
  const scene = resolveScene(block.sceneIndex, nudge);
  const View = screen === "main" ? scene.Main : scene.Sub;
  const transition = transitionFor(block.seed); // deterministic: same choice in both tabs
  // Keyed by run, not block: a long scene's second block keeps the same view, no transition.
  const key = `${block.run}:${scene.id}`;

  return (
    // data-*: inspectable in DevTools and by the two-screen / motion checks.
    <div
      className="absolute inset-0"
      data-scene={scene.id}
      data-block={block.index}
      data-transition={transition}
      data-flow={props.flow}
    >
      <View key={key} {...props} />
      {transition === "flash" && <div key={`flash-${key}`} className="lv-flash lv-enter" aria-hidden="true" />}
      {transition === "sweep" && (
        <Sweep key={`sweep-${key}`} color={scene.palette[screen].fg} flow={props.flow} delayMs={sweepDelayMs(screen, props.flow)} />
      )}
    </div>
  );
}

/** Solid panel that covers the screen at the cut, then slides off in the flow direction. */
function Sweep({ color, flow, delayMs }: { color: string; flow: Flow; delayMs: number }) {
  const [done, setDone] = useState(false);
  if (done) return null;
  return (
    <div
      className="lv-sweep lv-enter"
      style={{
        background: color,
        animationDelay: `${delayMs}ms`,
        ["--lv-sweep-to" as string]: `${flow * 100}%`,
        ["--lv-skew" as string]: `${-flow * 12}deg`,
      }}
      onAnimationEnd={() => setDone(true)}
      aria-hidden="true"
    />
  );
}
