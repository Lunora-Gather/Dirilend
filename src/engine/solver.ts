/**
 * BFS solver — shares the exact rule engine with live play.
 * Used to verify level solvability and minimum turn counts (par).
 * In the game it runs only inside the on-demand standard mode hint worker.
 */
import { applyAction, createInitialState, legalActions, stateKey } from "./engine";
import type { Action, GameState, LevelData } from "./types";

export interface SolveResult {
  turns: number;
  actions: Action[];
}

export type SearchStatus = "solved" | "unsolvable" | "budget-exceeded";

export interface SearchOptions {
  /** Cap on keys lent simultaneously; states above are pruned. */
  maxLentKeys?: number;
  /** Prune turns where two or more trays actually move together. */
  forbidMultiTrayMove?: boolean;
  /** Start from a custom state instead of the level's initial state. */
  state?: GameState;
  /** Max states explored before reporting budget-exceeded (never "unsolvable"). */
  budget?: number;
  /** Break ties between shortest paths without changing legal/replay order. */
  preferFirst?: Action["type"];
  /** Finish the first winning layer and count all shortest action sequences. */
  countAll?: boolean;
}

export interface SearchResult {
  status: SearchStatus;
  /** Shortest turn count when solved. */
  turns: number | null;
  actions: Action[];
  states: number;
  shortestSolutions?: number;
}

interface Node {
  state: GameState;
  via?: { parent: Node; action: Action };
  ways: number;
}

function pathTo(node: Node, last: Action): Action[] {
  const path = [last];
  while (node.via) {
    path.push(node.via.action);
    node = node.via.parent;
  }
  return path.reverse();
}

/** Each layer contains one node per board. Equal-depth arrivals share one
 * representative path but contribute all their prefixes before expansion. */
export function searchLevel(level: LevelData, opts: SearchOptions = {}): SearchResult {
  const start = opts.state ?? createInitialState(level);
  const budget = opts.budget ?? 600_000;
  const visited = new Set<string>();
  let layer = new Map<string, Node>([[stateKey(start), { state: start, ways: 1 }]]);
  if (start.won) return { status: "solved", turns: 0, actions: [], states: 1, shortestSolutions: 1 };

  while (layer.size) {
    for (const key of layer.keys()) visited.add(key);
    const next = new Map<string, Node>();
    let path: Action[] | undefined;
    let count = 0;
    for (const node of layer.values()) {
      const actions = legalActions(level, node.state);
      if (node.state === start && opts.preferFirst) {
        actions.sort((a, b) => Number(b.type === opts.preferFirst) - Number(a.type === opts.preferFirst));
      }
      for (const action of actions) {
        const result = applyAction(level, node.state, action);
        if (!result.legal) continue;
        if (opts.forbidMultiTrayMove && result.events.trayMoves.length > 1) continue;
        if (opts.maxLentKeys !== undefined &&
            result.state.trays.filter(t => t.key !== null).length > opts.maxLentKeys) continue;
        if (result.won) {
          path ??= pathTo(node, action);
          if (!opts.countAll) return { status: "solved", turns: path.length, actions: path, states: visited.size + next.size };
          count += node.ways;
          if (!Number.isSafeInteger(count)) throw new RangeError("shortest solution count exceeds safe integer range");
          continue;
        }
        if (path) continue;
        const key = stateKey(result.state);
        if (visited.has(key)) continue;
        const prior = next.get(key);
        if (prior) {
          if (opts.countAll) prior.ways += node.ways;
          continue;
        }
        if (visited.size + next.size >= budget) {
          return { status: "budget-exceeded", turns: null, actions: [], states: visited.size + next.size + 1 };
        }
        next.set(key, { state: result.state, via: { parent: node, action }, ways: node.ways });
      }
    }
    if (path) return { status: "solved", turns: path.length, actions: path, states: visited.size + next.size, shortestSolutions: count };
    layer = next;
  }
  return { status: "unsolvable", turns: null, actions: [], states: visited.size };
}

export function solveLevel(level: LevelData, maxStates = 2_000_000): SolveResult | null {
  const result = searchLevel(level, { budget: maxStates });
  return result.turns === null ? null : { turns: result.turns, actions: result.actions };
}
