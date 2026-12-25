// One line's station in the shared 3D world: the block of capitals inside a neon frame, outline
// shapes floating around it at several depths and sometimes a heart. The world element only places
// the station (camera.ts stationTransform); the camera rig around all stations (RingView) tracks
// the sung word and flies from station to station.

import { useMemo, useState } from "react";
import { hashString } from "../../lib/prng";
import type { TimedLine } from "../../lib/timing";
import { FloatingShapes, NeonFrame, shapeAt } from "../backdrops";
import { type Station, stationTransform } from "./camera";
import { RING } from "./colors";
import { Heart } from "./Heart";
import { blockRows, wordSpots, type WordSpot } from "./layout";
import { WordBlock } from "./WordBlock";

export interface WorldSize {
  blockW: number; // vh: the block's width and height budget
  blockH: number;
  frame: number; // vh: the neon frame
}

/** Rows, word spots and seed of a line (shared by the world and the camera). */
export function useLineLayout(line: TimedLine, size: WorldSize, salt: number) {
  const texts = useMemo(() => line.words.map((w) => w.text.toUpperCase()), [line]);
  const rows = useMemo(() => blockRows(texts, size.blockW, size.blockH), [texts, size.blockW, size.blockH]);
  const spots: WordSpot[] = useMemo(() => wordSpots(texts, rows), [texts, rows]);
  const seed = useMemo(() => hashString(`${line.start}:${line.text}`) ^ salt, [line, salt]);
  return { texts, rows, spots, seed };
}

interface LineWorldProps {
  line: TimedLine;
  active: number;
  size: WorldSize;
  salt: number; // differs per screen: other shapes and frame
  revealMs: number;
  settled: boolean; // the line the camera is leaving: no more entrances
  station: Station;
  arrive: boolean; // first line after a pause or scene start: comes in from the depths
}

export function LineWorld({ line, active, size, salt, revealMs, settled, station, arrive }: LineWorldProps) {
  const { texts, rows, seed } = useLineLayout(line, size, salt);
  const [arriving] = useState(arrive); // fixed at mount: dropping the class mid-animation would jump
  const at = Math.max(0, Math.min(active, line.words.length - 1));
  const heart = seed % 5 < 2;
  const lineMs = Math.max(800, line.end - line.start);

  return (
    <div className="lv-ring-world" style={{ transform: stationTransform(station) }}>
      <div className={arriving ? "lv-ring-arrive lv-enter" : "lv-ring-arrive"}>
        <FloatingShapes seed={seed} count={7} spread={size.frame * 0.62} depth={[-70, 26]} color={RING} />
        <NeonFrame shape={shapeAt(seed >>> 3)} sizeVh={size.frame} color={RING} z={-8} />
        <div className="lv-ring-block">
          <WordBlock line={line} texts={texts} rows={rows} active={at} revealMs={revealMs} settled={settled} />
        </div>
        {heart && <Heart x={-(size.blockW / 2 + 9)} y={6} z={12} sizeVh={size.blockH * 0.3} breakAtMs={seed % 2 === 0 ? Math.round(lineMs * 0.62) : null} />}
      </div>
    </div>
  );
}
