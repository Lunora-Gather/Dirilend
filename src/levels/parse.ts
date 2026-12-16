import { ALL_DIRS, type CellType, type LevelData, type Pos } from "../engine/types";

const CELL_CHARS: Record<string, CellType> = {
  ".": "void",
  "#": "wall",
  "-": "floor",
  E: "exit",
};

export type RawLevel = Omit<LevelData, "cells"> & { rows: string[] };

export function parseLevel(rawLevel: RawLevel): LevelData {
  const { width, height, rows } = rawLevel;
  if (rows.length !== height || rows.some((r) => r.length !== width)) {
    throw new Error(`Level ${rawLevel.id}: row grid does not match ${width}×${height}`);
  }
  const cells: CellType[][] = rows.map((row) =>
    [...row].map((ch) => {
      const cell = CELL_CHARS[ch];
      if (!cell) throw new Error(`Level ${rawLevel.id}: unknown cell char "${ch}"`);
      return cell;
    }),
  );
  if (cells[rawLevel.exit.y]?.[rawLevel.exit.x] !== "exit" || cells.flat().filter(c => c === "exit").length !== 1) {
    throw new Error(`Level ${rawLevel.id}: exit marker missing at exit position`);
  }
  const validPosition = ({x, y}: Pos) => Number.isInteger(x) && Number.isInteger(y)
    && x >= 0 && x < width && y >= 0 && y < height && cells[y][x] !== "wall";
  if (!validPosition(rawLevel.player)) throw new Error(`Level ${rawLevel.id}: invalid spawn`);
  const ids = new Set<string>();
  const occupied = new Set<number>();
  for (const tray of rawLevel.trays) {
    const index = tray.y * width + tray.x;
    if (!tray.id || ids.has(tray.id) || occupied.has(index) || !validPosition(tray)
        || (tray.kind !== "H" && tray.kind !== "V")) {
      throw new Error(`Level ${rawLevel.id}: invalid or duplicate tray ${tray.id}`);
    }
    ids.add(tray.id);
    occupied.add(index);
  }
  const doors = new Set<number>();
  for (const gate of rawLevel.gates ?? []) {
    const index = gate.y * width + gate.x;
    if (!validPosition(gate) || cells[gate.y][gate.x] !== "floor" || !ALL_DIRS.includes(gate.dir)
        || doors.has(index) || occupied.has(index) || (gate.x === rawLevel.player.x && gate.y === rawLevel.player.y)) {
      throw new Error(`Level ${rawLevel.id}: invalid gate`);
    }
    doors.add(index);
  }
  const { linked } = rawLevel;
  if (linked !== undefined && (!Array.isArray(linked) || linked.length !== 2 ||
      linked[0] === linked[1] || !linked.every(id => ids.has(id)))) {
    throw new Error(`Level ${rawLevel.id}: invalid linked trays`);
  }
  if (!Number.isSafeInteger(rawLevel.par) || rawLevel.par < 1) throw new Error(`Level ${rawLevel.id}: invalid par`);
  return {
    id: rawLevel.id,
    name: rawLevel.name,
    tagline: rawLevel.tagline,
    width,
    height,
    cells,
    player: rawLevel.player,
    trays: rawLevel.trays,
    linked,
    gates: rawLevel.gates,
    noWait: rawLevel.noWait,
    exit: rawLevel.exit,
    par: rawLevel.par,
    chapter: rawLevel.chapter ?? 1,
  };
}
