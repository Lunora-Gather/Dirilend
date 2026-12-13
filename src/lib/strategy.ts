/**
 * Strategy analysis on top of the pure rule engine — a quality gate for levels.
 *
 * Everything here is deterministic and shares applyAction with live play, so the
 * reported numbers describe the same game the player sees. Used by the audit
 * command (`npm run audit`) and by strategy regression tests; not loaded at runtime.
 */
import { applyAction, createInitialState } from "../engine/engine";
import type { Action, LevelData } from "../engine/types";

import { searchLevel, type SearchResult, type SearchStatus } from "../engine/solver";
export { searchLevel, type SearchOptions, type SearchResult, type SearchStatus } from "../engine/solver";

export interface SolutionStats {
  turns: number;
  /** Trays that actually moved at least once along the solution. */
  traysMoved: string[];
  /** Trays that received a key at least once (lends). */
  traysLent: string[];
  lends: number;
  recovers: number;
  /** Maximum number of keys lent at the same time. */
  maxLent: number;
  /** Turns in which two or more trays actually moved together. */
  multiMoveTurns: number;
  /** Total blocked tray phases (wall / tray / player / conflict). */
  blocks: number;
  /** Distinct trays that were blocked at least once. */
  traysBlocked: string[];
}

/** Replay a fixed solution and describe how it uses the rules. */
export function analyzeSolution(level: LevelData, actions: Action[]): SolutionStats {
  let state = createInitialState(level);
  const moved = new Set<string>();
  const lent = new Set<string>();
  let lends = 0;
  let recovers = 0;
  let maxLent = 0;
  let multiMoveTurns = 0;
  let blocks = 0;
  const blockedTrays = new Set<string>();

  for (const action of actions) {
    const result = applyAction(level, state, action);
    if (!result.legal) throw new Error(`illegal action in solution: ${JSON.stringify(action)}`);
    const ev = result.events;
    if (ev.lent) {
      lends += 1;
      lent.add(ev.lent.trayId);
    }
    if (ev.recovered) recovers += 1;
    for (const m of ev.trayMoves) moved.add(m.trayId);
    if (ev.trayMoves.length > 1) multiMoveTurns += 1;
    blocks += ev.blocked.length;
    for (const b of ev.blocked) blockedTrays.add(b.trayId);
    state = result.state;
    maxLent = Math.max(maxLent, state.trays.filter((t) => t.key !== null).length);
  }
  if (!state.won) throw new Error("solution does not win");
  return {
    turns: actions.length,
    traysMoved: [...moved].sort(),
    traysLent: [...lent].sort(),
    lends,
    recovers,
    maxLent,
    multiMoveTurns,
    blocks,
    traysBlocked: [...blockedTrays].sort(),
  };
}

/** Shortest solution with one tray deleted from the board (necessity ablation). */
export function searchWithoutTray(level: LevelData, trayId: string, budget = 600_000): SearchResult {
  const start = createInitialState(level);
  start.trays = start.trays.filter((t) => t.id !== trayId);
  return searchLevel(level, { state: start, budget });
}

export interface LevelAudit {
  id: string;
  name: string;
  par: number;
  solution: SolutionStats;
  /** Shortest with at most one lent key; equals par when simultaneous keys are optional. */
  oneKeyShortest: SearchStatus | number;
  twoKeyShortest: SearchStatus | number;
  /** Shortest when simultaneous tray moves are forbidden. */
  noMultiShortest: SearchStatus | number;
  /** Per tray: shortest when that tray is removed (decorations match par). */
  withoutTray: Record<string, SearchStatus | number>;
  /** Distinct shortest action sequences (parallel solutions at par). */
  shortestSolutions: number;
  budgetNote: boolean;
}

function statusOrTurns(r: SearchResult): SearchStatus | number {
  return r.status === "solved" ? (r.turns ?? 0) : r.status;
}

export function countShortestSolutions(level: LevelData, par: number, budget = 600_000): number {
  const result = searchLevel(level, { budget, countAll: true });
  if (result.status === "budget-exceeded") throw new Error("search budget exceeded");
  return result.turns === par ? result.shortestSolutions! : 0;
}

/** Full audit for one level: BFS solution, mechanism ablations, tray necessity. */
export function auditLevel(level: LevelData, budget = 600_000): LevelAudit {
  const solved = searchLevel(level, { budget, countAll: true });
  if (solved.status !== "solved") {
    throw new Error(`level ${level.id} not solvable under base rules: ${solved.status}`);
  }
  if (solved.turns !== level.par) throw new Error(`${level.id}: expected par ${level.par}, solved in ${solved.turns}`);
  const solution = analyzeSolution(level, solved.actions);
  const oneKey = searchLevel(level, { maxLentKeys: 1, budget });
  // A witness using at most two keys already proves the restricted optimum.
  const twoKeys = solution.maxLent <= 2 ? solved : searchLevel(level, { maxLentKeys: 2, budget });
  const noMulti = searchLevel(level, { forbidMultiTrayMove: true, budget });
  const withoutTray: Record<string, SearchStatus | number> = {};
  let budgetNote = [oneKey, twoKeys, noMulti].some(r => r.status === "budget-exceeded");
  for (const tray of level.trays) {
    const r = searchWithoutTray(level, tray.id, budget);
    withoutTray[tray.id] = statusOrTurns(r);
    if (r.status === "budget-exceeded") budgetNote = true;
  }
  return {
    id: level.id,
    name: level.name,
    par: level.par,
    solution,
    oneKeyShortest: statusOrTurns(oneKey),
    twoKeyShortest: statusOrTurns(twoKeys),
    noMultiShortest: statusOrTurns(noMulti),
    withoutTray,
    shortestSolutions: solved.shortestSolutions!,
    budgetNote,
  };
}
