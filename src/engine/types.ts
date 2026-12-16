/** DIRILEND core rule types. Pure data — no React, DOM or time dependencies. */

export type Dir = "up" | "right" | "down" | "left";

export const ALL_DIRS: readonly Dir[] = ["up", "right", "down", "left"];

export const DIR_VECTORS: Record<Dir, { dx: number; dy: number }> = {
  up: { dx: 0, dy: -1 },
  right: { dx: 1, dy: 0 },
  down: { dx: 0, dy: 1 },
  left: { dx: -1, dy: 0 },
};

export const DIR_ARROWS: Record<Dir, string> = {
  up: "↑",
  right: "→",
  down: "↓",
  left: "←",
};

export type TrayKind = "H" | "V";

/** H accepts left/right only; V accepts up/down only. */
export function trayAccepts(kind: TrayKind, dir: Dir): boolean {
  return kind === "H" ? dir === "left" || dir === "right" : dir === "up" || dir === "down";
}

export type CellType = "floor" | "void" | "wall" | "exit";

export interface Pos {
  x: number;
  y: number;
}

export interface TraySpec extends Pos {
  id: string;
  kind: TrayKind;
}

export interface LevelData {
  id: string;
  name: string;
  tagline: string;
  width: number;
  height: number;
  /** cells[y][x] */
  cells: CellType[][];
  player: Pos;
  trays: TraySpec[];
  /** These two motors are powered only while both trays hold a key. */
  noWait?: boolean;
  gates?: Array<Pos & { dir: Dir }>;
  linked?: [string, string];
  exit: Pos;
  /** Verified minimum turn count (BFS solver). */
  par: number;
  /** Campaign chapter (1-based). */
  chapter: number;
}

export interface TrayState extends TraySpec {
  key: Dir | null;
}

export interface GameState {
  player: Pos;
  trays: TrayState[];
  turn: number;
  won: boolean;
}

export type Action =
  | { type: "move"; dir: Dir }
  | { type: "lend"; trayId: string; dir: Dir }
  | { type: "recover"; trayId: string }
  | { type: "wait" };

export type TrayAction = Extract<Action, { trayId: string }>;

export type IllegalReason =
  | "already-won"
  | "key-not-held"
  | "out-of-bounds"
  | "wait-disabled"
  | "gate-closed"
  | "wall"
  | "void-no-tray"
  | "no-such-tray"
  | "tray-occupied-key"
  | "tray-empty"
  | "incompatible-key"
  | "out-of-range";

export type BlockReason = "bounds" | "gate" | "wall" | "tray" | "player" | "conflict";

export interface TrayMoveEvent {
  trayId: string;
  from: Pos;
  to: Pos;
}

export interface TrayBlockEvent {
  trayId: string;
  reason: BlockReason;
  /** Cell the tray attempted to enter. */
  target: Pos;
  /** Occupied tray that caused a tray collision, when applicable. */
  blockerTrayId?: string;
}

export interface TurnEvents {
  playerMove: { from: Pos; to: Pos } | null;
  /** True when the player was carried by a moving tray this turn. */
  playerRode: boolean;
  lent: { trayId: string; dir: Dir } | null;
  recovered: { trayId: string; dir: Dir } | null;
  trayMoves: TrayMoveEvent[];
  blocked: TrayBlockEvent[];
}

export interface ActionResult {
  legal: boolean;
  reason: IllegalReason | null;
  /** New state when legal; the untouched input state when illegal. */
  state: GameState;
  events: TurnEvents;
  won: boolean;
}
