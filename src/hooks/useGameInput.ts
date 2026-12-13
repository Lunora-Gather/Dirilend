import { useEffect, useEffectEvent } from "react";
import { inTrayRange } from "../engine/engine";
import { ALL_DIRS, type Action, type Dir } from "../engine/types";
import { useI18n } from "../lib/i18n";
import type { Game } from "./useGame";

const directions: Record<string, Dir> = {
  arrowup: "up", arrowright: "right", arrowdown: "down", arrowleft: "left",
  w: "up", d: "right", s: "down", a: "left",
};

interface Input {
  game: Game;
  selectedTrayId: string | null;
  modalOpen: boolean;
  selectTray(id: string): void;
  dispatch(action: Action): void;
  echo(id: string): void;
  attemptRestart(): void;
  hint(): void;
  escape(): void;
}

/** One listener per mount. Read the latest board and modal at event time. */
export function useGameInput(input: Input) {
  const { t } = useI18n();
  const handleKey = useEffectEvent((event: KeyboardEvent) => {
    if (event.defaultPrevented || event.repeat || event.isComposing) return;
    const { game, modalOpen, selectedTrayId, dispatch, echo } = input;
    const key = event.key.toLowerCase();
    if (key === "escape") return input.escape();
    if (modalOpen) return;
    const target = event.target instanceof Element ? event.target : null;
    if (target?.closest('input, select, textarea, [contenteditable="true"]')) return;
    if (key === " " && target?.closest('button, a, [role="button"], [role="switch"]')) return;
    if (event.altKey || ((event.ctrlKey || event.metaKey) && (key !== "z" || event.shiftKey))) return;

    if (key === "z" || key === "r") {
      event.preventDefault();
      echo(key === "z" ? "undo" : "restart");
      if (key === "z") game.undo();
      else input.attemptRestart();
      return;
    }
    const { state } = game;
    if (state.won || game.lost) return;
    if (key === "h" && game.mode === "standard") {
      event.preventDefault();
      input.hint();
      return;
    }
    if (key === "q" || key === "e") {
      event.preventDefault();
      const trays = state.trays.filter(tray => inTrayRange(state, tray));
      if (!trays.length) {
        game.notify({ text: t("身旁没有可操作的托盘"), kind: "info" });
        return;
      }
      const index = trays.findIndex(tray => tray.id === selectedTrayId);
      const step = key === "q" ? -1 : 1;
      const next = index < 0 ? (step === 1 ? 0 : trays.length - 1) : (index + step + trays.length) % trays.length;
      input.selectTray(trays[next].id);
      return;
    }
    const lend = ALL_DIRS[Number(key) - 1];
    if (lend || key === "0" || key === "x") {
      event.preventDefault();
      if (!selectedTrayId) {
        game.notify({ text: t("请先选择托盘"), kind: "info" });
        return;
      }
      dispatch(lend ? { type: "lend", trayId: selectedTrayId, dir: lend } : { type: "recover", trayId: selectedTrayId });
      return;
    }
    const dir = directions[key];
    if (dir || key === " ") {
      event.preventDefault();
      echo(dir ? `dpad-${dir}` : "dpad-wait");
      dispatch(dir ? { type: "move", dir } : { type: "wait" });
    }
  });

  useEffect(() => {
    // Release pointer focus so Space waits. Keyboard and modal focus stay native.
    const release = (event: PointerEvent) => {
      const button = event.target instanceof Element ? event.target.closest("button") : null;
      if (button && button === document.activeElement && !button.closest('[role="dialog"]')) button.blur();
    };
    const onKey = (event: KeyboardEvent) => handleKey(event);
    window.addEventListener("pointerup", release);
    window.addEventListener("keydown", onKey);
    return () => {
      window.removeEventListener("pointerup", release);
      window.removeEventListener("keydown", onKey);
    };
  }, []);
}
