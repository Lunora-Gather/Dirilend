import { searchLevel } from "../engine/solver";
import type { Action, GameState, LevelData } from "../engine/types";

export interface Question {
  level: LevelData;
  state: GameState;
  history: GameState[];
}

export type Advice =
  | { kind: "step"; action: Action; remaining: number }
  | { kind: "dead-end"; undo: number }
  | { kind: "unknown" };

/** A suffix of a legal play stays unsolvable after the first irreversible
 * mistake. Only suggest an undo count if we proved a way out from that turn. */
export function advise({ level, state, history }: Question, budget = 65_000): Advice {
  const solve = (start: GameState) => searchLevel(level, { state: start, budget });
  const result = solve(state);
  if (result.status === "solved" && result.actions.length) {
    return { kind: "step", action: result.actions[0], remaining: result.actions.length };
  }
  if (result.status !== "unsolvable") return { kind: "unknown" };
  let lo = 0;
  let hi = history.length;
  while (lo < hi) {
    const mid = Math.floor((lo + hi) / 2);
    const previous = solve(history[mid]);
    if (previous.status === "budget-exceeded") return { kind: "dead-end", undo: 0 };
    if (previous.status === "solved") lo = mid + 1;
    else hi = mid;
  }
  return { kind: "dead-end", undo: lo ? history.length - lo + 1 : 0 };
}
