/**
 * Mechanic contracts for the three levels promoted from the Phase B candidates
 * (l27 闸门, l28 窗口, l29 阶梯). The campaign suite already proves every par is the
 * true BFS minimum; this file pins the *why*: which ablations each level must pass.
 *
 *   - one-key search unsolvable  → two simultaneous keys are genuinely required;
 *   - removing a tray            → that tray is not decoration;
 *   - no-multi == par            → the level never leans on same-turn multi-tray
 *                                  motion.
 */
import { describe, expect, it } from "vitest";
import { applyAction, createInitialState, linkPowered } from "../engine/engine";
import { parseLevel } from "./parse";
import { LEVELS, levelById } from "./index";
import { searchLevel, searchWithoutTray } from "../lib/strategy";

const BUDGET = 400_000;

const contracts = [
  { id: "l27", name: "闸门", oneKey: 9, without: { A: "unsolvable", B: "unsolvable" } },
  { id: "l28", name: "窗口", oneKey: "unsolvable", without: { Y: "unsolvable", X: "unsolvable" } },
  { id: "l29", name: "阶梯", oneKey: 12, without: { A: "unsolvable", B: "unsolvable", C: "unsolvable" } },
] as const;

describe("promoted mechanic levels", () => {
  for (const c of contracts) {
    const level = levelById(c.id)!;
    describe(`${c.id} ${c.name}`, () => {
      it("is in the campaign with the recorded par", () => {
        expect(level).toBeDefined();
        expect(level.name).toBe(c.name);
        const r = searchLevel(level, { budget: BUDGET });
        expect(r.status).toBe("solved");
        expect(r.turns).toBe(level.par);
      });

      it("matches its one-key ablation", () => {
        const r = searchLevel(level, { maxLentKeys: 1, budget: BUDGET });
        const got = r.status === "solved" ? r.turns : r.status;
        expect(got).toBe(c.oneKey);
      });

      it("needs every listed tray and never a same-turn multi-move", () => {
        const ids = Object.keys(c.without).sort();
        expect(ids).toEqual(level.trays.map((t) => t.id).sort());
        for (const tray of level.trays) {
          const r = searchWithoutTray(level, tray.id, BUDGET);
          const got = r.status === "solved" ? r.turns : r.status;
          expect(got).toBe(c.without[tray.id as keyof typeof c.without]);
        }
        const noMulti = searchLevel(level, { forbidMultiTrayMove: true, budget: BUDGET });
        expect(noMulti.turns).toBe(level.par);
      });
    });
  }

  it("introduces forced double loans at 窗口 and keeps them in every later chapter", () => {
    const required = LEVELS.filter(level => {
      const result = searchLevel(level, { maxLentKeys: 1, budget: BUDGET });
      expect(result.status).not.toBe("budget-exceeded");
      return result.status === "unsolvable";
    });
    expect(required[0].id).toBe("l28");
    expect(required.map(level => level.id)).toEqual([
      "l28", "l03", "l30", "l31", "l32", "l33", "l04", "l34", "l23", "l35", "l36", "l26",
    ]);
    expect([...new Set(required.map(level => level.chapter))]).toEqual([2, 3, 4, 5]);
  });
});

describe("coordination puzzles", () => {
  for (const id of ["l30", "l31", "l32", "l33", "l34", "l35", "l36"]) {
    it(`${id} requires all trays and two or more keys`, () => {
      const level = levelById(id)!;
      const minKeys = ["l33", "l34", "l36"].includes(id) ? 3 : 2;
      expect(searchLevel(level, { maxLentKeys: minKeys - 1 }).status).toBe("unsolvable");
      expect(searchLevel(level, { maxLentKeys: minKeys }).turns).toBe(level.par);
      if (level.linked) expect(searchLevel(level, { forbidMultiTrayMove: true }).status).toBe("unsolvable");
      for (const tray of level.trays) expect(searchWithoutTray(level, tray.id).status).toBe("unsolvable");
    });
  }
});

it("starts both linked motors on the second loan and cuts power before either moves on recovery", () => {
  const l = levelById("l30")!;
  const start = createInitialState(l);
  const first = applyAction(l, start, { type: "lend", trayId: "A", dir: "up" });
  expect(first.events.blocked).toEqual([]);
  expect(first.events.trayMoves).toEqual([]);
  const aboard = applyAction(l, first.state, { type: "move", dir: "right" }).state;
  const both = applyAction(l, aboard, { type: "lend", trayId: "B", dir: "down" });
  expect(linkPowered(l, both.state)).toBe(true);
  expect(both.events.trayMoves.map(m => m.trayId)).toEqual(["A", "B"]);
  expect(both.state.player).toEqual({ x: 2, y: 2 });
  const stop = applyAction(l, both.state, { type: "recover", trayId: "B" });
  expect(stop.events.trayMoves).toEqual([]);
  expect(stop.events.blocked).toEqual([]);
  expect(linkPowered(l, stop.state)).toBe(false);
  expect(stop.state.trays.map(t => t.key)).toEqual(["up", null]);
});

it("rejects dangling and self-linked motors", () => {
  const level = levelById("l30")!;
  const rows = ["#..#", ".-..", ".-..", "#.E#"];
  expect(() => parseLevel({ ...level, rows, linked: ["A", "A"] })).toThrow(/invalid linked/);
  expect(() => parseLevel({ ...level, rows, linked: ["B", "Z"] })).toThrow(/invalid linked/);
});
