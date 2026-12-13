import { describe, expect, it } from "vitest";
import { solveLevel } from "../engine/solver";
import { LEVELS } from "../levels";
import { advance, currentBoard, newSession, resume, transition } from "./session";
import { forStorage, receive } from "./sync";

const date = "2026-12-13";
const wait = { type: "wait" } as const;

describe("session without a browser", () => {
  it("commits wins and records in one immutable step", () => {
    const start = transition(newSession(), date, { type: "mode", mode: "challenge" });
    let session = start;
    const solution = solveLevel(LEVELS[0])!;
    for (const action of solution.actions) session = advance(session, date, action).session;
    expect(start).toEqual({ ...newSession(), mode: "challenge" });
    expect(session).toMatchObject({
      completed: ["l01"], best: { l01: solution.turns }, challengeCompleted: ["l01"], history: [],
    });
    expect(advance(session, date, wait).session).toBe(session);
    expect(resume(session, date).levelId).toBe("l05");
  });

  it("freezes an exhausted run and never charges the parked campaign for daily restarts", () => {
    let campaign = transition(newSession(), date, { type: "mode", mode: "challenge" });
    campaign = advance(campaign, date, wait).session;
    campaign = transition(campaign, date, { type: "restart" });
    let game = transition(campaign, date, { type: "daily", gear: 3 });
    const { cap } = currentBoard(game, date);
    for (let i = 0; i < cap; i++) game = advance(game, date, wait).session;
    expect(currentBoard(game, date).lost).toBe(true);
    expect(advance(game, date, wait).session).toBe(game);
    expect(transition(game, date, { type: "undo" })).toBe(game);
    const retry = transition(game, date, { type: "daily", gear: 1 });
    expect(retry.daily).toMatchObject({ gear: 3, state: { turn: 0 }, history: [] });
    expect(retry.state).toBe(campaign.state);
    expect(retry.challengeRestartsLeft).toBe(2);
    expect(resume(retry, "2026-12-14").dailyActive).toBe(false);
  });

  it("keeps the active local board but saves changes only to the touched slice", () => {
    const campaign = advance(newSession(), date, wait).session;
    const active = transition(campaign, date, { type: "daily", gear: 2 });
    const remote = advance(campaign, date, wait).session;
    const local = receive(active, remote, date);
    expect(local.state).toBe(campaign.state);
    const next = advance(local, date, wait).session;
    const saved = forStorage(local, next, remote);
    expect(saved.state).toBe(remote.state);
    expect(saved.daily?.state.turn).toBe(1);
    const incoming = receive(remote, saved, date);
    expect(incoming.dailyActive).toBe(false);
    const later = advance(incoming, date, wait).session;
    expect(forStorage(incoming, later, saved).daily).toBe(saved.daily);
  });
});

it("branches a standard win at the chosen turn without losing medals or prior undo", () => {
  const solved = solveLevel(LEVELS[0])!;
  let session = newSession();
  for (const action of solved.actions) session = advance(session, date, action).session;
  const fork = { type: "retryFrom", turn: 3 } as const;
  const next = transition(session, date, fork);
  expect(next.state).toEqual(session.history[3]);
  expect(next.history).toEqual(session.history.slice(0, 3));
  expect(next.best).toEqual({ l01: 6 });
  expect(next.completed).toEqual(["l01"]);
  expect(transition(next, date, { type: "undo" }).state.turn).toBe(2);
  for (const guarded of [next, { ...session, mode: "challenge" as const },
    transition(session, date, { type: "daily", gear: 1 })]) {
    expect(transition(guarded, date, fork)).toBe(guarded);
  }
  expect(transition(session, date, { type: "retryFrom", turn: -1 })).toBe(session);
});
