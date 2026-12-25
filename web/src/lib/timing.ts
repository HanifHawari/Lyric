// Per-word timing (PRD 7.3) and "where are we now" lookup.
//
// LRC from LRCLIB only has line timestamps, so word times are estimated: a line lasts until
// the next line (max 8 s), the last 15 % is left as a breath, and words are split by character
// weight. A line followed by an instrumental break is not sung over the whole break, though:
// the song's own singing pace (from its lines sung back to back) limits how long a line's words
// may take, so its last words do not trail seconds behind the singer. Enhanced <mm:ss.xx> word
// tags, when present, are used as-is.

import { parseLineWords, type ParsedWord } from "./lrc";
import type { LyricLine } from "./protocol";

export interface TimedWord {
  start: number;
  end: number;
  text: string;
  index: number; // position within its line
}

export interface TimedLine {
  start: number;
  end: number; // when the line stops being shown (next line, pause marker, or the 8 s cap)
  text: string;
  words: TimedWord[];
  index: number; // position within the timed lines
}

export const MAX_LINE_MS = 8000;
export const LINE_TAIL_RATIO = 0.15;
export const LONG_GAP_MS = 4000; // PRD 7.5: longer silences show the three dots
const WORD_BASE_WEIGHT = 1; // so very short words ("I", "a") still get readable time
// Singing pace: weight units per ms. Lines whose words get between PACE_MIN_SPAN_MS and the
// 8 s cap are samples; the PACE_PERCENTILE rate (the faster lines are the ones sung back to
// back, the slower ones include a break) is the song's pace. A line may be sung SING_SLACK
// times slower than that. MIN_PACE: the slowest believable singing (~5 letters/s), so a song
// with a break after every line is still not stretched across the breaks.
const PACE_MIN_SPAN_MS = 800;
const PACE_MIN_SAMPLES = 4;
const PACE_PERCENTILE = 0.8;
export const SING_SLACK = 1.25;
export const MIN_PACE = 5 / 1000;

/** Weight of a word: letters/digits (punctuation ignored) plus a base. */
export function wordWeight(text: string): number {
  const letters = text.replace(/[^\p{L}\p{N}]/gu, "").length;
  return WORD_BASE_WEIGHT + Math.max(1, letters);
}

function lineWeight(words: readonly ParsedWord[]): number {
  return words.reduce((sum, word) => sum + wordWeight(word.text), 0);
}

/** Pace (weight per ms) from (weight, span) samples of one song, or null with too few lines. */
export function singingPace(samples: readonly { weight: number; spanMs: number }[]): number | null {
  const rates = samples
    .filter((sample) => sample.spanMs >= PACE_MIN_SPAN_MS && sample.weight > 0)
    .map((sample) => sample.weight / sample.spanMs)
    .sort((a, b) => a - b);
  if (rates.length < PACE_MIN_SAMPLES) return null;
  const rate = rates[Math.floor((rates.length - 1) * PACE_PERCENTILE)] ?? MIN_PACE;
  return Math.max(MIN_PACE, rate);
}

/** Time over which a line's words are spread: its usable time, shortened to the song's pace. */
export function sungSpan(weight: number, usableMs: number, pace: number | null): number {
  if (pace === null) return usableMs;
  return Math.min(usableMs, (weight / pace) * SING_SLACK);
}

function wordsByWeight(words: ParsedWord[], start: number, spanMs: number): TimedWord[] {
  const weights = words.map((word) => wordWeight(word.text));
  const total = weights.reduce((sum, weight) => sum + weight, 0);
  let cursor = start;
  return words.map((word, index) => {
    const duration = (spanMs * (weights[index] ?? 1)) / total;
    const timed = { start: cursor, end: cursor + duration, text: word.text, index };
    cursor += duration;
    return timed;
  });
}

function wordsFromTags(words: ParsedWord[], endTag: number | null, start: number, end: number): TimedWord[] {
  return words.map((word, index) => {
    const wordStart = word.t ?? start;
    const next = words[index + 1];
    const fallbackEnd = Math.max(wordStart + 300, start + (end - start) * (1 - LINE_TAIL_RATIO));
    const wordEnd = next?.t ?? endTag ?? fallbackEnd;
    return { start: wordStart, end: Math.max(wordStart, wordEnd), text: word.text, index };
  });
}

/**
 * Turn helper lines (`text: ""` = pause marker) into timed lines with timed words.
 * Pause markers end the previous line but are not returned themselves.
 */
export function buildTimedLines(lines: readonly LyricLine[], durationMs: number): TimedLine[] {
  const sorted = [...lines].sort((a, b) => a.t - b.t);

  // First pass: each line's time slot.
  const slots: { start: number; end: number; parsed: ReturnType<typeof parseLineWords> }[] = [];
  sorted.forEach((line, i) => {
    if (line.text.trim() === "") return;
    const parsed = parseLineWords(line.text);
    if (parsed.words.length === 0) return;
    const next = sorted[i + 1];
    const limit = next !== undefined ? next.t : durationMs > line.t ? durationMs : line.t + MAX_LINE_MS;
    const start = line.t;
    slots.push({ start, end: start + Math.max(1, Math.min(limit - start, MAX_LINE_MS)), parsed });
  });

  // The song's singing pace, from its untagged lines.
  const usable = (slot: { start: number; end: number }) => (slot.end - slot.start) * (1 - LINE_TAIL_RATIO);
  const pace = singingPace(
    slots.filter((slot) => !slot.parsed.hasWordTimes).map((slot) => ({ weight: lineWeight(slot.parsed.words), spanMs: usable(slot) })),
  );

  return slots.map(({ start, end, parsed }, index) => {
    const words = parsed.hasWordTimes
      ? wordsFromTags(parsed.words, parsed.endTag, start, end)
      : wordsByWeight(parsed.words, start, sungSpan(lineWeight(parsed.words), usable({ start, end }), pace));
    const lastWord = words[words.length - 1];
    const lineEnd = lastWord !== undefined ? Math.max(end, lastWord.end) : end;
    return { start, end: lineEnd, text: parsed.text, words, index };
  });
}

export type CursorPhase = "intro" | "line" | "gap";

export interface LyricCursor {
  phase: CursorPhase; // intro: before the first line; gap: silence > LONG_GAP_MS
  lineIndex: number; // -1 during intro
  wordIndex: number; // -1 unless phase === "line"
}

export const INTRO_CURSOR: LyricCursor = { phase: "intro", lineIndex: -1, wordIndex: -1 };

export function sameCursor(a: LyricCursor, b: LyricCursor): boolean {
  return a.phase === b.phase && a.lineIndex === b.lineIndex && a.wordIndex === b.wordIndex;
}

/** Index of the last item with start <= t, or -1. Items must be sorted by start. */
export function lastStartedIndex(items: readonly { start: number }[], t: number): number {
  let lo = 0;
  let hi = items.length - 1;
  let found = -1;
  while (lo <= hi) {
    const mid = (lo + hi) >> 1;
    const item = items[mid];
    if (item !== undefined && item.start <= t) {
      found = mid;
      lo = mid + 1;
    } else {
      hi = mid - 1;
    }
  }
  return found;
}

/**
 * Where the song is at `nowMs`. After a line ends, short silences keep the last word on screen;
 * silences longer than LONG_GAP_MS (before the next line or the song end) become a "gap".
 */
export function findCursor(lines: readonly TimedLine[], nowMs: number, durationMs: number): LyricCursor {
  const lineIndex = lastStartedIndex(lines, nowMs);
  const line = lines[lineIndex];
  if (line === undefined) return INTRO_CURSOR;

  const lastWordIndex = line.words.length - 1;
  if (nowMs < line.end) {
    return { phase: "line", lineIndex, wordIndex: Math.max(0, lastStartedIndex(line.words, nowMs)) };
  }
  const nextStart = lines[lineIndex + 1]?.start ?? Math.max(durationMs, line.end);
  if (nextStart - line.end > LONG_GAP_MS) return { phase: "gap", lineIndex, wordIndex: -1 };
  return { phase: "line", lineIndex, wordIndex: lastWordIndex };
}
