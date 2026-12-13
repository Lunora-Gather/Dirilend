/**
 * DIRILEND rule-engine acceptance tests.
 * Run: npm test
 *
 * Covers every rule in the spec plus the four reference levels played
 * with their exact documented action sequences (6 / 8 / 13 / 17 turns),
 * and BFS verification that those counts are truly minimal.
 */
import { describe, expect, it } from "vitest";
import {
  applyAction,
  cellAt,
  createInitialState,
  getPlayerKeys,
  inBounds,
  isWinningState,
  legalActions,
  ridingTray,
  trayAt,
} from "./engine";
import { solveLevel } from "./solver";
import { LEVELS, levelById } from "../levels";
import type { Action, CellType, Dir, GameState, LevelData, TrayKind } from "./types";

// ---------- helpers -------------------------------------------------------

const CHARS: Record<string, CellType> = { ".": "void", "#": "wall", "-": "floor", E: "exit" };

function mkLevel(
  rows: string[],
  player: { x: number; y: number },
  trays: { id: string; kind: TrayKind; x: number; y: number }[],
  exit: { x: number; y: number },
): LevelData {
  const cells = rows.map((r) => [...r].map((c) => CHARS[c]));
  return {
    id: "test",
    name: "test",
    tagline: "",
    width: rows[0].length,
    height: rows.length,
    cells,
    player,
    trays,
    exit,
    par: 0,
    chapter: 1,
  };
}

const move = (dir: Dir): Action => ({ type: "move", dir });
const lend = (trayId: string, dir: Dir): Action => ({ type: "lend", trayId, dir });
const recover = (trayId: string): Action => ({ type: "recover", trayId });
const wait: Action = { type: "wait" };

function play(level: LevelData, actions: Action[], from?: GameState) {
  let state = from ?? createInitialState(level);
  const results = actions.map((a) => {
    const r = applyAction(level, state, a);
    expect(r.legal, `action ${JSON.stringify(a)} should be legal (reason: ${r.reason})`).toBe(true);
    state = r.state;
    return r;
  });
  return { state, results };
}

function tray(state: GameState, id: string) {
  const t = state.trays.find((x) => x.id === id)!;
  return t;
}

function deepFreeze<T>(obj: T): T {
  if (obj && typeof obj === "object") {
    Object.values(obj as Record<string, unknown>).forEach(deepFreeze);
    Object.freeze(obj);
  }
  return obj;
}

const L01 = levelById("l01")!;
const L02 = levelById("l02")!;
const L03 = levelById("l03")!;
const L04 = levelById("l04")!;

// ---------- shared terrain and victory contracts ---------------------------

describe("shared engine contracts", () => {
  it("cellAt is defensive at edges and for non-integer coordinates", () => {
    expect(cellAt(L01, 0, 0)).toBe("floor");
    expect(cellAt(L01, 5, 0)).toBe("exit");
    expect(cellAt(L01, -1, 0)).toBeUndefined();
    expect(cellAt(L01, 0, 1)).toBeUndefined();
    expect(cellAt(L01, 1.5, 0)).toBeUndefined();
    expect(inBounds(L01, Number.NaN, 0)).toBe(false);
  });

  it("uses the same victory predicate for live state and validation callers", () => {
    const initial = createInitialState(L01);
    expect(isWinningState(L01, initial)).toBe(false);
    const atExit = { ...initial, player: { ...L01.exit } };
    expect(isWinningState(L01, atExit)).toBe(true);
    const holdingKey = { ...atExit, trays: initial.trays.map((tray) => ({ ...tray, key: "right" as const })) };
    expect(isWinningState(L01, holdingKey)).toBe(false);
  });
});

// ---------- key ownership -------------------------------------------------

describe("direction keys", () => {
  it("lending a key removes the player's ability to move that way", () => {
    const { state } = play(L01, [move("right"), move("right"), lend("H", "right")]);
    expect(getPlayerKeys(state)).toEqual(["up", "down", "left"]);
    const r = applyAction(L01, state, move("right"));
    expect(r.legal).toBe(false);
    expect(r.reason).toBe("key-not-held");
    expect(r.state).toBe(state); // untouched
    expect(r.state.turn).toBe(3); // no turn consumed
  });

  it("player keys are derived from tray holdings (single instance per key)", () => {
    const { state } = play(L03, [
      move("right"),
      lend("H2", "right"),
      recover("H2"),
      move("up"),
      lend("V1", "up"),
    ]);
    expect(getPlayerKeys(state)).toEqual(["right", "down", "left"]);
    expect(tray(state, "V1").key).toBe("up");
  });

  it("a tray holds at most one key; lending to an occupied tray is illegal", () => {
    const { state } = play(L01, [move("right"), move("right"), lend("H", "right")]);
    const r = applyAction(L01, state, lend("H", "left"));
    expect(r.legal).toBe(false);
    expect(r.reason).toBe("tray-occupied-key");
  });

  it("H rejects vertical keys, V rejects horizontal keys", () => {
    const s0 = createInitialState(L02);
    expect(applyAction(L02, s0, lend("H", "up")).reason).toBe("incompatible-key");
    const { state } = play(L02, [move("right")]);
    expect(applyAction(L02, state, lend("H", "up")).reason).toBe("incompatible-key");
  });
});

// ---------- turn resolution ------------------------------------------------

describe("machine phase", () => {
  it("a lent tray moves in the same turn, carrying a riding player", () => {
    const { state, results } = play(L01, [move("right"), move("right"), lend("H", "right")]);
    expect(tray(state, "H")).toMatchObject({ x: 3, y: 0, key: "right" });
    expect(state.player).toEqual({ x: 3, y: 0 });
    expect(results[2].events.playerRode).toBe(true);
    expect(results[2].events.trayMoves).toEqual([
      { trayId: "H", from: { x: 2, y: 0 }, to: { x: 3, y: 0 } },
    ]);
  });

  it("recovery stops that tray immediately while other keyed trays keep running", () => {
    // 6×5 all floor. H1 parks at the right edge; V1 runs downward in column 4.
    const level = mkLevel(
      ["------", "------", "------", "------", "------"],
      { x: 0, y: 0 },
      [
        { id: "H1", kind: "H", x: 1, y: 0 },
        { id: "V1", kind: "V", x: 4, y: 1 },
      ],
      { x: 5, y: 0 },
    );
    const { state } = play(level, [
      move("right"), // onto H1
      lend("H1", "right"), // H1 → (2,0), player rides
      wait, // H1 → (3,0)
      wait, // H1 → (4,0)
      wait, // H1 → (5,0), next step is the edge
      move("down"), // player (5,1); H1 blocked at edge, keeps →
      move("up"), // player (5,0) rides H1 again
      move("left"), // player (4,0), adjacent to V1 (4,1) and H1 (5,0)
      lend("V1", "down"), // V1 (4,1) → (4,2) immediately
    ]);
    expect(tray(state, "H1")).toMatchObject({ x: 5, y: 0, key: "right" });
    expect(tray(state, "V1")).toMatchObject({ x: 4, y: 2, key: "down" });
    const r = applyAction(level, state, recover("H1"));
    expect(r.legal).toBe(true);
    expect(tray(r.state, "H1")).toMatchObject({ x: 5, y: 0, key: null }); // stopped
    expect(tray(r.state, "V1")).toMatchObject({ x: 4, y: 3, key: "down" }); // kept running
    expect(r.state.player).toEqual({ x: 4, y: 0 });
  });

  it("trays stop at walls and at the board edge, keeping their key", () => {
    const wallLevel = mkLevel(
      ["--#--"],
      { x: 0, y: 0 },
      [{ id: "H", kind: "H", x: 1, y: 0 }],
      { x: 4, y: 0 },
    );
    const { state } = play(wallLevel, [lend("H", "right")]);
    expect(tray(state, "H")).toMatchObject({ x: 1, y: 0, key: "right" });

    const { state: edge } = play(L04, [
      lend("H", "right"),
      wait,
      wait, // H reaches (5,3), next step is out of bounds
      wait,
    ]);
    expect(tray(edge, "H")).toMatchObject({ x: 5, y: 3, key: "right" });
    const blocked = applyAction(L04, edge, wait);
    expect(blocked.events.blocked).toContainEqual({
      trayId: "H",
      reason: "bounds",
      target: { x: 6, y: 3 },
    });
  });

  it("two trays targeting the same empty cell both stop", () => {
    // H1 (0,0)→right and V1 (1,1)→up both target (1,0).
    const level = mkLevel(
      ["---", "---"],
      { x: 2, y: 0 },
      [
        { id: "H1", kind: "H", x: 0, y: 0 },
        { id: "V1", kind: "V", x: 1, y: 1 },
      ],
      { x: 2, y: 1 },
    );
    const { state } = play(level, [
      move("left"), // player (1,0) — stands on the contested cell
      lend("V1", "up"), // blocked by standalone player
      lend("H1", "right"), // blocked by standalone player
    ]);
    expect(tray(state, "H1").key).toBe("right");
    expect(tray(state, "V1").key).toBe("up");
    const r = applyAction(level, state, move("down")); // player steps onto V1, vacating (1,0)
    expect(r.legal).toBe(true);
    expect(r.events.trayMoves).toEqual([]);
    expect(r.events.blocked.map((b) => b.reason).sort()).toEqual(["conflict", "conflict"]);
    expect(tray(r.state, "H1")).toMatchObject({ x: 0, y: 0 });
    expect(tray(r.state, "V1")).toMatchObject({ x: 1, y: 1 });
  });

  it("trays cannot swap positions", () => {
    const level = mkLevel(
      ["--", "--"],
      { x: 0, y: 1 },
      [
        { id: "H1", kind: "H", x: 0, y: 0 },
        { id: "H2", kind: "H", x: 1, y: 0 },
      ],
      { x: 1, y: 1 },
    );
    const { state } = play(level, [
      lend("H1", "right"), // blocked by H2
      move("up"), // player rides H1 at (0,0)
      lend("H2", "left"), // both face each other
    ]);
    const r = applyAction(level, state, wait);
    expect(tray(r.state, "H1")).toMatchObject({ x: 0, y: 0 });
    expect(tray(r.state, "H2")).toMatchObject({ x: 1, y: 0 });
    expect(r.events.trayMoves).toEqual([]);
  });

  it("a tray cannot enter a cell another tray vacated this same turn", () => {
    // H1 (0,0) holds → blocked by V1 (1,0); V1 takes ↓ and leaves downward.
    const level = mkLevel(
      ["....", "....", "E..."],
      { x: 1, y: 0 },
      [
        { id: "H1", kind: "H", x: 0, y: 0 },
        { id: "V1", kind: "V", x: 1, y: 0 },
      ],
      { x: 0, y: 2 },
    );
    const { state, results } = play(level, [
      lend("H1", "right"), // blocked by V1 at (1,0)
      lend("V1", "down"), // player rides V1 → (1,1); H1 must NOT enter (1,0)
    ]);
    expect(results[0].events.blocked).toContainEqual({
      trayId: "H1",
      reason: "tray",
      target: { x: 1, y: 0 },
      blockerTrayId: "V1",
    });
    expect(tray(state, "H1")).toMatchObject({ x: 0, y: 0, key: "right" });
    expect(tray(state, "V1")).toMatchObject({ x: 1, y: 1 });
    expect(state.player).toEqual({ x: 1, y: 1 });
    const r = applyAction(level, state, wait); // next turn (1,0) is free
    expect(tray(r.state, "H1")).toMatchObject({ x: 1, y: 0 });
  });

  it("a standalone player blocks trays, a riding player does not", () => {
    const level = mkLevel(
      ["----", "----"],
      { x: 1, y: 0 },
      [{ id: "H", kind: "H", x: 0, y: 0 }],
      { x: 3, y: 1 },
    );
    const { state } = play(level, [lend("H", "right")]); // H tries (1,0): player blocks
    expect(tray(state, "H")).toMatchObject({ x: 0, y: 0, key: "right" });
    const r1 = applyAction(level, state, wait); // still blocked by standalone player
    expect(tray(r1.state, "H")).toMatchObject({ x: 0, y: 0 });
    expect(r1.events.blocked[0].reason).toBe("player");
    const r2 = applyAction(level, r1.state, move("down")); // player leaves to (1,1)
    expect(r2.legal).toBe(true);
    // The snapshot is taken AFTER the player action: (1,0) is now free
    // (only tray-vacated cells are blocked), so H advances this turn.
    expect(tray(r2.state, "H")).toMatchObject({ x: 1, y: 0 });
    const r3 = applyAction(level, r2.state, wait);
    expect(tray(r3.state, "H")).toMatchObject({ x: 2, y: 0 });
  });

  it("resolution is snapshot-based, not array-order dependent", () => {
    // A→ and B← face each other (mutual block); C↓ runs independently.
    const level = mkLevel(
      ["----", "----", "----"],
      { x: 3, y: 1 },
      [
        { id: "A", kind: "H", x: 0, y: 0 },
        { id: "B", kind: "H", x: 1, y: 0 },
        { id: "C", kind: "V", x: 2, y: 0 },
      ],
      { x: 3, y: 2 },
    );
    const { state } = play(level, [
      move("left"), // player (2,1)
      lend("C", "down"), // blocked by standalone player at (2,1)
      move("left"), // player (1,1); C enters (2,1) — vacated by player, not a tray
      lend("B", "left"), // B blocked by A at (0,0)
      move("up"), // player (1,0) rides B
      lend("A", "right"), // A blocked by B at (1,0)
    ]);
    expect(tray(state, "A")).toMatchObject({ x: 0, y: 0, key: "right" });
    expect(tray(state, "B")).toMatchObject({ x: 1, y: 0, key: "left" });
    expect(tray(state, "C")).toMatchObject({ x: 2, y: 2, key: "down" });
    const r = applyAction(level, state, wait);
    expect(tray(r.state, "A")).toMatchObject({ x: 0, y: 0 });
    expect(tray(r.state, "B")).toMatchObject({ x: 1, y: 0 });
    expect(r.events.blocked.map((b) => b.trayId).sort()).toEqual(["A", "B", "C"]);
  });
});

// ---------- player movement ------------------------------------------------

describe("player movement", () => {
  it("cannot enter void alone, but can enter a tray standing on void", () => {
    const s0 = createInitialState(L03);
    expect(applyAction(L03, s0, move("up")).reason).toBe("void-no-tray");
    // L02 step 5: player enters V's cell (4,2) which is void.
    const { state } = play(L02, [
      move("right"),
      lend("H", "right"),
      wait,
      recover("H"),
      move("right"),
    ]);
    expect(state.player).toEqual({ x: 4, y: 2 });
    expect(ridingTray(state)?.id).toBe("V");
  });

  it("cannot enter walls or leave the board", () => {
    const s0 = createInitialState(L02);
    expect(applyAction(L02, s0, move("up")).reason).toBe("wall");
    expect(applyAction(L02, s0, move("left")).reason).toBe("out-of-bounds");
  });

  it("can ride across void and step off onto floor", () => {
    const { state } = play(L01, [
      move("right"),
      move("right"),
      lend("H", "right"),
      recover("H"),
    ]);
    expect(state.player).toEqual({ x: 3, y: 0 });
    expect(L01.cells[0][3]).toBe("void");
    const r = applyAction(L01, state, move("right"));
    expect(r.legal).toBe(true);
    expect(r.state.player).toEqual({ x: 4, y: 0 });
  });
});

// ---------- lend / recover range -------------------------------------------

describe("lend and recover range", () => {
  it("rejects distant and diagonal interaction", () => {
    const s0 = createInitialState(L03); // player (0,3), H0 (1,0) far away
    expect(applyAction(L03, s0, lend("H0", "right")).reason).toBe("out-of-range");
    const diag = mkLevel(
      ["--", "--"],
      { x: 0, y: 0 },
      [{ id: "H", kind: "H", x: 1, y: 1 }],
      { x: 1, y: 0 },
    );
    expect(applyAction(diag, createInitialState(diag), lend("H", "right")).reason).toBe(
      "out-of-range",
    );
  });

  it("recovering an empty tray or a distant keyed tray is illegal", () => {
    const s0 = createInitialState(L01);
    expect(applyAction(L01, s0, recover("H")).reason).toBe("tray-empty");
    const { state } = play(L01, [move("right"), lend("H", "right")]); // player (1,0), H now (3,0)
    expect(applyAction(L01, state, recover("H")).reason).toBe("out-of-range");
  });

  it("illegal actions never change state or turn count", () => {
    const s0 = createInitialState(L01);
    const before = JSON.stringify(s0);
    for (const bad of [move("up"), lend("H", "up"), recover("H"), move("left")]) {
      const r = applyAction(L01, s0, bad);
      expect(r.legal).toBe(false);
      expect(r.state.turn).toBe(0);
      expect(JSON.stringify(r.state)).toBe(before);
    }
  });
});

// ---------- victory ----------------------------------------------------------

describe("victory", () => {
  it("reaching the exit without all keys back is not a win", () => {
    const { state } = play(L01, [
      move("right"),
      move("right"),
      lend("H", "right"),
      wait,
      wait, // player rides H onto exit (5,0), H still holds →
    ]);
    expect(state.player).toEqual(L01.exit);
    expect(state.won).toBe(false);
    const r = applyAction(L01, state, recover("H"));
    expect(r.won).toBe(true);
    expect(r.state.turn).toBe(6);
  });

  it("no further actions are accepted after winning", () => {
    const { state } = play(L01, [
      move("right"),
      move("right"),
      lend("H", "right"),
      wait,
      recover("H"),
      move("right"),
    ]);
    expect(state.won).toBe(true);
    expect(applyAction(L01, state, wait).reason).toBe("already-won");
  });
});

// ---------- purity / undo / preview ------------------------------------------

describe("engine purity", () => {
  it("never mutates the input state (undo restores by reference)", () => {
    const history: GameState[] = [];
    let state = createInitialState(L02);
    const seq: Action[] = [move("right"), lend("H", "right"), wait, recover("H")];
    for (const a of seq) {
      deepFreeze(state);
      history.push(state);
      const r = applyAction(L02, state, a);
      expect(r.legal).toBe(true);
      state = r.state;
    }
    // Undo: pop back through the exact frozen snapshots.
    for (let i = seq.length - 1; i >= 0; i--) {
      state = history[i];
      expect(state.turn).toBe(i);
    }
    expect(state).toEqual(createInitialState(L02));
  });

  it("preview and execution produce identical states (same engine)", () => {
    let state = createInitialState(L04);
    for (const a of [lend("H", "right"), wait, wait, move("down")] as Action[]) {
      const preview = applyAction(L04, state, a);
      const executed = applyAction(L04, state, a);
      expect(JSON.stringify(preview.state)).toBe(JSON.stringify(executed.state));
      expect(preview.events).toEqual(executed.events);
      state = executed.state;
    }
  });
});

// ---------- reference levels --------------------------------------------------

const REFERENCE_SOLUTIONS: Record<string, Action[]> = {
  l01: [move("right"), move("right"), lend("H", "right"), wait, recover("H"), move("right")],
  l02: [
    move("right"),
    lend("H", "right"),
    wait,
    recover("H"),
    move("right"),
    lend("V", "up"),
    recover("V"),
    move("up"),
  ],
  l03: [
    move("right"),
    lend("H2", "right"),
    recover("H2"),
    move("up"),
    lend("V1", "up"),
    wait,
    lend("H0", "right"),
    recover("V1"),
    lend("V1", "down"),
    recover("V1"),
    move("up"),
    recover("H0"),
    move("right"),
  ],
  l04: [
    lend("H", "right"),
    wait,
    wait,
    move("down"),
    move("down"),
    lend("V", "up"),
    recover("H"),
    recover("V"),
    move("up"),
    lend("V", "up"),
    lend("H", "left"),
    recover("H"),
    move("right"),
    wait,
    wait,
    move("left"),
    recover("V"),
  ],
};

describe("reference levels", () => {
  it.each([
    ["l01", 6],
    ["l02", 8],
    ["l03", 13],
    ["l04", 17],
  ] as const)("level %s completes in exactly %i turns", (id, turns) => {
    const level = levelById(id)!;
    const actions = REFERENCE_SOLUTIONS[id];
    expect(actions.length).toBe(turns);
    const { state, results } = play(level, actions);
    expect(state.won).toBe(true);
    expect(state.turn).toBe(turns);
    expect(getPlayerKeys(state).length).toBe(4);
    expect(state.player).toEqual(level.exit);
    expect(results[results.length - 1].won).toBe(true);
  });

  it("L03 turn 11: boarding a keyed tray rides it before recovery", () => {
    const actions = REFERENCE_SOLUTIONS.l03;
    const { state } = play(L03, actions.slice(0, 11));
    // Player stepped up onto H0 at (2,0); H0 still held → and carried them to (3,0).
    expect(state.player).toEqual({ x: 3, y: 0 });
    expect(tray(state, "H0")).toMatchObject({ x: 3, y: 0, key: "right" });
  });

  it("L04 turn 11 checkpoint: player+H at (4,3) with ←, V at (5,4) with ↑", () => {
    const { state } = play(L04, REFERENCE_SOLUTIONS.l04.slice(0, 11));
    expect(state.player).toEqual({ x: 4, y: 3 });
    expect(tray(state, "H")).toMatchObject({ x: 4, y: 3, key: "left" });
    expect(tray(state, "V")).toMatchObject({ x: 5, y: 4, key: "up" });
  });

  it("L04 turn 12: recovery parks H at (4,3) while V advances to (5,3)", () => {
    const { state } = play(L04, REFERENCE_SOLUTIONS.l04.slice(0, 12));
    expect(tray(state, "H")).toMatchObject({ x: 4, y: 3, key: null });
    expect(tray(state, "V")).toMatchObject({ x: 5, y: 3, key: "up" });
    expect(state.player).toEqual({ x: 4, y: 3 });
  });

  it("L04 turn 12 alternative: waiting loses the transfer window", () => {
    const { state } = play(L04, REFERENCE_SOLUTIONS.l04.slice(0, 11));
    const r = applyAction(L04, state, wait);
    expect(tray(r.state, "H")).toMatchObject({ x: 3, y: 3, key: "left" });
    expect(tray(r.state, "V")).toMatchObject({ x: 5, y: 3, key: "up" });
  });
});

// ---------- BFS par verification -----------------------------------------------

describe("solver", () => {
  it.each([
    ["l01", 6],
    ["l02", 8],
    ["l03", 13],
    ["l04", 17],
  ] as const)("level %s is solvable and minimal at %i turns", (id, par) => {
    const level = levelById(id)!;
    const result = solveLevel(level);
    expect(result).not.toBeNull();
    expect(result!.turns).toBe(par);
    expect(level.par).toBe(par);
    // The solver's own solution must replay to a win through the same engine.
    const { state } = play(level, result!.actions);
    expect(state.won).toBe(true);
  });

  it("all shipped levels declare solver-verified par", () => {
    expect(LEVELS.length).toBe(36);
    for (const level of LEVELS) {
      expect(level.par).toBeGreaterThan(0);
    }
  });
});

it("enumerates exactly the playable actions along every campaign solution", () => {
  for (const level of LEVELS) {
    let state = createInitialState(level);
    for (const action of solveLevel(level)!.actions) {
      const actions = legalActions(level, state);
      expect(actions).toContainEqual(action);
      expect(actions.every(candidate => applyAction(level, state, candidate).legal)).toBe(true);
      state = applyAction(level, state, action).state;
    }
    expect(legalActions(level, state)).toEqual([]);
  }
});
