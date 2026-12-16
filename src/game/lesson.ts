import type { GameState } from "../engine/types";

/** First crossing uses a visual cue only. Text advice is opt-in. */
export function firstCrossing(state: GameState, selected: boolean) {
  if (state.won) return;
  const tray = state.trays[0];
  const x = state.player.x;
  if ((tray.key && Math.abs(tray.x - x) > 1) || (x <= 2 && tray.x >= 4)) return "hint";
  if (tray.key) {
    if (x === 3 && tray.key === "right") return "wait";
    return selected ? "recover" : "tray";
  }
  if (x >= 3 || x < tray.x) return "right";
  if (x === tray.x) return selected ? "lend" : "tray";
  return "left";
}
