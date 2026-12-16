import { describe, expect, it } from "vitest";
import { applyAction, createInitialState } from "../engine/engine";
import { searchLevel, solveLevel } from "../engine/solver";
import { DAILY_BOARDS, dailyLevelFor } from "../levels/dailyDesigns";
import { LEVELS } from "../levels";
import { loadSave, SAVE_VERSION } from "../lib/storage";
import { advise } from "./advice";
import { replayActions, replayHistory } from "./replay";
import { advance, currentBoard, newSession, transition } from "./session";

const date = "2026-12-13";
const level = LEVELS[0];
const wait = { type: "wait" } as const;
const right = { type: "move", dir: "right" } as const;
const challenge = () => transition(newSession(), date, { type: "mode", mode: "challenge" });

describe("on-demand advice", () => {
  it("gives an optimal legal first action within the worker budget on every campaign board", () => {
    for (const board of LEVELS) {
      const state = createInitialState(board);
      const tip = advise({ level: board, state, history: [] });
      expect(tip, board.id).toMatchObject({ kind: "step", remaining: board.par });
      if (tip.kind !== "step") throw Error(board.id);
      const result = applyAction(board, state, tip.action);
      expect(result.legal).toBe(true);
      expect(searchLevel(board, { state: result.state }).turns).toBe(board.par - 1);
    }
  });

  it("keeps the lamp on the six-step tutorial route even when another ending ties", () => {
    const route = [right, right, { type: "lend", dir: "right", trayId: "H" },
      wait, { type: "recover", trayId: "H" }, right] as const;
    let state = createInitialState(level);
    for (const action of route) {
      expect(advise({ level, state, history: [] })).toEqual({
        kind: "step", action, remaining: route.length - state.turn,
      });
      state = applyAction(level, state, action).state;
    }
    expect(state.won).toBe(true);
  });

  it("distinguishes search exhaustion from a proven dead end", () => {
    expect(advise(currentBoard(newSession(), date), 1)).toEqual({ kind: "unknown" });
    const near = advance(newSession(), date, right).session;
    let stuck = advance(near, date, { type: "lend", dir: "right", trayId: "H" }).session;
    for (let undo = 1; undo <= 5; undo++) {
      expect(advise(currentBoard(stuck, date))).toEqual({ kind: "dead-end", undo });
      stuck = advance(stuck, date, wait).session;
    }
    expect(advise({ ...currentBoard(stuck, date), history: [] })).toEqual({ kind: "dead-end", undo: 0 });
  });
});

describe("read-only replay", () => {
  it("reconstructs the same winning frames from undo history and an action log", () => {
    const actions = solveLevel(level)!.actions;
    let standard = newSession();
    let run = challenge();
    for (const action of actions) {
      standard = advance(standard, date, action).session;
      run = advance(run, date, action).session;
    }
    expect(run.actions).toEqual(actions);
    expect(run.history).toEqual([]);
    expect(standard.actions).toBeUndefined();
    const frames = replayHistory(level, standard.state, standard.history);
    expect(frames.slice(1).map(frame => frame.action)).toEqual(actions);
    expect(replayActions(level, run.state, run.actions)).toEqual(frames);
    expect(replayHistory(level, standard.state, standard.history.slice(-2))).toEqual(frames.slice(-3).map(
      (frame, index) => index ? frame : { ...frame, action: null, events: null },
    ));
    expect(transition(run, date, { type: "restart" }).actions).toBeUndefined();
  });

  it("replays every campaign and daily design with identical actions and final board", () => {
    const daily = DAILY_BOARDS.flatMap(board => ([1, 2, 3] as const).map(gear => dailyLevelFor(board.id, gear)!));
    for (const board of [...LEVELS, ...daily]) {
      const solution = solveLevel(board)!;
      const history = [];
      let state = createInitialState(board);
      for (const step of solution.actions) {
        history.push(state);
        state = applyAction(board, state, step).state;
      }
      const replay = replayActions(board, state, solution.actions);
      expect(replay, board.id).toHaveLength(board.par + 1);
      expect(replay.at(-1)!.state.won).toBe(true);
      expect(replayHistory(board, state, history), board.id).toEqual(replay);
    }
  });

  it("keeps a playable board if a legacy, invalid or divergent action log cannot be replayed", () => {
    const session = advance(challenge(), date, right).session;
    for (const actions of [undefined, [null], [{ type: "move", dir: "diagonal" }], [wait], [right, wait]]) {
      const saved = loadSave(JSON.stringify({ ...session, actions, version: SAVE_VERSION }))!;
      expect(saved.state).toEqual(session.state);
      expect(saved.actions).toBeUndefined();
      expect(advance({ ...session, actions: saved.actions }, date, wait).session.actions).toBeUndefined();
    }
  });

  it("persists the campaign and daily logs independently across reload and retry", () => {
    const parked = advance(challenge(), date, right).session;
    const daily = transition(parked, date, { type: "daily", gear: 2 });
    const played = advance(daily, date, wait).session;
    const saved = loadSave(JSON.stringify({ ...played, version: SAVE_VERSION }))!;
    expect(saved.daily?.actions).toEqual([wait]);
    expect(saved.actions).toEqual([right]);
    expect(transition(played, date, { type: "restart" }).daily?.actions).toBeUndefined();
    expect(transition(played, date, { type: "exitDaily" }).actions).toEqual([right]);
  });
});
