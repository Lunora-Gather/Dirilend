import { DIR_ARROWS, type Action, type GameState } from "../engine/types";
import type { Advice } from "../game/advice";
import type { useI18n } from "../lib/i18n";

type Translate = ReturnType<typeof useI18n>["tf"];

export function describeAction(action: Action, tf: Translate) {
  switch (action.type) {
    case "move": return tf("移动 {arrow}", { arrow: DIR_ARROWS[action.dir] });
    case "lend": return tf("借出 {arrow} 给 {id}", { id: action.trayId, arrow: DIR_ARROWS[action.dir] });
    case "recover": return tf("收回 {id} 的键", { id: action.trayId });
    case "wait": return tf("等待一回合", {});
  }
}

export function adviceText(advice: Advice | { kind: "loading" } | null, tf: Translate) {
  if (!advice) return null;
  switch (advice.kind) {
    case "loading": return tf("正在推演下一步…", {});
    case "unknown": return tf("暂时找不到提示，可以撤销后再试。", {});
    case "dead-end": return advice.undo
      ? tf("当前局面无解", {})
      : tf("当前局面无解。请撤销或重新开始。", {});
    case "step": return tf("{action} · 还需 {n} 步", {
      action: describeAction(advice.action, tf), n: advice.remaining,
    });
  }
}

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
