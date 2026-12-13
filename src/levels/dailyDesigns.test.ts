/** Daily acceptance: every gear is a solver-verified multi-tray relay, not a
 *  single-ferry route with empty waiting. Pars stay strictly ordered Ⅰ < Ⅱ < Ⅲ. */
import { describe, expect, it } from "vitest";
import { applyAction, createInitialState } from "../engine/engine";
import { solveLevel } from "../engine/solver";
import { analyzeSolution, searchWithoutTray } from "../lib/strategy";
import { DAILY_BOARDS, DAILY_DESIGNS, dailyBaseById, dailyLevelFor } from "./dailyDesigns";
import { DAILY_POOL, type DailyGear } from "../lib/progress";
import type { Action, LevelData } from "../engine/types";

function maxWaitRun(actions: Action[]): number {
  let run = 0;
  let max = 0;
  for (const action of actions) {
    if (action.type === "wait") {
      run += 1;
      max = Math.max(max, run);
    } else run = 0;
  }
  return max;
}

function expectRelayQuality(level: LevelData, actions: Action[]) {
  const stats = analyzeSolution(level, actions);
  expect(stats.traysMoved.length, `${level.id}: moved trays`).toBeGreaterThanOrEqual(2);
  expect(stats.traysLent.length, `${level.id}: trays lending keys`).toBeGreaterThanOrEqual(2);
  expect(stats.recovers, `${level.id}: recovered keys`).toBeGreaterThanOrEqual(2);
  expect(maxWaitRun(actions), `${level.id}: consecutive waits`).toBeLessThanOrEqual(2);

  const required = level.trays.filter((tray) => {
    const result = searchWithoutTray(level, tray.id, 200_000);
    return result.status !== "solved" || result.turns! > level.par;
  });
  expect(required.length, `${level.id}: load-bearing trays`).toBeGreaterThanOrEqual(2);

  // Explicit shortcut check: keeping only one tray must not match or beat par.
  for (const tray of level.trays) {
    const shortcut = solveLevel({ ...level, trays: [tray] }, 200_000);
    expect(shortcut === null || shortcut.turns > level.par, `${level.id}: single-tray shortcut via ${tray.id}`).toBe(true);
  }
}

describe("daily boards & designs", () => {
  it("keeps the 18-board deterministic pool and registry aligned", () => {
    expect(DAILY_POOL).toHaveLength(18);
    expect(DAILY_BOARDS).toHaveLength(18);
    expect(DAILY_POOL).toEqual(DAILY_BOARDS.map((board) => board.id));
    expect(new Set(DAILY_POOL).size).toBe(18);
  });

  for (const base of DAILY_BOARDS) {
    it(`${base.id} ${base.name}: all three gears are ordered, minimal, replayable relays`, () => {
      const levels = ([1, 2, 3] as DailyGear[]).map((gear) => dailyLevelFor(base.id, gear)!);
      expect(levels[0].par).toBeLessThan(levels[1].par);
      expect(levels[1].par).toBeLessThan(levels[2].par);

      for (const level of levels) {
        expect(level.cells).toEqual(base.cells);
        expect(level.player).toEqual(base.player);
        expect(level.exit).toEqual(base.exit);
        expect(level.width).toBe(base.width);
        expect(level.height).toBe(base.height);

        const solution = solveLevel(level);
        expect(solution, `${level.id}: solvable`).not.toBeNull();
        expect(solution!.turns, `${level.id}: true minimum`).toBe(level.par);
        expectRelayQuality(level, solution!.actions);

        let state = createInitialState(level);
        for (const action of solution!.actions) {
          const result = applyAction(level, state, action);
          expect(result.legal, `${level.id}: ${JSON.stringify(action)}`).toBe(true);
          state = result.state;
        }
        expect(state.won, `${level.id}: replay wins`).toBe(true);
        expect(state.turn).toBe(level.par);
      }

      expect(JSON.stringify(levels[0].trays)).not.toBe(JSON.stringify(levels[1].trays));
      expect(JSON.stringify(levels[1].trays)).not.toBe(JSON.stringify(levels[2].trays));
      expect(DAILY_DESIGNS[base.id][1].par).toBe(levels[0].par);
      expect(DAILY_DESIGNS[base.id][3].par).toBe(levels[2].par);
    });
  }

  it("returns undefined for an unknown daily board", () => {
    expect(dailyBaseById("not-a-daily")).toBeUndefined();
    expect(dailyLevelFor("not-a-daily", 2)).toBeUndefined();
  });
});
