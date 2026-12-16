/** Versioned LocalStorage persistence with validation and safe corrupt-data fallback. */
import { replayActions } from "../game/replay";
import { createInitialState, inBounds, isWinningState } from "../engine/engine";
import { ALL_DIRS, trayAccepts, type Dir, type GameState, type LevelData } from "../engine/types";
import { LEVELS, levelById } from "../levels";
import { ROOMS, secretFor } from "../levels/secrets";
import { dailyLevelFor } from "../levels/dailyDesigns";
import { CHALLENGE_RESTARTS, isDailyGear, type DailyGear } from "./progress";
import { isLang } from "./i18n";

import type { Session, DailySlice } from "../game/session";
export type { DailySlice, Theme } from "../game/session";

export const SAVE_KEY = "dirilend.save";
export const SAVE_VERSION = 5;

// The v4 campaign unlocked the successor of each solved board. Derive these
// once from the old order so inserting new levels never removes that access.
const priorOrder = [
  "l01", "l02", "l03", "l04",
  "l05", "l06", "l07", "l27", "l08", "l28", "l09", "l10",
  "l11", "l12", "l29", "l13", "l14", "l15",
  "l16", "l17", "l18", "l19", "l20",
  "l21", "l22", "l23", "l24", "l25", "l26",
];

/** The OS setting, used until the player picks a value of their own. */
export function prefersReducedMotion(): boolean {
  if (typeof window === "undefined" || typeof window.matchMedia !== "function") return false;
  return window.matchMedia("(prefers-reduced-motion: reduce)").matches;
}

// Legacy saves can omit the active-board flag.
export interface SaveData extends Omit<Session, "dailyActive"> {
  version: number;
  dailyActive?: boolean;
}

const DATE_RE = /^\d{4}-\d{2}-\d{2}$/;

function isRecord(value: unknown): value is Record<string, unknown> {
  return Boolean(value) && typeof value === "object" && !Array.isArray(value);
}

function isInt(value: unknown): value is number {
  return typeof value === "number" && Number.isSafeInteger(value);
}

function validState(state: unknown, level: LevelData | undefined): state is GameState {
  if (!level || !isRecord(state)) return false;
  const s = state as unknown as GameState;
  if (!isInt(s.turn) || s.turn < 0 || typeof s.won !== "boolean") return false;
  if (!isRecord(s.player) || !inBounds(level, s.player.x, s.player.y)) return false;
  if (level.cells[s.player.y][s.player.x] === "wall") return false;
  if (!Array.isArray(s.trays) || s.trays.length !== level.trays.length) return false;

  const specs = new Map(level.trays.map((tray) => [tray.id, tray]));
  const seenIds = new Set<string>();
  const seenPositions = new Set<string>();
  const seenKeys = new Set<Dir>();
  for (const tray of s.trays) {
    if (!isRecord(tray) || typeof tray.id !== "string") return false;
    const spec = specs.get(tray.id);
    if (!spec || seenIds.has(tray.id) || tray.kind !== spec.kind) return false;
    // Trays never leave their original rail, even when another tray blocks them.
    if (spec.kind === "H" ? tray.y !== spec.y : tray.x !== spec.x) return false;
    if (!inBounds(level, tray.x, tray.y) || level.cells[tray.y][tray.x] === "wall") return false;
    const position = `${tray.x},${tray.y}`;
    if (seenPositions.has(position)) return false;
    seenPositions.add(position);
    if (tray.key !== null && !ALL_DIRS.includes(tray.key)) return false;
    if (tray.key !== null && !trayAccepts(tray.kind, tray.key)) return false;
    if (tray.key !== null) {
      if (seenKeys.has(tray.key)) return false;
      seenKeys.add(tray.key);
    }
    seenIds.add(tray.id);
  }

  const ridingVoid =
    level.cells[s.player.y][s.player.x] === "void" &&
    !s.trays.some((tray) => tray.x === s.player.x && tray.y === s.player.y);
  // Some handcrafted boards begin on a void cell. That exact spawn is valid;
  // every later unridden void position remains invalid.
  const atSpawn = s.player.x === level.player.x && s.player.y === level.player.y;
  if (ridingVoid && !atSpawn) return false;

  if (s.won !== isWinningState(level, s)) return false;
  return true;
}

function validHistory(history: unknown, state: GameState, level: LevelData): history is GameState[] {
  if (!Array.isArray(history) || history.length > state.turn) return false;
  if (!history.every((entry) => validState(entry, level))) return false;
  const firstTurn = state.turn - history.length;
  return history.every((entry, index) => !entry.won && entry.turn === firstTurn + index);
}

function validDate(value: unknown): value is string {
  if (typeof value !== "string" || !DATE_RE.test(value)) return false;
  const time = Date.parse(`${value}T00:00:00Z`);
  return Number.isFinite(time) && new Date(time).toISOString().slice(0, 10) === value;
}

function cleanIds(value: unknown): string[] {
  if (!Array.isArray(value)) return [];
  return [...new Set(value.filter((id): id is string => typeof id === "string" && Boolean(levelById(id))))];
}

function cleanDates(value: unknown): string[] {
  if (!Array.isArray(value)) return [];
  return [...new Set(value.filter(validDate))];
}

function cleanBest(value: unknown): Record<string, number> {
  if (!isRecord(value)) return {};
  const best: Record<string, number> = {};
  for (const level of [...LEVELS, ...ROOMS]) {
    const turns = value[level.id];
    if (isInt(turns) && turns >= level.par) best[level.id] = turns;
  }
  return best;
}

function validDaily(d: unknown): d is DailySlice {
  if (!isRecord(d) || !validDate(d.date) || typeof d.levelId !== "string") return false;
  const gear: DailyGear = isDailyGear(d.gear) ? d.gear : 2;
  const level = dailyLevelFor(d.levelId, gear);
  if (!level || !validState(d.state, level)) return false;
  return validHistory(d.history, d.state, level);
}

export function readRawSave(): string | null {
  try {
    return localStorage.getItem(SAVE_KEY);
  } catch {
    return null;
  }
}

export function loadSave(raw = readRawSave()): SaveData | null {
  try {
    if (!raw) return null;
    const data: unknown = JSON.parse(raw);
    if (!isRecord(data)) return null;
    if (!isInt(data.version) || data.version < 1 || data.version > SAVE_VERSION) return null;
    const savedLevel = levelById(typeof data.levelId === "string" ? data.levelId : "");
    // A board slice that fails validation must not cost the player their progress:
    // the level, the board and the undo chain are the only things that get reset,
    // every progress field survives, and the raw payload is kept for inspection.
    const boardOk = Boolean(savedLevel && validState(data.state, savedLevel));
    if (!boardOk) backupUnreadableBoard(raw);
    const mainLevel = savedLevel ?? LEVELS[0];
    const state = boardOk ? (data.state as GameState) : createInitialState(mainLevel);
    const history = boardOk && validHistory(data.history, state, mainLevel) ? (data.history as GameState[]) : [];
    const restarts = data.challengeRestartsLeft;
    const daily = validDaily(data.daily)
      ? { ...data.daily, gear: isDailyGear(data.daily.gear) ? data.daily.gear : 2 }
      : null;
    if (daily) {
      const design = dailyLevelFor(daily.levelId, daily.gear)!;
      if (!replayActions(design, daily.state, daily.actions).length) delete daily.actions;
    }
    const completed = cleanIds(data.completed);
    const secrets: NonNullable<Session["secrets"]> = {};
    if (isRecord(data.secrets)) {
      for (const level of ROOMS) {
        const run = data.secrets[level.id];
        if (!isRecord(run) || !secretFor(level.id, completed) || !validState(run.state, level)) continue;
        const history = validHistory(run.history, run.state, level) ? run.history : [];
        secrets[level.id] = { levelId: level.id, state: run.state, history };
      }
    }
    const inherited = data.version < 5
      ? priorOrder.filter((id, i) => !completed.includes(id) &&
        (id === mainLevel.id || (i > 0 && completed.includes(priorOrder[i - 1]))))
      : cleanIds(data.inherited);
    return {
      version: SAVE_VERSION,
      secrets,
      secretId: typeof data.secretId === "string" && Object.hasOwn(secrets, data.secretId) && !data.dailyActive
        ? data.secretId : undefined,
      inherited,
      levelId: mainLevel.id,
      state,
      history,
      actions: data.mode === "challenge" && replayActions(mainLevel, state, data.actions).length
        ? data.actions as Session["actions"] : undefined,
      completed,
      best: cleanBest(data.best),
      muted: Boolean(data.muted),
      reduceMotion: typeof data.reduceMotion === "boolean" ? data.reduceMotion : prefersReducedMotion(),
      theme: data.theme === "light" ? "light" : "dark",
      hintsSeen: Array.isArray(data.hintsSeen)
        ? [...new Set(data.hintsSeen.filter((hint): hint is string => typeof hint === "string"))]
        : [],
      mode: data.mode === "challenge" ? "challenge" : "standard",
      challengeCompleted: cleanIds(data.challengeCompleted),
      challengeRestartsLeft: isInt(restarts) && restarts >= 0 && restarts <= CHALLENGE_RESTARTS
        ? restarts
        : CHALLENGE_RESTARTS,
      dailyActive: typeof data.dailyActive === "boolean" ? data.dailyActive : undefined,
      daily,
      dailyDone: cleanDates(data.dailyDone),
      language: isLang(data.language) ? data.language : "zh-CN",
    };
  } catch {
    return null; // corrupt or incompatible save → fresh start, never crash
  }
}

/** Keep the original payload when only the board slice was unusable. */
function backupUnreadableBoard(raw: string): void {
  try {
    localStorage.setItem(`${SAVE_KEY}.corrupt`, raw);
  } catch {
    // No room for a backup — the recovered save is still better than losing it.
  }
}

/** Return the exact bytes committed so the store can identify its own write
 * without reading back a value another tab might already have replaced. */
export function persistSave(data: SaveData): string | null {
  try {
    const raw = JSON.stringify(data);
    localStorage.setItem(SAVE_KEY, raw);
    return raw;
  } catch {
    // Keep the live undo chain intact if the browser only has room for its tail.
    if (data.secrets && Object.values(data.secrets).some(run => run.history.length > 400)) {
      const secrets = Object.fromEntries(Object.entries(data.secrets).map(([id, run]) =>
        [id, { ...run, history: run.history.slice(-400) }]));
      return persistSave({ ...data, secrets });
    }
    if (data.history.length > 400) return persistSave({ ...data, history: data.history.slice(-400) });
    return null;
  }
}

export function writeSave(data: SaveData): boolean {
  return persistSave(data) !== null;
}
