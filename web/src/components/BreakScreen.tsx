// Shown while no lyric is sung: the intro before the first line, a long instrumental break
// (> LONG_GAP_MS), the outro, an instrumental track, and while the lyrics are on their way.
// Instead of three dots: the song's album cover and title, brought to life on both screens.
//   main (monitor): the cover as a living 3D card on a glossy floor, flying in from the back;
//                   beside it a tag with a small equalizer, the title spelled in letter by
//                   letter, the artist, and a bar filling up until the lyrics come back.
//   sub (laptop):   the record sliding out of its sleeve (the cover) and spinning, the title and
//                   artist below, the same bar.
// Behind both: the cover blurred into swirling color fields with dust drifting in the light.
// Everything moves with CSS animations whose phase comes from the song position (frozen by
// .lv-paused); React renders once per break, and again only after a seek.

import { type CSSProperties, useEffect, useMemo, useState } from "react";
import type { ScreenKind } from "../config";
import { clock } from "../lib/clock";
import { hashString } from "../lib/prng";
import type { TrackInfo } from "../lib/protocol";
import { FluidCover, LivingCover, Motes, useCoverUrl, Vinyl } from "../scenes/cover";
import { alpha, GLOW_A, GLOW_B, PAPER } from "../scenes/palette";
import { fitParagraph } from "../scenes/shared";
import "./break.css";

export type BreakKind = "intro" | "interlude" | "outro" | "instrumental" | "loading";

const LABEL: Record<BreakKind, string> = {
  intro: "INTRO",
  interlude: "INTERLUDE",
  outro: "OUTRO",
  instrumental: "INSTRUMENTAL",
  loading: "MEMUAT LIRIK",
};
const EXIT_MS = 450; // fade out this long before the lyrics come back
const LETTER_STEP_MS = 32;
const MAX_LETTER_DELAY_MS = 900;
const SEEK_JUMP_MS = 400; // a position jump larger than this is a seek
const BARS = [0.62, 1, 0.78, 0.92, 0.55, 0.85, 0.7];

interface BreakScreenProps {
  screen: ScreenKind;
  track: TrackInfo;
  kind: BreakKind;
  /** Song time (ms) the break began and the lyrics come back; null when unknown. */
  fromMs?: number | null;
  untilMs?: number | null;
}

const getNow = () => clock.now();

export function BreakScreen(props: BreakScreenProps) {
  const epoch = useSeekEpoch();
  // A seek inside the break re-derives every song-time based delay.
  return <BreakView key={epoch} {...props} />;
}

function BreakView({ screen, track, kind, fromMs = null, untilMs = null }: BreakScreenProps) {
  const url = useCoverUrl();
  const t0 = useMemo(() => getNow(), []);
  const seed = useMemo(() => hashString(track.id), [track.id]);

  // Bar: fills from the break's start to the moment the lyrics come back.
  const span = fromMs !== null && untilMs !== null ? untilMs - fromMs : 0;
  const bar: CSSProperties | null =
    span > 0 ? { animationDuration: `${Math.round(span)}ms`, animationDelay: `${-Math.round(Math.max(0, Math.min(span, t0 - fromMs!)))}ms` } : null;
  // Exit: everything fades just before the lyrics return (only if there is time for it).
  const exitDelay = untilMs !== null ? untilMs - EXIT_MS - t0 : -1;
  const exit: CSSProperties | undefined = exitDelay > 0 ? { animationDelay: `${Math.round(exitDelay)}ms` } : undefined;

  return (
    <div className="lv-break absolute inset-0 overflow-hidden" data-break={kind} style={{ color: PAPER }}>
      <FluidCover url={url} shade={0.55} grain />
      <Motes seed={seed} getNow={getNow} color={GLOW_A} count={22} />
      <div className={`lv-break-content${exit !== undefined ? " lv-break-exit" : ""}`} style={exit}>
        {screen === "main" ? (
          <MainLayout track={track} url={url} seed={seed} kind={kind} bar={bar} />
        ) : (
          <SubLayout track={track} url={url} seed={seed} kind={kind} bar={bar} />
        )}
      </div>
    </div>
  );
}

interface LayoutProps {
  track: TrackInfo;
  url: string | null;
  seed: number;
  kind: BreakKind;
  bar: CSSProperties | null;
}

const COVER_MAIN = "min(58vh, 36vw)";
const COVER_SUB = "min(46vh, 30vw)";

function MainLayout({ track, url, seed, kind, bar }: LayoutProps) {
  return (
    <div className="lv-break-main">
      <div className="lv-break-cover-slot" style={{ width: COVER_MAIN, height: COVER_MAIN }}>
        <LivingCover url={url} size={COVER_MAIN} seed={seed} getNow={getNow} entrance reflection glow={alpha(GLOW_A, 45)} title={track.title} style={{ left: 0, top: 0 }} />
      </div>
      <div className="lv-break-text">
        <Tag kind={kind} />
        <Title text={track.title} size={fitParagraph(track.title, 11, 40, 34)} />
        <p className="lv-break-artist lv-display lv-enter" style={{ color: alpha(PAPER, 72) }}>
          {track.artist}
        </p>
        <Bar style={bar} />
      </div>
    </div>
  );
}

function SubLayout({ track, url, seed, kind, bar }: LayoutProps) {
  return (
    <div className="lv-break-sub">
      {/* The record slides out to the right of its sleeve: shift left to center the pair. */}
      <div className="lv-break-vinyl-slot" style={{ width: COVER_SUB, height: COVER_SUB }}>
        <Vinyl url={url} size={COVER_SUB} seed={seed} getNow={getNow} durationMs={track.durationMs} title={track.title} />
      </div>
      <div className="lv-break-text is-center">
        <Tag kind={kind} />
        <Title text={track.title} size={fitParagraph(track.title, 8, 80, 15)} />
        <p className="lv-break-artist lv-display lv-enter" style={{ color: alpha(PAPER, 72) }}>
          {track.artist}
        </p>
        <Bar style={bar} />
      </div>
    </div>
  );
}

function Tag({ kind }: { kind: BreakKind }) {
  return (
    <div className="lv-break-tag lv-enter" style={{ color: GLOW_A }}>
      <span className="lv-break-eq" aria-hidden="true">
        {BARS.map((h, i) => (
          <i key={i} style={{ ["--lv-eq-h" as string]: String(h), animationDuration: `${520 + ((i * 137) % 380)}ms`, background: i % 2 ? GLOW_B : GLOW_A }} />
        ))}
      </span>
      <span className="lv-display">{LABEL[kind]}</span>
    </div>
  );
}

/** The title spelled in letter by letter; words never break inside. */
function Title({ text, size }: { text: string; size: string }) {
  const words = useMemo(() => text.split(/\s+/).filter(Boolean), [text]);
  let k = 0;
  return (
    <h1 className="lv-break-title lv-display" style={{ fontSize: size }} aria-label={text}>
      {words.map((word, w) => (
        <span key={w} className="lv-break-word" aria-hidden="true">
          {[...word].map((ch, i) => {
            const delay = Math.min(MAX_LETTER_DELAY_MS, 350 + k++ * LETTER_STEP_MS);
            return (
              <span key={i} className="lv-break-letter lv-enter" style={{ animationDelay: `${delay}ms` }}>
                {ch}
              </span>
            );
          })}
        </span>
      ))}
    </h1>
  );
}

function Bar({ style }: { style: CSSProperties | null }) {
  if (style === null) return null;
  return (
    <div className="lv-break-bar lv-enter" aria-hidden="true">
      <div className="lv-break-bar-clip">
        <div className="lv-break-bar-fill" style={{ ...style, background: `linear-gradient(90deg, ${GLOW_B}, ${GLOW_A})` }} />
      </div>
      <div className="lv-break-bar-run" style={style}>
        <span className="lv-break-bar-head" style={{ background: PAPER, boxShadow: `0 0 1.2vh ${GLOW_A}` }} />
      </div>
    </div>
  );
}

/** Bumps when the song position jumps (a seek): one state change per seek, never per frame. */
function useSeekEpoch(): number {
  const [epoch, setEpoch] = useState(0);
  useEffect(() => {
    let lastNow = clock.now();
    let lastWall = Date.now();
    return clock.subscribe((now) => {
      const wall = Date.now();
      // While paused the song stands still, so only a playing clock is expected to advance.
      const expected = clock.playing ? wall - lastWall : 0;
      if (Math.abs(now - lastNow - expected) > SEEK_JUMP_MS) setEpoch((e) => e + 1);
      lastNow = now;
      lastWall = wall;
    });
  }, []);
  return epoch;
}
