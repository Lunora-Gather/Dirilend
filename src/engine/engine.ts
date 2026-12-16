/**
 * DIRILEND deterministic rule engine.
 *
 * Pure functions only: no React, DOM, animation, randomness or real time.
 * Input states are never mutated. The same engine powers live play,
 * next-turn preview, the BFS solver, tests and replays.
 */
import {
  ALL_DIRS,
  DIR_VECTORS,
  trayAccepts,
  type Action,
  type ActionResult,
  type CellType,
  type Dir,
  type GameState,
  type IllegalReason,
  type LevelData,
  type Pos,
  type TrayAction,
  type TrayBlockEvent,
  type TrayMoveEvent,
  type TrayState,
  type TurnEvents,
} from "./types";

export function createInitialState(level: LevelData): GameState {
  return {
    player: { ...level.player },
    trays: level.trays.map((t) => ({ ...t, key: null })),
    turn: 0,
    won: false,
  };
}

/** Player keys are derived: global set minus every tray-held key. */
export function getPlayerKeys(state: GameState): Dir[] {
  return ALL_DIRS.filter(dir => playerHolds(state, dir));
}

export function playerHolds(state: GameState, dir: Dir): boolean {
  return !state.trays.some(tray => tray.key === dir);
}

export function trayAt(state: GameState, x: number, y: number): TrayState | undefined {
  return state.trays.find((t) => t.x === x && t.y === y);
}

export function ridingTray(state: GameState): TrayState | undefined {
  return trayAt(state, state.player.x, state.player.y);
}

export function inBounds(level: LevelData, x: number, y: number): boolean {
  return Number.isInteger(x) && Number.isInteger(y) && x >= 0 && y >= 0 && x < level.width && y < level.height;
}

/** Boundary-safe terrain lookup. Out-of-range coordinates return undefined. */
export function cellAt(level: LevelData, x: number, y: number): CellType | undefined {
  return inBounds(level, x, y) ? level.cells[y][x] : undefined;
}

/** The single victory contract shared by live play and save validation. */
export function isWinningState(level: LevelData, state: GameState): boolean {
  return state.trays.every((tray) => tray.key === null)
    && state.player.x === level.exit.x
    && state.player.y === level.exit.y;
}

/** Lend/recover range: standing on the tray or orthogonally adjacent. */
export function inTrayRange(state: GameState, tray: TrayState): boolean {
  const d = Math.abs(state.player.x - tray.x) + Math.abs(state.player.y - tray.y);
  return d <= 1;
}

export function samePos(a: Pos, b: Pos): boolean {
  return a.x === b.x && a.y === b.y;
}

/** Re-evaluate after the action, before resolving either motor's move. */
export function linkPowered(level: LevelData, state: GameState): boolean {
  return !!level.linked?.every(id => state.trays.some(t => t.id === id && t.key !== null));
}

function emptyEvents(): TurnEvents {
  return {
    playerMove: null,
    playerRode: false,
    lent: null,
    recovered: null,
    trayMoves: [],
    blocked: [],
  };
}

function illegal(state: GameState, reason: IllegalReason): ActionResult {
  return { legal: false, reason, state, events: emptyEvents(), won: state.won };
}

/** Gates check entry only. A rider can recover on a threshold and leave it. */
function gateClosed(level: LevelData, state: GameState, x: number, y: number) {
  return level.gates?.some(g => g.x === x && g.y === y && playerHolds(state, g.dir));
}

function moveTarget(level: LevelData, state: GameState, dir: Dir): Pos | IllegalReason {
  const { dx, dy } = DIR_VECTORS[dir];
  const x = state.player.x + dx;
  const y = state.player.y + dy;
  const cell = cellAt(level, x, y);
  if (!cell) return "out-of-bounds";
  if (cell === "wall") return "wall";
  if (gateClosed(level, state, x, y)) return "gate-closed";
  if (cell === "void" && !trayAt(state, x, y)) return "void-no-tray";
  return { x, y };
}

/** The tray panel and search enumerate the same options, in keyboard order. */
export function trayActions(state: GameState, tray: TrayState, keys = getPlayerKeys(state)): TrayAction[] {
  if (state.won || !inTrayRange(state, tray)) return [];
  if (tray.key !== null) return [{ type: "recover", trayId: tray.id }];
  return keys.filter(dir => trayAccepts(tray.kind, dir))
    .map(dir => ({ type: "lend", trayId: tray.id, dir }));
}

export function legalActions(level: LevelData, state: GameState): Action[] {
  if (state.won) return [];
  const actions: Action[] = level.noWait ? [] : [{ type: "wait" }];
  const keys = getPlayerKeys(state);
  for (const dir of keys) {
    if (typeof moveTarget(level, state, dir) !== "string") actions.push({ type: "move", dir });
  }
  for (const tray of state.trays) actions.push(...trayActions(state, tray, keys));
  return actions;
}

/**
 * Apply one player action and resolve the machine phase.
 *
 * Resolution order (strict):
 *  1. Caller snapshots state for undo.
 *  2. Execute player move / lend / recover / wait.
 *  3. Determine whether the player is riding a tray (post-action position).
 *  4. Snapshot all positions; compute intents of every key-holding tray.
 *  5. Resolve collisions against the snapshot (no sequential mutation):
 *     - no walls / out of bounds;
 *     - no cell occupied by another tray at phase start;
 *     - no cell occupied by a standalone player at phase start;
 *     - two trays targeting the same empty cell both stop;
 *     - no swaps and no entering a cell vacated this same turn
 *       (both fall out of the snapshot-occupancy rule).
 *  6. Commit all legal tray moves simultaneously.
 *  7. A riding player follows their tray.
 *  8. Check victory.
 */
export function applyAction(level: LevelData, state: GameState, action: Action): ActionResult {
  if (state.won) return illegal(state, "already-won");

  // Working copy — the input state is never touched.
  const player: Pos = { ...state.player };
  const trays: TrayState[] = state.trays.map((t) => ({ ...t }));
  const events = emptyEvents();
  const next: GameState = { player, trays, turn: state.turn + 1, won: false };

  const findTray = (id: string) => trays.find((t) => t.id === id);

  // ---- Step 2: player action -------------------------------------------
  switch (action.type) {
    case "move": {
      if (!playerHolds(state, action.dir)) return illegal(state, "key-not-held");
      const target = moveTarget(level, state, action.dir);
      if (typeof target === "string") return illegal(state, target);
      events.playerMove = { from: { ...player }, to: target };
      player.x = target.x;
      player.y = target.y;
      break;
    }
    case "lend": {
      const tray = findTray(action.trayId);
      if (!tray) return illegal(state, "no-such-tray");
      if (tray.key !== null) return illegal(state, "tray-occupied-key");
      if (!trayAccepts(tray.kind, action.dir)) return illegal(state, "incompatible-key");
      if (!playerHolds(state, action.dir)) return illegal(state, "key-not-held");
      if (!inTrayRange(state, tray)) return illegal(state, "out-of-range");
      tray.key = action.dir;
      events.lent = { trayId: tray.id, dir: action.dir };
      break;
    }
    case "recover": {
      const tray = findTray(action.trayId);
      if (!tray) return illegal(state, "no-such-tray");
      if (tray.key === null) return illegal(state, "tray-empty");
      if (!inTrayRange(state, tray)) return illegal(state, "out-of-range");
      events.recovered = { trayId: tray.id, dir: tray.key };
      tray.key = null; // This tray stops this turn; others still run.
      break;
    }
    case "wait":
      if (level.noWait) return illegal(state, "wait-disabled");
      break;
  }

  // ---- Steps 3–4: riding check + phase-start snapshot -------------------
  const ridden = trays.find((t) => t.x === player.x && t.y === player.y);
  // The untouched input is already the tray position snapshot.
  const playerStandalone = !ridden;

  interface Intent {
    tray: TrayState;
    target: Pos;
  }
  const intents: Intent[] = [];
  const blocked: TrayBlockEvent[] = [];
  const paused = level.linked && !linkPowered(level, next) ? level.linked : undefined;

  for (const tray of trays) {
    if (tray.key === null || paused?.includes(tray.id)) continue;
    const v = DIR_VECTORS[tray.key];
    const target = { x: tray.x + v.dx, y: tray.y + v.dy };
    if (!inBounds(level, target.x, target.y)) {
      blocked.push({ trayId: tray.id, reason: "bounds", target });
      continue;
    }
    if (level.cells[target.y][target.x] === "wall") {
      blocked.push({ trayId: tray.id, reason: "wall", target });
      continue;
    }
    if (gateClosed(level, next, target.x, target.y)) {
      blocked.push({ trayId: tray.id, reason: "gate", target });
      continue;
    }
    const blocker = trayAt(state, target.x, target.y);
    if (blocker) {
      blocked.push({ trayId: tray.id, reason: "tray", target, blockerTrayId: blocker.id });
      continue;
    }
    if (playerStandalone && player.x === target.x && player.y === target.y) {
      blocked.push({ trayId: tray.id, reason: "player", target });
      continue;
    }
    intents.push({ tray, target });
  }

  // ---- Step 5: simultaneous-target conflicts ----------------------------
  // Four unique keys bound the phase to four intents. Compare their targets
  // directly, avoiding a map and string keys for every solver expansion.
  const moves: TrayMoveEvent[] = [];
  for (const i of intents) {
    if (intents.some(other => other !== i && samePos(other.target, i.target))) {
      blocked.push({ trayId: i.tray.id, reason: "conflict", target: i.target });
      continue;
    }
    moves.push({ trayId: i.tray.id, from: { x: i.tray.x, y: i.tray.y }, to: i.target });
  }

  // ---- Steps 6–7: commit simultaneously, rider follows ------------------
  for (const m of moves) {
    const tray = trays.find((t) => t.id === m.trayId)!;
    tray.x = m.to.x;
    tray.y = m.to.y;
    if (ridden && ridden.id === m.trayId) {
      player.x = m.to.x;
      player.y = m.to.y;
      events.playerRode = true;
    }
  }
  events.trayMoves = moves;
  events.blocked = blocked;

  // ---- Step 8: victory ---------------------------------------------------
  next.won = isWinningState(level, next);

  return { legal: true, reason: null, state: next, events, won: next.won };
}

/** Compact deterministic key for solver / replay hashing. */
export function stateKey(state: GameState): string {
  const trays = state.trays
    .map((t) => `${t.id}:${t.x},${t.y},${t.key ?? "-"}`)
    .join("|");
  return `${state.player.x},${state.player.y}#${trays}`;
}
