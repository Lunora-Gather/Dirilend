/** Daily boards: one geometry per day, three solver-verified tray designs.
 *  Every gear requires a real multi-tray relay: at least two trays move, at least
 *  two keys are recovered, no single-tray shortcut matches par, and optimal lines
 *  never contain more than two consecutive waits. See dailyDesigns.test.ts. */
import type { LevelData, TraySpec } from "../engine/types";
import { DAILY_POOL, type DailyGear } from "../lib/progress";

import { parseLevel } from "./parse";

export interface DailyDesign {
  trays: TraySpec[];
  par: number;
  tagline: string;
}

interface RawBoard {
  id: string;
  name: string;
  tagline: string;
  rows: string[];
  player: { x: number; y: number };
  exit: { x: number; y: number };
  trays: TraySpec[];
  par: number;
  easy: DailyDesign;
  hard: DailyDesign;
}

const EASY_TAG = "宽裕接驳设计 · 更短路线";
const HARD_TAG = "紧凑接驳设计 · 更长路线";

const RAW: RawBoard[] = [
  {
    id: "d1", name: "渡川", tagline: "竖横接驳，先借后还",
    rows: [".....", "....-", ".....", "-.#..", "E...."], player: { x: 4, y: 1 }, exit: { x: 0, y: 4 },
    trays: [{ id: "A", kind: "V", x: 1, y: 0 }, { id: "B", kind: "H", x: 3, y: 1 }, { id: "C", kind: "H", x: 4, y: 3 }], par: 10,
    easy: { par: 9, tagline: EASY_TAG, trays: [{ id: "A", kind: "V", x: 3, y: 1 }, { id: "B", kind: "V", x: 2, y: 0 }, { id: "C", kind: "V", x: 4, y: 2 }, { id: "D", kind: "H", x: 2, y: 2 }] },
    hard: { par: 12, tagline: HARD_TAG, trays: [{ id: "A", kind: "V", x: 0, y: 0 }, { id: "B", kind: "V", x: 3, y: 0 }, { id: "C", kind: "H", x: 3, y: 1 }] },
  },
  {
    id: "d2", name: "双渡", tagline: "双横换向，借键接力",
    rows: [".-...", ".....", "...#.", ".....", "....E"], player: { x: 1, y: 0 }, exit: { x: 4, y: 4 },
    trays: [{ id: "A", kind: "H", x: 0, y: 3 }, { id: "B", kind: "H", x: 0, y: 0 }, { id: "C", kind: "V", x: 1, y: 1 }], par: 10,
    easy: { par: 9, tagline: EASY_TAG, trays: [{ id: "A", kind: "H", x: 3, y: 3 }, { id: "B", kind: "V", x: 1, y: 1 }, { id: "C", kind: "V", x: 1, y: 4 }, { id: "D", kind: "V", x: 2, y: 1 }] },
    hard: { par: 12, tagline: HARD_TAG, trays: [{ id: "A", kind: "H", x: 0, y: 2 }, { id: "B", kind: "H", x: 1, y: 1 }, { id: "C", kind: "V", x: 4, y: 0 }] },
  },
  {
    id: "d3", name: "窄津", tagline: "横竖交错，收放有序",
    rows: [".#....", ".-...-", "..-...", "..#.#.", "......", "....E."], player: { x: 2, y: 2 }, exit: { x: 4, y: 5 },
    trays: [{ id: "A", kind: "H", x: 2, y: 0 }, { id: "B", kind: "H", x: 1, y: 2 }, { id: "C", kind: "V", x: 3, y: 1 }], par: 10,
    easy: { par: 9, tagline: EASY_TAG, trays: [{ id: "A", kind: "V", x: 5, y: 3 }, { id: "B", kind: "H", x: 2, y: 1 }, { id: "C", kind: "H", x: 3, y: 2 }, { id: "D", kind: "V", x: 5, y: 4 }] },
    hard: { par: 12, tagline: HARD_TAG, trays: [{ id: "A", kind: "V", x: 5, y: 1 }, { id: "B", kind: "H", x: 2, y: 2 }, { id: "C", kind: "V", x: 0, y: 0 }] },
  },
  {
    id: "d4", name: "回川", tagline: "回川换乘，键限归途",
    rows: ["E-...", ".....", "#....", "#....", "...-."], player: { x: 3, y: 4 }, exit: { x: 0, y: 0 },
    trays: [{ id: "A", kind: "H", x: 4, y: 1 }, { id: "B", kind: "H", x: 3, y: 3 }, { id: "C", kind: "V", x: 3, y: 2 }], par: 10,
    easy: { par: 9, tagline: EASY_TAG, trays: [{ id: "A", kind: "H", x: 1, y: 0 }, { id: "B", kind: "V", x: 1, y: 2 }, { id: "C", kind: "V", x: 3, y: 0 }, { id: "D", kind: "H", x: 3, y: 3 }] },
    hard: { par: 12, tagline: HARD_TAG, trays: [{ id: "A", kind: "V", x: 1, y: 4 }, { id: "B", kind: "H", x: 3, y: 3 }, { id: "C", kind: "V", x: 3, y: 2 }] },
  },
  {
    id: "d5", name: "阔川", tagline: "双竖接力，横盘让路",
    rows: ["......", "..#...", "...-..", "-.....", "E.....", "....-."], player: { x: 3, y: 2 }, exit: { x: 0, y: 4 },
    trays: [{ id: "A", kind: "H", x: 3, y: 0 }, { id: "B", kind: "V", x: 3, y: 3 }, { id: "C", kind: "H", x: 4, y: 3 }], par: 9,
    easy: { par: 7, tagline: EASY_TAG, trays: [{ id: "A", kind: "V", x: 5, y: 1 }, { id: "B", kind: "V", x: 2, y: 2 }, { id: "C", kind: "H", x: 2, y: 4 }, { id: "D", kind: "V", x: 5, y: 0 }] },
    hard: { par: 17, tagline: HARD_TAG, trays: [{ id: "A", kind: "V", x: 3, y: 2 }, { id: "B", kind: "H", x: 5, y: 5 }] },
  },
  {
    id: "d6", name: "隘川", tagline: "三横接驳，依次回收",
    rows: ["....#.", ".....-", "..-.-.", "......", "......", "....E#"], player: { x: 2, y: 2 }, exit: { x: 4, y: 5 },
    trays: [{ id: "A", kind: "H", x: 2, y: 2 }, { id: "B", kind: "H", x: 2, y: 3 }, { id: "C", kind: "H", x: 5, y: 4 }], par: 9,
    easy: { par: 7, tagline: EASY_TAG, trays: [{ id: "A", kind: "H", x: 0, y: 3 }, { id: "B", kind: "H", x: 3, y: 5 }, { id: "C", kind: "V", x: 2, y: 4 }, { id: "D", kind: "V", x: 2, y: 2 }] },
    hard: { par: 10, tagline: HARD_TAG, trays: [{ id: "A", kind: "H", x: 1, y: 3 }, { id: "B", kind: "H", x: 3, y: 4 }, { id: "C", kind: "H", x: 2, y: 2 }] },
  },
  {
    id: "d7", name: "斜川", tagline: "三台协同，先让后行",
    rows: ["-...E", "...#.", ".....", "..#..", ".-..#"], player: { x: 1, y: 4 }, exit: { x: 4, y: 0 },
    trays: [{ id: "A", kind: "V", x: 1, y: 4 }, { id: "B", kind: "H", x: 1, y: 0 }, { id: "C", kind: "V", x: 2, y: 0 }], par: 12,
    easy: { par: 10, tagline: EASY_TAG, trays: [{ id: "A", kind: "V", x: 1, y: 4 }, { id: "B", kind: "V", x: 4, y: 2 }, { id: "C", kind: "H", x: 1, y: 2 }, { id: "D", kind: "V", x: 0, y: 3 }] },
    hard: { par: 13, tagline: HARD_TAG, trays: [{ id: "A", kind: "V", x: 1, y: 4 }, { id: "B", kind: "V", x: 4, y: 3 }, { id: "C", kind: "H", x: 1, y: 2 }] },
  },
  {
    id: "d8", name: "长川", tagline: "竖盘先行，横盘接应",
    rows: ["......", "-.....", "...-..", "......", "...#..", ".E...#"], player: { x: 3, y: 2 }, exit: { x: 1, y: 5 },
    trays: [{ id: "A", kind: "V", x: 2, y: 1 }, { id: "B", kind: "H", x: 4, y: 2 }, { id: "C", kind: "H", x: 2, y: 3 }], par: 15,
    easy: { par: 7, tagline: EASY_TAG, trays: [{ id: "A", kind: "V", x: 2, y: 3 }, { id: "B", kind: "V", x: 4, y: 1 }, { id: "C", kind: "V", x: 2, y: 4 }, { id: "D", kind: "V", x: 3, y: 2 }] },
    hard: { par: 17, tagline: HARD_TAG, trays: [{ id: "A", kind: "H", x: 2, y: 4 }, { id: "B", kind: "H", x: 2, y: 2 }, { id: "C", kind: "V", x: 0, y: 0 }] },
  },
  {
    id: "d9", name: "双壁", tagline: "横竖分流，回收换手",
    rows: ["......", "-.....", "...-..", "......", "...#.#", ".E.#.."], player: { x: 3, y: 2 }, exit: { x: 1, y: 5 },
    trays: [{ id: "A", kind: "H", x: 3, y: 0 }, { id: "B", kind: "V", x: 0, y: 1 }, { id: "C", kind: "H", x: 2, y: 2 }], par: 12,
    easy: { par: 7, tagline: EASY_TAG, trays: [{ id: "A", kind: "V", x: 5, y: 3 }, { id: "B", kind: "V", x: 3, y: 2 }, { id: "C", kind: "H", x: 2, y: 3 }, { id: "D", kind: "H", x: 2, y: 4 }] },
    hard: { par: 17, tagline: HARD_TAG, trays: [{ id: "A", kind: "V", x: 5, y: 0 }, { id: "B", kind: "H", x: 2, y: 2 }, { id: "C", kind: "V", x: 0, y: 0 }] },
  },
  {
    id: "d10", name: "断岸", tagline: "两岸接驳，先收再借",
    rows: ["#...E", ".....", ".-...", "-....", "....."], player: { x: 0, y: 3 }, exit: { x: 4, y: 0 },
    trays: [{ id: "A", kind: "H", x: 1, y: 0 }, { id: "B", kind: "V", x: 3, y: 4 }, { id: "C", kind: "H", x: 0, y: 3 }], par: 10,
    easy: { par: 9, tagline: EASY_TAG, trays: [{ id: "A", kind: "H", x: 2, y: 2 }, { id: "B", kind: "H", x: 3, y: 1 }, { id: "C", kind: "H", x: 0, y: 2 }, { id: "D", kind: "V", x: 1, y: 4 }] },
    hard: { par: 13, tagline: HARD_TAG, trays: [{ id: "A", kind: "H", x: 0, y: 2 }, { id: "B", kind: "V", x: 3, y: 3 }, { id: "C", kind: "V", x: 1, y: 2 }] },
  },
  {
    id: "d11", name: "孤洲", tagline: "横盘换位，竖盘登程",
    rows: [".#..E", "....#", ".....", "-....", "....."], player: { x: 0, y: 3 }, exit: { x: 4, y: 0 },
    trays: [{ id: "A", kind: "H", x: 1, y: 3 }, { id: "B", kind: "H", x: 2, y: 1 }, { id: "C", kind: "V", x: 3, y: 4 }], par: 10,
    easy: { par: 9, tagline: EASY_TAG, trays: [{ id: "A", kind: "V", x: 4, y: 3 }, { id: "B", kind: "V", x: 3, y: 2 }, { id: "C", kind: "H", x: 0, y: 2 }, { id: "D", kind: "V", x: 1, y: 3 }] },
    hard: { par: 12, tagline: HARD_TAG, trays: [{ id: "A", kind: "V", x: 3, y: 1 }, { id: "B", kind: "V", x: 0, y: 4 }, { id: "C", kind: "H", x: 1, y: 2 }] },
  },
  {
    id: "d12", name: "回廊", tagline: "四横接力，逐段归还",
    rows: ["E....", "##...", "..-..", "....-", "..#.."], player: { x: 4, y: 3 }, exit: { x: 0, y: 0 },
    trays: [{ id: "A", kind: "H", x: 2, y: 0 }, { id: "B", kind: "V", x: 3, y: 3 }, { id: "C", kind: "H", x: 3, y: 2 }], par: 10,
    easy: { par: 9, tagline: EASY_TAG, trays: [{ id: "A", kind: "H", x: 3, y: 3 }, { id: "B", kind: "H", x: 1, y: 3 }, { id: "C", kind: "H", x: 2, y: 1 }, { id: "D", kind: "H", x: 2, y: 0 }] },
    hard: { par: 13, tagline: HARD_TAG, trays: [{ id: "A", kind: "H", x: 3, y: 0 }, { id: "B", kind: "H", x: 4, y: 3 }, { id: "C", kind: "V", x: 2, y: 3 }] },
  },
  {
    id: "d13", name: "浅滩", tagline: "双竖登高，横盘接驳",
    rows: [".......", "...#...", ".......", "...E...", ".......", ".......", "......-"], player: { x: 6, y: 6 }, exit: { x: 3, y: 3 },
    trays: [{ id: "A", kind: "H", x: 6, y: 5 }, { id: "B", kind: "V", x: 4, y: 6 }, { id: "C", kind: "V", x: 4, y: 2 }], par: 9,
    easy: { par: 8, tagline: EASY_TAG, trays: [{ id: "A", kind: "V", x: 4, y: 4 }, { id: "B", kind: "V", x: 5, y: 6 }, { id: "C", kind: "H", x: 5, y: 0 }, { id: "D", kind: "H", x: 1, y: 1 }] },
    hard: { par: 13, tagline: HARD_TAG, trays: [{ id: "A", kind: "V", x: 1, y: 6 }, { id: "B", kind: "H", x: 1, y: 3 }, { id: "C", kind: "H", x: 5, y: 6 }] },
  },
  {
    id: "d14", name: "长堤", tagline: "三横接力，让出通路",
    rows: ["....-.", "E....#", "...#..", "...-..", "......", "#....."], player: { x: 3, y: 3 }, exit: { x: 0, y: 1 },
    trays: [{ id: "A", kind: "H", x: 1, y: 3 }, { id: "B", kind: "H", x: 4, y: 3 }, { id: "C", kind: "H", x: 2, y: 2 }], par: 9,
    easy: { par: 7, tagline: EASY_TAG, trays: [{ id: "A", kind: "H", x: 3, y: 4 }, { id: "B", kind: "V", x: 5, y: 0 }, { id: "C", kind: "H", x: 2, y: 3 }, { id: "D", kind: "H", x: 1, y: 2 }] },
    hard: { par: 12, tagline: HARD_TAG, trays: [{ id: "A", kind: "H", x: 3, y: 0 }, { id: "B", kind: "V", x: 2, y: 3 }] },
  },
  {
    id: "d15", name: "隘门", tagline: "横竖交织，先借先收",
    rows: ["E....", ".....", ".....", "..#.-", "...-#"], player: { x: 4, y: 3 }, exit: { x: 0, y: 0 },
    trays: [{ id: "A", kind: "H", x: 4, y: 3 }, { id: "B", kind: "H", x: 2, y: 1 }, { id: "C", kind: "H", x: 3, y: 2 }], par: 10,
    easy: { par: 9, tagline: EASY_TAG, trays: [{ id: "A", kind: "V", x: 4, y: 2 }, { id: "B", kind: "V", x: 2, y: 2 }, { id: "C", kind: "H", x: 3, y: 1 }, { id: "D", kind: "V", x: 0, y: 4 }] },
    hard: { par: 12, tagline: HARD_TAG, trays: [{ id: "A", kind: "V", x: 3, y: 4 }, { id: "B", kind: "H", x: 3, y: 3 }, { id: "C", kind: "H", x: 3, y: 0 }] },
  },
  {
    id: "d16", name: "深川", tagline: "三盘协同，换位登程",
    rows: ["E....", ".....", ".....", "#...-", "....."], player: { x: 4, y: 3 }, exit: { x: 0, y: 0 },
    trays: [{ id: "A", kind: "V", x: 3, y: 4 }, { id: "B", kind: "H", x: 3, y: 1 }, { id: "C", kind: "H", x: 4, y: 3 }], par: 11,
    easy: { par: 9, tagline: EASY_TAG, trays: [{ id: "A", kind: "V", x: 2, y: 2 }, { id: "B", kind: "H", x: 3, y: 3 }, { id: "C", kind: "V", x: 1, y: 2 }, { id: "D", kind: "V", x: 2, y: 0 }] },
    hard: { par: 12, tagline: HARD_TAG, trays: [{ id: "A", kind: "V", x: 1, y: 1 }, { id: "B", kind: "V", x: 2, y: 3 }, { id: "C", kind: "H", x: 4, y: 4 }] },
  },
  {
    id: "d17", name: "崖渡", tagline: "竖盘接力，横盘让位",
    rows: ["....-", "..#.-", ".....", ".....", "E...."], player: { x: 4, y: 1 }, exit: { x: 0, y: 4 },
    trays: [{ id: "A", kind: "V", x: 3, y: 4 }, { id: "B", kind: "V", x: 4, y: 2 }, { id: "C", kind: "H", x: 2, y: 3 }], par: 12,
    easy: { par: 9, tagline: EASY_TAG, trays: [{ id: "A", kind: "V", x: 1, y: 3 }, { id: "B", kind: "H", x: 2, y: 3 }, { id: "C", kind: "H", x: 3, y: 3 }, { id: "D", kind: "V", x: 4, y: 1 }] },
    hard: { par: 15, tagline: HARD_TAG, trays: [{ id: "A", kind: "V", x: 3, y: 2 }, { id: "B", kind: "H", x: 4, y: 2 }, { id: "C", kind: "V", x: 0, y: 1 }] },
  },
  {
    id: "d18", name: "中洲", tagline: "横竖接力，键序归川",
    rows: ["-...E", ".#..#", ".....", "-.#..", "....."], player: { x: 0, y: 3 }, exit: { x: 4, y: 0 },
    trays: [{ id: "A", kind: "H", x: 1, y: 0 }, { id: "B", kind: "V", x: 2, y: 1 }, { id: "C", kind: "H", x: 0, y: 2 }], par: 13,
    easy: { par: 9, tagline: EASY_TAG, trays: [{ id: "A", kind: "H", x: 0, y: 2 }, { id: "B", kind: "V", x: 2, y: 4 }, { id: "C", kind: "H", x: 4, y: 2 }, { id: "D", kind: "V", x: 3, y: 1 }] },
    hard: { par: 15, tagline: HARD_TAG, trays: [{ id: "A", kind: "H", x: 1, y: 0 }, { id: "B", kind: "V", x: 0, y: 4 }, { id: "C", kind: "H", x: 0, y: 2 }] },
  },
];

// Validate each design once. A gear retains its identity across turns.
const registry = new Map<string, Record<DailyGear, LevelData>>();
for (const board of RAW) {
  if (registry.has(board.id)) throw new Error(`Duplicate daily board ${board.id}`);
  const base = { ...board, width: board.rows[0].length, height: board.rows.length, chapter: 4 };
  registry.set(board.id, {
    1: parseLevel({ ...base, ...board.easy }),
    2: parseLevel(base),
    3: parseLevel({ ...base, ...board.hard }),
  });
}

export const DAILY_BOARDS = DAILY_POOL.map(id => {
  const designs = registry.get(id);
  if (!designs) throw new Error(`Missing daily board ${id}`);
  return designs[2];
});

export const DAILY_DESIGNS: Record<string, { 1: DailyDesign; 3: DailyDesign }> = Object.fromEntries(
  RAW.map(raw => [raw.id, { 1: raw.easy, 3: raw.hard }]),
);

export function dailyBaseById(id: string) {
  return dailyLevelFor(id, 2);
}

export function dailyLevelFor(id: string, gear: DailyGear) {
  return registry.get(id)?.[gear];
}
