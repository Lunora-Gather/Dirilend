/**
 * Unit coverage for the strategy library itself (as opposed to the levels it audits).
 *
 * These tests pin the solver's contracts: a solved search reports the true shortest
 * turn count, constrained searches prune for the right reason, a budget exhaustion is
 * never reported as "unsolvable", tray-removal ablation starts from the modified board,
 * and `analyzeSolution` throws when a line is illegal or does not win.
 */
import { describe, expect, it } from "vitest";
import type { Action, CellType, LevelData } from "../engine/types";
import { levelById } from "../levels";
import { analyzeSolution, countShortestSolutions, searchLevel, searchWithoutTray } from "./strategy";

const CH: Record<string, CellType> = { ".": "void", "#": "wall", "-": "floor", E: "exit" };
function mk(rows: string[], player: { x: number; y: number }, exit: { x: number; y: number }, trays: LevelData["trays"], par = 0): LevelData {
  return {
    id: "t",
    name: "t",
    tagline: "",
    width: rows[0].length,
    height: rows.length,
    cells: rows.map((r) => [...r].map((c) => CH[c])),
    player,
    trays,
    exit,
    par,
    chapter: 0,
  };
}

const gate = levelById("l27")!; // 闸门: two trays, one key at a time
const windowLevel = levelById("l28")!; // 窗口: forced simultaneous keys
const relay = levelById("l29")!; // 阶梯: three-tray relay

describe("searchLevel", () => {
  it("returns the shortest line and its stats", () => {
    const r = searchLevel(gate);
    expect(r.status).toBe("solved");
    expect(r.turns).toBe(9);
    const stats = analyzeSolution(gate, r.actions);
    expect(stats).toMatchObject({
      turns: 9,
      traysMoved: ["A", "B"],
      lends: 2,
      recovers: 2,
      maxLent: 1,
      multiMoveTurns: 0,
    });
  });

  it("prunes two simultaneous keys (one-key ablation)", () => {
    expect(searchLevel(gate, { maxLentKeys: 1 }).turns).toBe(9);
    const r = searchLevel(windowLevel, { maxLentKeys: 1 });
    expect(r.status).toBe("unsolvable");
  });

  it("never reports budget exhaustion as unsolvable", () => {
    const r = searchLevel(gate, { budget: 1 });
    expect(r.status).toBe("budget-exceeded");
    expect(r.turns).toBeNull();
    expect(r.states).toBeGreaterThan(1);
  });

  it("still solves when same-turn multi-tray motion is forbidden", () => {
    // No level needs a simultaneous move, because snapshot occupancy cannot
    // require one; the ablation must therefore leave the par untouched.
    for (const level of [gate, windowLevel, relay]) {
      const r = searchLevel(level, { forbidMultiTrayMove: true });
      expect(r.status).toBe("solved");
      expect(r.turns).toBe(level.par);
    }
  });

  it("deletes exactly the ablated tray", () => {
    // Without its elevator (B) 闸门 is unsolvable; the search must start from the
    // modified board rather than silently reusing the full initial state.
    expect(searchWithoutTray(gate, "B").status).toBe("unsolvable");
    expect(searchWithoutTray(gate, "A").status).toBe("unsolvable");
  });
});

describe("countShortestSolutions", () => {
  it("counts every shortest winning order", () => {
    // Two equivalent two-step orders (left-then-up, up-then-left).
    const level = mk(["E-", "--"], { x: 1, y: 1 }, { x: 0, y: 0 }, [], 2);
    expect(countShortestSolutions(level, 2)).toBe(2);
  });
});

describe("analyzeSolution", () => {
  it("rejects an illegal line", () => {
    const bad: Action[] = [{ type: "lend", trayId: "A", dir: "up" }]; // A is H: cannot take up
    expect(() => analyzeSolution(gate, bad)).toThrow();
  });

  it("rejects a line that stops before winning", () => {
    expect(() => analyzeSolution(gate, [])).toThrow();
  });
});

describe("shortest path multiplicity", () => {
  it("carries every prefix through a shared intermediate state", () => {
    const level = mk(["E--", "---", "---"], { x: 2, y: 2 }, { x: 0, y: 0 }, [], 4);
    expect(countShortestSolutions(level, 4)).toBe(6);
    expect(countShortestSolutions(levelById("l04")!, 17)).toBe(26);
  });
  it("never presents a partial count as complete", () => {
    expect(() => countShortestSolutions(gate, gate.par, 1)).toThrow(/budget/);
  });
});
