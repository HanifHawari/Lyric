// Scene 10 main: the dark lyric card from the user's screenshot. Song title, "Lagu <artist>" in
// amber, a row of tabs with "Lirik" picked, a rule, then the song as a list in stanzas. The line
// being sung is amber (sung words full, the rest paler) and sits at the top of the list: at each
// new line the list scrolls up and the card, floating at a slight 3D angle like a filmed phone,
// gets a small camera kick; over the block the camera slowly pushes in. The album cover lives in
// the corner, turning slowly under a drifting light leak (cover.tsx).

import { type ReactElement, useEffect, useLayoutEffect, useMemo, useRef } from "react";
import { Dots } from "../../components/Dots";
import { FluidCover, LivingCover, useCoverUrl, useTrack } from "../cover";
import { textEm } from "../metrics";
import { AMBER, alpha } from "../palette";
import type { SceneProps } from "../types";
import { AHEAD_TEXT, CARD_TEXT } from "./look";
import "./styles.css";

const CHIPS = ["Ringkasan", "Lirik", "Video", "Dengarkan"];
const ACTIVE_CHIP = 1;
const ROWS_BEFORE = 3; // song lines kept above the block (already scrolled away)
const ROWS_AFTER = 16; // and below it, to fill the card
const WAIT_ROW_VH = 6.5; // room above the next line for the dots during a pause

/**
 * Title size that keeps it on one line beside the cover: the card is min(66vw, 116vh) wide
 * (styles.css) and the cover, menu and padding take about 32vh of it.
 */
function titleSize(title: string): string {
  const em = Math.max(1, textEm(title));
  return `min(8.2vh, calc((min(66vw, 116vh) - 32vh) / ${em.toFixed(2)}))`;
}

export function Main({ songLines, songOffset, stanzaOf, lineIndex, wordIndex, blockStart, blockEnd, blockSeed, getNow }: SceneProps) {
  const track = useTrack();
  const cover = useCoverUrl();
  const listRef = useRef<HTMLDivElement>(null);
  const kickRef = useRef<HTMLDivElement>(null);
  const rows = useRef(new Map<number, HTMLDivElement>());
  const placed = useRef(false);

  const first = songOffset + blockStart;
  const last = songOffset + blockEnd;
  const from = Math.max(0, first - ROWS_BEFORE);
  const to = Math.min(songLines.length - 1, last + ROWS_AFTER);
  const active = lineIndex >= 0 ? songOffset + lineIndex : -1;
  // In a pause the list waits on the line that comes next, with the dots beside it.
  const target = useMemo(() => {
    if (active >= 0) return active;
    const now = getNow();
    for (let i = from; i <= to; i++) if ((songLines[i]?.start ?? 0) > now) return i;
    return to;
  }, [active, from, to, songLines, getNow]);

  // Slow push-in over the block, in step with the song.
  const push = useMemo(() => {
    const start = songLines[first]?.start ?? 0;
    const end = songLines[last]?.end ?? start + 8000;
    return { duration: `${Math.max(4000, end - start)}ms`, delay: `${Math.round(start - getNow())}ms` };
  }, [songLines, first, last, getNow]);

  // Scroll: the target row's top goes to the top of the list window (in a pause one row lower,
  // under the waiting dots).
  const waiting = active < 0;
  useLayoutEffect(() => {
    const list = listRef.current;
    const place = (animate: boolean) => {
      const row = rows.current.get(target);
      if (list === null || row === undefined) return;
      if (!animate) list.style.transition = "none";
      const lift = waiting ? window.innerHeight * WAIT_ROW_VH * 0.01 : 0;
      list.style.transform = `translate3d(0, ${lift - row.offsetTop}px, 0)`;
      if (!animate) {
        void list.offsetHeight; // commit the jump before transitions come back
        list.style.transition = "";
      }
    };
    place(placed.current);
    placed.current = true;
    const resize = () => place(false);
    window.addEventListener("resize", resize);
    void document.fonts.ready.then(() => place(false));
    return () => window.removeEventListener("resize", resize);
  }, [target, waiting]);

  // Camera kick at every new line.
  useEffect(() => {
    if (active < 0) return;
    kickRef.current?.animate([{ transform: "translateZ(2.4vh) rotateX(1.4deg)" }, { transform: "none" }], {
      duration: 620,
      easing: "cubic-bezier(0.22, 1, 0.36, 1)",
    });
  }, [active]);

  const title = track?.title ?? "";
  const items: ReactElement[] = [];
  for (let i = from; i <= to; i++) {
    const line = songLines[i];
    if (line === undefined) continue;
    const isActive = i === active;
    const newStanza = i > from && stanzaOf[i] !== stanzaOf[i - 1];
    items.push(
      <div
        key={line.start}
        ref={(el) => {
          if (el === null) rows.current.delete(i);
          else rows.current.set(i, el);
        }}
        className={`lv-lc-row${isActive ? " is-active lv-enter" : ""}${newStanza ? " is-stanza" : ""}${i < target ? " is-gone" : ""}`}
      >
        {waiting && i === target && (
          <span className="lv-lc-wait">
            <Dots color={AMBER} size="1.5vh" />
          </span>
        )}
        {isActive
          ? line.words.map((w, k) => (
              <span key={w.start}>
                {k > 0 ? " " : ""}
                <span className={k < wordIndex ? "is-sung" : k === wordIndex ? "is-now" : "is-ahead"}>{w.text}</span>
              </span>
            ))
          : line.words.map((w) => w.text).join(" ")}
      </div>,
    );
  }

  return (
    <div className="lv-lc absolute inset-0 overflow-hidden" style={{ ["--lv-lc-amber" as string]: AMBER, ["--lv-lc-ahead" as string]: AHEAD_TEXT, ["--lv-lc-text" as string]: CARD_TEXT }}>
      <FluidCover url={cover} shade={0.74} />
      <div className="lv-lc-stage">
        <div className="lv-lc-push" style={{ animationDuration: push.duration, animationDelay: push.delay }}>
          <div className="lv-lc-float">
            <div ref={kickRef} className="lv-lc-kick">
              <div className="lv-lc-card">
                <div className="lv-lc-head">
                  <div className="lv-lc-titles">
                    <div className="lv-lc-title" style={{ fontSize: titleSize(title) }}>
                      {title}
                    </div>
                    <div className="lv-lc-artist">Lagu {track?.artist ?? ""}</div>
                  </div>
                  <div className="lv-lc-menu" aria-hidden="true">
                    ⋮
                  </div>
                  <div className="lv-lc-thumb">
                    <LivingCover
                      url={cover}
                      size="15vh"
                      style={{ left: 0, top: 0 }}
                      seed={blockSeed}
                      getNow={getNow}
                      tilt={0.6}
                      radius="1.6vh"
                      glow={alpha(AMBER, 22)}
                      title={title}
                    />
                  </div>
                </div>
                <div className="lv-lc-chips">
                  {CHIPS.map((chip, i) => (
                    <span key={chip} className={`lv-lc-chip${i === ACTIVE_CHIP ? " is-active" : ""}`}>
                      {chip}
                    </span>
                  ))}
                </div>
                <div className="lv-lc-rule" />
                <div className="lv-lc-window">
                  <div ref={listRef} className="lv-lc-list">
                    {items}
                  </div>
                </div>
              </div>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
