// Text width estimates (in em) for the two scene fonts, so fitted text never runs off screen.
// Advance widths measured in Chrome from the self-hosted fonts: Montserrat 800 with the
// .lv-display tracking (-0.025em), Anton 400 capitals with RingLyric's tracking (+0.01em).
// Letters are grouped by width; accented and other letters count as average ones.

export type FontFace = "display" | "condensed";

function displayGlyph(c: string): number {
  if (c === " ") return 0.27;
  if ("ijlI'.,!:;|".includes(c)) return 0.3;
  if ("frt1-()\"".includes(c)) return 0.42;
  if (c === "m" || c === "w") return 1.02;
  if (c === "M") return 0.94;
  if (c === "W") return 1.16;
  if (c >= "A" && c <= "Z") return 0.76; // capitals 0.53-0.82
  return 0.65; // lowercase and digits 0.52-0.68
}

function condensedGlyph(c: string): number {
  if (c === " ") return 0.24;
  if ("I'.,!:;|".includes(c)) return 0.25;
  if ("EFLTZ1-()\"".includes(c)) return 0.42;
  if (c === "M" || c === "W") return 0.77;
  return 0.51; // capitals and digits 0.46-0.51
}

/** Width of `text` in em, set in `face` (condensed is set in capitals). */
export function textEm(text: string, face: FontFace = "display"): number {
  const glyph = face === "display" ? displayGlyph : condensedGlyph;
  const chars = face === "display" ? text : text.toUpperCase();
  let em = 0;
  for (const c of chars) em += glyph(c);
  return em;
}
