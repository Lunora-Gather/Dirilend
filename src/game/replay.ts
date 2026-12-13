import { applyAction, createInitialState, legalActions, stateKey } from "../engine/engine";
import type { Action, GameState, LevelData, TurnEvents } from "../engine/types";

export interface Frame {
  state: GameState;
  action: Action | null;
  events: TurnEvents | null;
}

/** Compact action log for no-undo games. Ignore old or malformed logs without
 * sacrificing the actual board. Never execute an untrusted action directly. */
export function replayActions(level: LevelData, end: GameState, actions: unknown): Frame[] {
  if (!Array.isArray(actions) || actions.length !== end.turn || actions.length > 100) return [];
  const start = createInitialState(level);
  const frames: Frame[] = [{ state: start, action: null, events: null }];
  let state = start;
  for (const raw of actions) {
    const action = legalActions(level, state).find(candidate =>
      candidate.type === raw?.type &&
      (!("dir" in candidate) || candidate.dir === raw.dir) &&
      (!("trayId" in candidate) || candidate.trayId === raw.trayId));
    if (!action) return [];
    const result = applyAction(level, state, action);
    if (!result.legal) return [];
    state = result.state;
    frames.push({ state, action, events: result.events });
  }
  return stateKey(state) === stateKey(end) ? frames : [];
}

/** Infer each step of a standard run from its undo chain. Only accept
 * transitions reproduced by the same engine that governs live play. */
export function replayHistory(level: LevelData, end: GameState, history: GameState[]): Frame[] {
  if (!history.length) return [];
  const frames: Frame[] = [{ state: history[0], action: null, events: null }];
  for (let i = 0; i < history.length; i++) {
    const state = history[i];
    const next = history[i + 1] ?? end;
    if (next.turn !== state.turn + 1) return [];
    const target = stateKey(next);
    let found = false;
    for (const action of legalActions(level, state)) {
      const result = applyAction(level, state, action);
      if (result.legal && stateKey(result.state) === target) {
        frames.push({ state: next, action, events: result.events });
        found = true;
        break;
      }
    }
    if (!found) return [];
  }
  return frames;
}
