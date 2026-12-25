// Word-level LRC parsing for one lyric line.
//
// Line-level LRC (timestamps, metadata tags, [offset:], multi-timestamp lines, pause markers)
// is already handled by the helper (M2 decision in TASKS.md). A line's text may still carry
// enhanced LRC word tags, e.g. "<00:12.30>paper <00:12.80>boats<00:13.40>".

export interface ParsedWord {
  text: string;
  t: number | null; // ms from an enhanced word tag, null when the word has none
}

export interface ParsedLine {
  text: string; // words joined by single spaces, tags removed
  words: ParsedWord[];
  endTag: number | null; // a trailing tag after the last word marks when it ends
  hasWordTimes: boolean; // every word has a tag, in non-decreasing order
}

const WORD_TAG = /<(\d{1,3}):(\d{1,2})(?:[.:](\d{1,3}))?>/g;

/** "<01:02.5>" parts -> ms. Fractions: "5" = 500 ms, "12" = 120 ms, "123" = 123 ms. */
export function tagToMs(minutes: string, seconds: string, fraction: string | undefined): number {
  const millis = Number((fraction ?? "0").padEnd(3, "0").slice(0, 3));
  return (Number(minutes) * 60 + Number(seconds)) * 1000 + millis;
}

export function stripWordTags(text: string): string {
  return text.replace(WORD_TAG, "").replace(/\s+/g, " ").trim();
}

export function parseLineWords(text: string): ParsedLine {
  const words: ParsedWord[] = [];
  let pendingTag: number | null = null;
  let previousEndsInWord = false;
  let cursor = 0;

  const addSegment = (segment: string): void => {
    if (segment === "") return; // consecutive tags: keep the previous state
    const tokens = segment.split(/\s+/).filter((token) => token !== "");
    const continuesWord = previousEndsInWord && !/^\s/.test(segment);
    tokens.forEach((token, i) => {
      const last = words[words.length - 1];
      if (i === 0 && continuesWord && last !== undefined) {
        // A tag inside a word ("beau<00:01.20>tiful") is syllable timing: keep the word whole.
        last.text += token;
        pendingTag = null;
        return;
      }
      words.push({ text: token, t: pendingTag });
      pendingTag = null;
    });
    previousEndsInWord = !/\s$/.test(segment);
  };

  for (const match of text.matchAll(WORD_TAG)) {
    addSegment(text.slice(cursor, match.index));
    pendingTag = tagToMs(match[1] ?? "0", match[2] ?? "0", match[3]);
    cursor = match.index + match[0].length;
  }
  addSegment(text.slice(cursor));

  let hasWordTimes = words.length > 0;
  let lastTime = -Infinity;
  for (const word of words) {
    if (word.t === null || word.t < lastTime) {
      hasWordTimes = false;
      break;
    }
    lastTime = word.t;
  }

  return { text: words.map((word) => word.text).join(" "), words, endTag: pendingTag, hasWordTimes };
}
