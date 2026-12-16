import { DIR_ARROWS, type Action } from "../engine/types";
import type { AdviceState } from "../hooks/useAdvice";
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

export function adviceText(advice: AdviceState | null, tf: Translate) {
  if (!advice) return null;
  switch (advice.kind) {
    case "clue": return tf(advice.text, {});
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
