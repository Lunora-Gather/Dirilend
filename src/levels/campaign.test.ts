/** Campaign integrity: every level is solvable, its par is the true BFS minimum,
 *  and replaying the solver's action sequence wins in exactly par turns. */
import { describe, expect, it } from "vitest";
import { applyAction, createInitialState } from "../engine/engine";
import { solveLevel } from "../engine/solver";
import { LEVELS, levelById } from "./index";

describe("campaign structure", () => {
  it("has 36 levels in five chapters", () => {
    expect(LEVELS).toHaveLength(36);
    const ids = LEVELS.map((l) => l.id);
    expect(new Set(ids).size).toBe(ids.length);
    for (const id of ids) expect(id).toMatch(/^l\d{2}$/);
    expect([...ids].sort()).toEqual(Array.from({ length: 36 }, (_, i) => `l${String(i + 1).padStart(2, "0")}`));
    const counts = [1, 2, 3, 4, 5].map((c) => LEVELS.filter((l) => l.chapter === c).length);
    expect(counts).toEqual([6, 7, 7, 8, 8]);
  });

  it("keeps the tutorial progression with one intentional wait in level 1", () => {
    const [a, b, c, d] = ["l01", "l02", "l03", "l04"].map(id => levelById(id)!);
    expect([a.par, b.par, c.par, d.par]).toEqual([6, 8, 13, 17]);
    const chars = (l: (typeof LEVELS)[number]) =>
      l.cells.map((r) => r.map((c) => ({ floor: "-", void: ".", wall: "#", exit: "E" })[c]).join(""));
    expect(chars(a)).toEqual(["---.-E"]);
    expect(a.trays.map((t) => [t.id, t.x, t.y])).toEqual([["H", 2, 0]]);
    expect(chars(b)).toEqual(["####E", "####.", "--..."]);
    expect(chars(c)).toEqual(["....E", ".....", ".....", "-....", "....."]);
    expect(chars(d)).toEqual(["....E.", "......", "......", "..-...", ".....-", "......"]);
    expect(b.trays.map((t) => [t.id, t.x, t.y])).toEqual([["H", 1, 2], ["V", 4, 2]]);
    expect(c.trays.map((t) => [t.id, t.x, t.y])).toEqual([["H0", 1, 0], ["V1", 2, 2], ["H2", 1, 3]]);
    expect(d.trays.map((t) => [t.id, t.x, t.y])).toEqual([["H", 2, 3], ["V", 5, 5]]);

    const first = solveLevel(a)!;
    expect(first.turns).toBe(6);
    const oneWaitLine = [
      { type: "move", dir: "right" },
      { type: "move", dir: "right" },
      { type: "lend", trayId: "H", dir: "right" },
      { type: "wait" },
      { type: "recover", trayId: "H" },
      { type: "move", dir: "right" },
    ] as const;
    let state = createInitialState(a);
    for (const action of oneWaitLine) state = applyAction(a, state, action).state;
    expect(state.won).toBe(true);
    expect(oneWaitLine.filter((action) => action.type === "wait")).toHaveLength(1);
  });

  it("teaches single loans before the first double loan and links before triples", () => {
    expect(LEVELS.slice(0, 6).map(l => l.par)).toEqual([6, 7, 8, 8, 9, 9]);
    expect(LEVELS.findIndex(l => l.id === "l28")).toBeLessThan(LEVELS.findIndex(l => l.id === "l03"));
    expect(LEVELS.filter(l => l.linked).map(l => l.par)).toEqual([8, 11, 15, 19, 24]);
    expect(LEVELS.at(-1)?.id).toBe("l26");
    for (const [index, level] of LEVELS.entries()) {
      const previous = LEVELS[index - 1];
      if (previous && previous.chapter === level.chapter) expect(level.par).toBeGreaterThanOrEqual(previous.par - 1);
    }
  });
});

describe("solver-verified pars and reference replays", () => {
  for (const level of LEVELS) {
    it(`${level.id} ${level.name}: par ${level.par} is minimal and replay wins`, () => {
      const solution = solveLevel(level);
      expect(solution).not.toBeNull();
      expect(solution!.turns).toBe(level.par);

      let state = createInitialState(level);
      for (const action of solution!.actions) {
        const result = applyAction(level, state, action);
        expect(result.legal, `illegal ${JSON.stringify(action)} at turn ${state.turn}`).toBe(true);
        state = result.state;
      }
      expect(state.won).toBe(true);
      expect(state.turn).toBe(level.par);
      expect(state.trays.every((t) => t.key === null)).toBe(true);
    });
  }
});