import type { LevelData } from "../engine/types";
import { LEVELS } from "./index";
import { parseLevel } from "./parse";

/** One optional room per cleared chapter. Never part of campaign ordering,
 * daily rotation, or the denominator of campaign achievements. */
function room(chapter: number, name: string, tagline: string, par: number, rushPar: number,
  rows: string[], player: [number, number], trays: LevelData["trays"],
  gates: NonNullable<LevelData["gates"]>, linked?: LevelData["linked"]) {
  const y = rows.findIndex(row => row.includes("E"));
  const level = parseLevel({
    chapter, id: `s0${chapter}`, name, tagline, par, rows, width: rows[0].length, height: rows.length,
    player: { x: player[0], y: player[1] }, exit: { x: rows[y].indexOf("E"), y }, trays, gates, linked,
  });
  return { level, rush: { ...level, id: `${level.id}-rush`, noWait: true, par: rushPar } };
}

const pairs = [
  room(1, "借光", "借出门上的方向键，门就会打开", 5, 6, [
    "----E",
  ], [0, 0], [{ id: "A", kind: "H", x: 1, y: 0 }], [{ x: 3, y: 0, dir: "right" }]),

  room(2, "静锚", "停住的托盘也能开门", 10, 11, [
    "..-...E",
    "---####",
  ], [0, 1], [
    { id: "A", kind: "V", x: 2, y: 1 }, { id: "B", kind: "H", x: 3, y: 0 },
  ], [{ x: 2, y: 0, dir: "down" }]),

  room(3, "双扉", "两道门，先想好在哪里收键", 11, 12, [
    "..--",
    "----",
    "--.#",
    "..-E",
  ], [2, 1], [
    { id: "A", kind: "H", x: 0, y: 0 }, { id: "B", kind: "V", x: 1, y: 0 },
  ], [{ x: 1, y: 1, dir: "right" }, { x: 2, y: 3, dir: "down" }]),

  room(4, "折光", "同一条轨道可以往返", 18, 19, [
    "#-...",
    "..-..",
    "E----",
    "#.-.#",
  ], [3, 2], [
    { id: "A", kind: "H", x: 3, y: 3 }, { id: "B", kind: "V", x: 1, y: 1 },
    { id: "C", kind: "V", x: 3, y: 1 },
  ], [{ x: 1, y: 2, dir: "down" }, { x: 2, y: 1, dir: "right" }]),

  room(5, "星环", "联动停下时，借出的键仍能开门", 20, 22, [
    "E.-..",
    "--.--",
    "-...-",
    ".--.-",
    "-#...",
  ], [2, 0], [
    { id: "A", kind: "H", x: 3, y: 0 }, { id: "B", kind: "V", x: 4, y: 0 },
    { id: "C", kind: "H", x: 3, y: 3 },
  ], [{ x: 0, y: 2, dir: "left" }, { x: 4, y: 1, dir: "down" }], ["A", "B"]),
];

// A different action set needs its own minimum, history and record.
export const SECRETS = pairs.map(pair => pair.level);
export const NO_WAIT = pairs.map(pair => pair.rush);
export const ROOMS: LevelData[] = [...SECRETS, ...NO_WAIT];

export function alternateRoom(level: LevelData) {
  return ROOMS.find(r => r.chapter === level.chapter && !!r.noWait !== !!level.noWait)!;
}

export function secretFor(id: string, completed: string[]) {
  const room = ROOMS.find(l => l.id === id);
  return room && LEVELS.every(l => l.chapter !== room.chapter || completed.includes(l.id)) ? room : undefined;
}
