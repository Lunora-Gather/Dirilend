import { describe, expect, it } from "vitest";
import { applyAction, createInitialState, legalActions } from "../engine/engine";
import { searchLevel } from "../engine/solver";
import { LEVELS } from "../levels";
import { alternateRoom, NO_WAIT, ROOMS, SECRETS } from "../levels/secrets";
import { campaignStats } from "../lib/progress";
import { loadSave, SAVE_VERSION } from "../lib/storage";
import { advise } from "./advice";
import { clueFor, OPENINGS } from "./clues";
import { replayHistory } from "./replay";
import { advance, currentBoard, newSession, transition, type Session } from "./session";
import { forStorage, receive } from "./sync";

const today = "2026-12-13";
const right = { type: "move", dir: "right" } as const;
const wait = { type: "wait" } as const;
const completed = LEVELS.map(l => l.id);
const enter = (s: Session, id: string) => transition(s, today, { type: "secret", id });
const board = (s: Session) => currentBoard(s, today);
const restore = (s: Session) => loadSave(JSON.stringify({ ...s, version: SAVE_VERSION }));

describe("key gates", () => {
  it("blocks walking and riding, checks the motor after lending, allows recovery and exit", () => {
    const level = SECRETS[0];
    const walk = applyAction(level, createInitialState(level), right).state;
    const atDoor = applyAction(level, walk, right).state;
    expect(legalActions(level, atDoor)).not.toContainEqual(right);
    expect(applyAction(level, atDoor, right)).toMatchObject({ legal: false, reason: "gate-closed", state: atDoor });
    const loan = { type: "lend", dir: "right", trayId: "A" } as const;
    const riding = applyAction(level, walk, loan).state;
    const closed = { ...level, gates: [{ x: 3, y: 0, dir: "left" as const }] };
    expect(applyAction(closed, riding, wait).events.blocked[0].reason).toBe("gate");
    const open = applyAction(level, riding, wait).state;
    expect(open.player.x).toBe(3);
    const parked = applyAction(level, open, { type: "recover", trayId: "A" }).state;
    expect(applyAction(level, parked, right).won).toBe(true);
    expect(applyAction({ ...level, gates: [{ x: 2, y: 0, dir: "right" }] }, walk, loan).events.playerRode).toBe(true);
  });

  it.each(ROOMS)("$id requires every gate, changes the optimum and replays exactly", level => {
    const solution = searchLevel(level);
    expect(solution.turns).toBe(level.par);
    expect(searchLevel({ ...level, gates: [] }).turns).toBeLessThan(level.par);
    for (const gate of level.gates!) {
      const sealed = structuredClone(level);
      sealed.cells[gate.y][gate.x] = "wall";
      expect(searchLevel(sealed).status).toBe("unsolvable");
    }
    let s = enter({ ...newSession(), completed }, level.id);
    const original = s;
    for (const action of solution.actions) {
      const { state } = board(s);
      if (level.noWait) {
        expect(action.type).not.toBe("wait");
        expect(legalActions(level, state)).not.toContainEqual(wait);
        expect(advance(s, today, wait).session).toBe(s);
      }
      expect(clueFor(level, state, action)).toBeTruthy();
      s = advance(s, today, action).session;
    }
    const { state, history } = board(s);
    expect(state.won).toBe(true);
    expect(replayHistory(level, state, history)).toHaveLength(level.par + 1);
    expect(s.best[level.id]).toBe(level.par);
    expect(restore(s)?.best[level.id]).toBe(level.par);
    expect(s.state).toBe(original.state);
    expect(campaignStats(s.completed, s.best)).toEqual(campaignStats(completed, {}));
    const rewind = transition(s, today, { type: "retryFrom", turn: level.par - 1 });
    expect(board(rewind).state.turn).toBe(level.par - 1);
    expect(advise(board(rewind))).toMatchObject({ kind: "step", remaining: 1 });
    expect(board(transition(rewind, today, { type: "restart" })).state.turn).toBe(0);
  });

  it("requires a different optimal route in every no-wait variant", () => {
    expect(SECRETS.map(l => l.chapter)).toEqual([1, 2, 3, 4, 5]);
    for (const room of SECRETS) expect(alternateRoom(room).par).toBeGreaterThan(room.par);
    expect(Object.keys(OPENINGS).sort()).toEqual(completed.slice(1).sort());
  });
});

describe("independent saves", () => {
  it("unlocks on chapter completion, including existing saves, without spending campaign retries", () => {
    const s = { ...newSession(), mode: "challenge" as const, challengeRestartsLeft: 1 };
    const chapter = LEVELS.filter(l => l.chapter === 1);
    const last = chapter.at(-1)!;
    const partial = { ...s, completed: chapter.slice(0, -1).map(l => l.id), levelId: last.id, state: createInitialState(last) };
    expect(enter(partial, "s01")).toBe(partial);
    const won = searchLevel(last).actions.reduce<Session>((run, a) => advance(run, today, a).session, partial);
    const unlocked = enter(won, "s01");
    expect(board(unlocked).level.id).toBe("s01");
    expect(enter(unlocked, "s02")).toBe(unlocked);
    expect(board(unlocked).mode).toBe("standard");
    const back = transition(unlocked, today, { type: "select", index: chapter.length });
    expect(board(back).level).toBe(LEVELS[chapter.length]);
    expect(back.mode).toBe("challenge");
    expect(back.challengeRestartsLeft).toBe(won.challengeRestartsLeft);
  });

  it("parks the campaign and daily, isolates variant undo, and drops only a corrupt room", () => {
    const campaign = advance({ ...newSession(), completed }, today, right).session;
    const daily = transition(campaign, today, { type: "daily", gear: 1 });
    const first = advance(enter(daily, "s01"), today, right).session;
    const second = advance(enter(first, NO_WAIT[0].id), today, right).session;
    const undo = transition(second, today, { type: "undo" });
    expect(board(undo).state.turn).toBe(0);
    expect(board(enter(undo, "s01")).state.turn).toBe(1);
    expect(undo.daily).toBe(daily.daily);
    expect(undo.history).toBe(campaign.history);
    const bad = structuredClone(second);
    board(bad).state.player.x = -1;
    expect(restore(bad)?.secretId).toBeUndefined();
    expect(restore(bad)?.secrets?.s01.state.turn).toBe(1);
    expect(restore(bad)?.state.turn).toBe(1);
  });

  it("merges other rooms from a second tab without claiming its active board on settings changes", () => {
    const start = { ...newSession(), completed };
    const a = advance(enter(start, "s01"), today, right).session;
    const b = advance(enter(start, "s02"), today, right).session;
    const next = receive(a, b, today);
    expect(board(next).state).toBe(board(a).state);
    expect(forStorage(next, { ...next, muted: true }, b).secretId).toBe("s02");
    const written = forStorage(next, advance(next, today, right).session, b);
    expect(written.secrets?.s02).toBe(b.secrets?.s02);
    expect(written.secrets?.s01.state.turn).toBe(2);
  });
});
