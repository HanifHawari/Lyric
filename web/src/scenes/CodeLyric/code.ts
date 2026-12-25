// CodeLyric's code (reference video "… VS Code Python 3D Lyric Video"): every lyric line of the
// block becomes one line of Python made of its words (a method call, an assignment, an if, a
// print, and a return at the end), under a def named after the song. Each sung word is exactly
// one segment, so typing can follow the words; the syntax between words is typed with the next
// word, and the syntax after the last word with the last word. Pure and seeded.

import { mulberry32 } from "../../lib/prng";
import type { TimedLine } from "../../lib/timing";

export type Tok = "kw" | "fn" | "id" | "method" | "str" | "punc" | "plain";

export interface Seg {
  text: string;
  tok: Tok;
  word: number; // index in the lyric line's words; -1: syntax
}

export interface CodeLine {
  segs: Seg[];
  indent: number; // levels of 4 spaces
  lyric: number; // TimedLine.index; -1 for the def line
}

type Template = "call" | "assign" | "if" | "print" | "chain";
const TEMPLATES: readonly Template[] = ["call", "assign", "call", "if", "chain", "print", "call"];

/** A word as a Python identifier: lower case letters, digits and underscores. "" if none. */
export function ident(word: string): string {
  return word
    .toLowerCase()
    .normalize("NFKD")
    .replace(/[\u0300-\u036f]/g, "")
    .replace(/[^a-z0-9_]/g, "");
}

const cap = (s: string) => (s.length > 0 ? s[0]!.toUpperCase() + s.slice(1) : s);

/** snake_case name of the song for the def line and the file tab. */
export function snakeName(title: string | undefined): string {
  const name = (title ?? "")
    .toLowerCase()
    .normalize("NFKD")
    .replace(/[\u0300-\u036f]/g, "")
    .replace(/[^a-z0-9]+/g, "_")
    .replace(/^_+|_+$/g, "")
    .slice(0, 22)
    .replace(/_+$/g, "");
  return /^[a-z_]/.test(name) ? name : `song_${name || "lyric"}`;
}

export function buildCode(lines: readonly TimedLine[], from: number, to: number, seed: number, fnName: string): CodeLine[] {
  const rng = mulberry32(seed ^ 0x1b873593);
  const out: CodeLine[] = [
    {
      lyric: -1,
      indent: 0,
      segs: [
        { text: rng() < 0.5 ? "async def " : "def ", tok: "kw", word: -1 },
        { text: fnName, tok: "fn", word: -1 },
        { text: "():", tok: "punc", word: -1 },
      ],
    },
  ];
  let indent = 1;
  for (let l = from; l <= to; l++) {
    const line = lines[l];
    if (line === undefined) continue;
    const words = line.words.map((w) => w.text);
    const last = l === to;
    const t: Template = last ? "print" : (TEMPLATES[Math.floor(rng() * TEMPLATES.length)] ?? "call");
    const segs = last ? returnLine(words) : lineFor(t, words, rng);
    out.push({ lyric: line.index, indent, segs });
    if (t === "if" && !last) indent = 2;
    else indent = 1;
  }
  return out;
}

// --- templates ------------------------------------------------------------------------------
// Every word index 0..n-1 appears exactly once, in order.

const P = (text: string): Seg => ({ text, tok: "punc", word: -1 });
const K = (text: string): Seg => ({ text, tok: "kw", word: -1 });

/** Word i as an identifier piece (camel-cased if asked); words with no letters go in quotes. */
function idSeg(words: readonly string[], i: number, tok: Tok, camel: boolean): Seg {
  const id = ident(words[i] ?? "");
  if (id === "") return { text: `"${words[i] ?? ""}"`, tok: "str", word: i };
  return { text: camel ? cap(id) : id, tok, word: i };
}

/** Words i.. as the words of one string: `"a b c"` (quotes on the first and last). */
function strSegs(words: readonly string[], i: number): Seg[] {
  const segs: Seg[] = [];
  for (let k = i; k < words.length; k++) {
    const open = k === i ? '"' : " ";
    const close = k === words.length - 1 ? '"' : "";
    segs.push({ text: `${open}${words[k]}${close}`, tok: "str", word: k });
  }
  return segs;
}

/** Words i.. as arguments: one or two names, then the rest in a string. */
function argSegs(words: readonly string[], i: number, rng: () => number): Seg[] {
  const segs: Seg[] = [];
  const left = words.length - i;
  if (left <= 0) return segs;
  const names = left === 1 ? 1 : Math.min(left - 1, rng() < 0.5 ? 1 : 2);
  for (let k = 0; k < names; k++) {
    if (k > 0) segs.push(P(", "));
    segs.push(idSeg(words, i + k, "id", false));
  }
  if (i + names < words.length) {
    segs.push(P(", "));
    segs.push(...strSegs(words, i + names));
  }
  return segs;
}

function lineFor(t: Template, words: readonly string[], rng: () => number): Seg[] {
  const n = words.length;
  if (n === 0) return [P("pass")];
  if (n === 1) return [idSeg(words, 0, "method", false), P("()")];
  if (t === "assign" && n >= 3) {
    // a_b = cD("e f")
    return [idSeg(words, 0, "id", false), P("_"), idSeg(words, 1, "id", false), P(" = "), idSeg(words, 2, "method", false), ...(n > 3 ? [P("("), ...strSegs(words, 3), P(")")] : [P("()")])];
  }
  if (t === "if" && n >= 2) {
    // if a.bC(d, "e"):
    const method = Math.min(n - 1, rng() < 0.5 ? 1 : 2);
    const segs: Seg[] = [K("if "), idSeg(words, 0, "id", false)];
    for (let k = 1; k <= method; k++) segs.push(...(k === 1 ? [P("."), idSeg(words, k, "method", false)] : [idSeg(words, k, "method", true)]));
    const args = argSegs(words, method + 1, rng);
    return [...segs, P("("), ...args, P("):")];
  }
  if (t === "print") return [K("print"), P("("), ...strSegs(words, 0), P(")")];
  if (t === "chain" && n >= 3) {
    // a.b(c).d(e, "f")
    return [idSeg(words, 0, "id", false), P("."), idSeg(words, 1, "method", false), P("("), idSeg(words, 2, "id", false), P(")"), ...(n > 3 ? [P("."), idSeg(words, 3, "method", false), P("("), ...argSegs(words, 4, rng), P(")")] : [])];
  }
  // call: a.bC(d, "e f")
  const method = Math.min(n - 1, rng() < 0.6 ? 1 : 2);
  const segs: Seg[] = [idSeg(words, 0, "id", false)];
  for (let k = 1; k <= method; k++) segs.push(...(k === 1 ? [P("."), idSeg(words, k, "method", false)] : [idSeg(words, k, "method", true)]));
  return [...segs, P("("), ...argSegs(words, method + 1, rng), P(")")];
}

function returnLine(words: readonly string[]): Seg[] {
  if (words.length === 0) return [K("return")];
  return [K("return "), P("("), ...strSegs(words, 0), P(")")];
}

// --- typing ---------------------------------------------------------------------------------

/** For each word of a code line: the segments typed with it (syntax before it, the word, and
 *  after the last word the trailing syntax). Index = word index. */
export function typingGroups(segs: readonly Seg[], wordCount: number): Seg[][] {
  const groups: Seg[][] = Array.from({ length: wordCount }, () => []);
  let pending: Seg[] = [];
  let lastWord = -1;
  for (const seg of segs) {
    if (seg.word < 0) {
      pending.push(seg);
      continue;
    }
    groups[seg.word]?.push(...pending, seg);
    pending = [];
    lastWord = seg.word;
  }
  if (lastWord >= 0) groups[lastWord]?.push(...pending);
  return groups;
}

export const segChars = (segs: readonly Seg[]): number => segs.reduce((n, s) => n + [...s.text].length, 0);
