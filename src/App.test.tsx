// @vitest-environment happy-dom
/** End-to-end UI flows in a real DOM: challenge loss, undo rules, daily win,
 *  rules manual, campaign completion. Engine correctness is covered elsewhere. */
import { act, cleanup, fireEvent, render, screen, within } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import App from "./App";
import { createInitialState, applyAction } from "./engine/engine";
import { solveLevel } from "./engine/solver";
import { DIR_ARROWS, type Action, type GameState, type LevelData } from "./engine/types";
import { LEVELS } from "./levels";
import { dailyBaseById, dailyLevelFor } from "./levels/dailyDesigns";
import { challengeCap, dailyCap, dailyLevelId, todayKey } from "./lib/progress";
import { SAVE_KEY, SAVE_VERSION, writeSave, type SaveData } from "./lib/storage";

function baseSave(over: Partial<SaveData> = {}): SaveData {
  return {
    version: SAVE_VERSION,
    levelId: LEVELS[0].id,
    state: createInitialState(LEVELS[0]),
    history: [],
    completed: [],
    best: {},
    muted: true,
    reduceMotion: true,
    theme: "dark",
    hintsSeen: ["lend", "ride", "blocked", "void", "exit-keys"],
    mode: "standard",
    challengeCompleted: [],
    challengeRestartsLeft: 3,
    daily: null,
    dailyDone: [],
    language: "zh-CN",
    ...over,
  };
}

const press = (key: string) => fireEvent.keyDown(window, { key });
const waitTurns = (n: number) => {
  for (let i = 0; i < n; i++) press(" ");
};

/** Prepend n waits to a state, then replay a prefix of a solver solution. */
function marched(level: LevelData, waits: number, actions: Action[] = []): GameState {
  let state = createInitialState(level);
  for (let i = 0; i < waits; i++) state = applyAction(level, state, { type: "wait" }).state;
  for (const a of actions) state = applyAction(level, state, a).state;
  return state;
}

/** Drive one engine action through the UI (tray options, arrows or wait). */
function playAction(level: LevelData, state: GameState, last: Action) {
  if (last.type === "recover" || last.type === "lend") {
    const traySpec = level.trays.find((t) => t.id === last.trayId)!;
    const prefix = traySpec.kind === "V" ? "纵向托盘" : "横向托盘";
    fireEvent.click(document.querySelector(`[aria-label^="${prefix} ${last.trayId}"]`)!);
    const label =
      last.type === "recover"
        ? new RegExp(`收回 ${DIR_ARROWS[state.trays.find((t) => t.id === last.trayId)!.key!]}`)
        : new RegExp(`借出 ${DIR_ARROWS[last.dir]}`);
    fireEvent.click(screen.getByRole("button", { name: label }));
  } else if (last.type === "move") {
    press({ up: "ArrowUp", right: "ArrowRight", down: "ArrowDown", left: "ArrowLeft" }[last.dir]);
  } else {
    press(" ");
  }
}

beforeEach(() => localStorage.clear());
afterEach(() => {
  cleanup();
  vi.useRealTimers();
});

describe("challenge mode", () => {
  const restartBtn = () => screen.getByRole("button", { name: /重来 \d\/3/ });

  it("shows the cap, blocks undo, and fails the moment the cap is used up", () => {
    render(<App />);
    fireEvent.click(screen.getByRole("button", { name: "挑战" }));
    expect(document.querySelector(".hintbar")).toBeNull();
    expect(document.querySelector(".turnchip-cap")?.textContent).toBe("/ 8");

    waitTurns(1);
    press("z");
    expect(screen.getByText(/挑战模式不能撤销/)).toBeTruthy();
    expect(document.querySelector(".turnchip-num")?.textContent).toBe("1");

    waitTurns(6); // turn 7 < cap: still playable
    expect(document.querySelector(".turnchip-num")?.textContent).toBe("7");
    expect(screen.queryByRole("dialog", { name: "回合耗尽" })).toBeNull();

    waitTurns(1); // turn 8 === cap without a win → instant loss
    const lose = screen.getByRole("dialog", { name: "回合耗尽" });
    expect(within(lose).getAllByText("8").length).toBeGreaterThanOrEqual(2);
    expect(document.querySelector(".turnchip-num")?.textContent).toBe("8");
    expect(screen.queryByRole("dialog", { name: "通关" })).toBeNull();

    // the loss freezes the board: further input changes nothing
    waitTurns(2);
    expect(document.querySelector(".turnchip-num")?.textContent).toBe("8");

    fireEvent.click(within(lose).getByRole("button", { name: /重新开始/ }));
    expect(screen.queryByRole("dialog", { name: "回合耗尽" })).toBeNull();
    expect(document.querySelector(".turnchip-num")?.textContent).toBe("0");
    expect(restartBtn().textContent).toContain("2/3");
  });

  it("allows a win exactly on the cap turn", () => {
    const level = LEVELS[0];
    const sol = solveLevel(level)!;
    const pre = marched(level, 2, sol.actions.slice(0, -1));
    expect(pre.turn).toBe(7);
    writeSave(baseSave({ mode: "challenge", state: pre }));
    render(<App />);
    playAction(level, pre, sol.actions[sol.actions.length - 1]);
    const win = screen.getByRole("dialog", { name: "通关" });
    expect(within(win).getAllByText("8").length).toBeGreaterThan(0); // finished on turn 8 = cap
    expect(screen.queryByRole("dialog", { name: "回合耗尽" })).toBeNull();
  });

  it("fails before a cap + 1 win could be scored", () => {
    const level = LEVELS[0];
    const sol = solveLevel(level)!;
    // Three wasted turns would let the six-turn solution land on turn 9 = cap + 1.
    const pre = marched(level, 3, sol.actions.slice(0, -1));
    expect(pre.turn).toBe(8);
    expect(pre.won).toBe(false);
    writeSave(baseSave({ mode: "challenge", state: pre }));
    render(<App />);
    const lose = screen.getByRole("dialog", { name: "回合耗尽" });
    expect(within(lose).getAllByText("8").length).toBeGreaterThanOrEqual(2);
    // The finishing recover is unreachable: input is rejected and the board is frozen.
    press("q");
    press("0");
    expect(screen.queryByRole("dialog", { name: "通关" })).toBeNull();
    expect(document.querySelector(".turnchip-num")?.textContent).toBe("8");
  });

  it("allows three restarts, then ends the challenge attempt", () => {
    render(<App />);
    fireEvent.click(screen.getByRole("button", { name: "挑战" }));
    expect(restartBtn().textContent).toContain("3/3");

    waitTurns(1);
    fireEvent.click(restartBtn());
    expect(restartBtn().textContent).toContain("2/3");
    expect(document.querySelector(".turnchip-num")?.textContent).toBe("0");

    waitTurns(1);
    fireEvent.click(restartBtn());
    waitTurns(1);
    fireEvent.click(restartBtn());
    expect(restartBtn().textContent).toContain("0/3");

    waitTurns(1);
    fireEvent.click(restartBtn());
    const over = screen.getByRole("dialog", { name: "挑战结束" });
    expect(within(over).getByText(/重来次数已用尽/)).toBeTruthy();

    fireEvent.click(within(over).getByRole("button", { name: /重新挑战/ }));
    expect(screen.queryByRole("dialog", { name: "挑战结束" })).toBeNull();
    expect(document.querySelector(".turnchip-num")?.textContent).toBe("0");
    expect(restartBtn().textContent).toContain("3/3");
  });

  it("does not refill restarts at turn zero or after reload", () => {
    const view = render(<App />);
    fireEvent.click(screen.getByRole("button", { name: "挑战" }));
    waitTurns(1);
    fireEvent.click(restartBtn());
    expect(restartBtn().textContent).toContain("2/3");

    press("r");
    expect(restartBtn().textContent).toContain("2/3");
    waitTurns(1);
    fireEvent.click(restartBtn());
    expect(restartBtn().textContent).toContain("1/3");
    expect(JSON.parse(localStorage.getItem("dirilend.save")!).challengeRestartsLeft).toBe(1);

    view.unmount();
    render(<App />);
    expect(restartBtn().textContent).toContain("1/3");
    press("r");
    expect(restartBtn().textContent).toContain("1/3");
  });

  it("keeps the campaign restart quota after entering and leaving a daily challenge", () => {
    render(<App />);
    fireEvent.click(screen.getByRole("button", { name: "挑战" }));
    waitTurns(1);
    fireEvent.click(restartBtn());
    expect(restartBtn().textContent).toContain("2/3");

    fireEvent.click(screen.getByRole("button", { name: /每日挑战/ }));
    const modal = screen.getByRole("dialog", { name: "每日挑战" });
    fireEvent.click(within(modal).getByRole("button", { name: "开始挑战" }));
    expect(screen.getByRole("button", { name: /返回战役/ })).toBeTruthy();
    fireEvent.click(screen.getByRole("button", { name: /返回战役/ }));

    expect(restartBtn().textContent).toContain("2/3");
    expect(JSON.parse(localStorage.getItem("dirilend.save")!).challengeRestartsLeft).toBe(2);
  });

  it("ends the run when the cap is reached with no restarts left", () => {
    render(<App />);
    fireEvent.click(screen.getByRole("button", { name: "挑战" }));
    for (let i = 0; i < 3; i++) {
      waitTurns(1);
      fireEvent.click(restartBtn());
    }
    expect(restartBtn().textContent).toContain("0/3");
    waitTurns(8); // turn 8 === cap without a win
    const over = screen.getByRole("dialog", { name: "挑战结束" });
    expect(within(over).getByText("剩余重来").closest(".win-stat")?.querySelector(".win-num")?.textContent).toBe("0");
    expect(within(over).getByRole("button", { name: /重新挑战/ })).toBeTruthy();
  });

  it("wins the tight-cap attempt and records challenge completion", () => {
    render(<App />);
    fireEvent.click(screen.getByRole("button", { name: "挑战" }));
    press("ArrowRight");
    press("ArrowRight");
    press("q");
    press("2"); // lend → to the horizontal tray
    waitTurns(1);
    press("q");
    press("0"); // recover it
    press("ArrowRight");
    const win = screen.getByRole("dialog", { name: "通关" });
    expect(within(win).getAllByText(String(LEVELS[0].par)).length).toBeGreaterThan(0);
    expect(JSON.parse(localStorage.getItem("dirilend.save")!).challengeCompleted).toContain(LEVELS[0].id);
  });

  it("confirms before a mode switch discards an in-progress board", () => {
    render(<App />);
    waitTurns(1);
    fireEvent.click(screen.getByRole("button", { name: "挑战" }));
    const confirm = screen.getByRole("dialog", { name: "切换模式确认" });
    expect(document.querySelector(".turnchip-num")?.textContent).toBe("1");

    fireEvent.click(within(confirm).getByRole("button", { name: "取消" }));
    expect(screen.queryByRole("dialog", { name: "切换模式确认" })).toBeNull();
    expect(document.querySelector(".turnchip-num")?.textContent).toBe("1");
    expect(document.querySelector(".turnchip-cap")).toBeNull();

    fireEvent.click(screen.getByRole("button", { name: "挑战" }));
    fireEvent.click(
      within(screen.getByRole("dialog", { name: "切换模式确认" })).getByRole("button", { name: /确认切换/ }),
    );
    expect(document.querySelector(".turnchip-num")?.textContent).toBe("0");
    expect(document.querySelector(".turnchip-cap")?.textContent).toBe("/ 8");
  });

  it("records challenge completion and restores standard undo", () => {
    render(<App />);
    fireEvent.click(screen.getByRole("button", { name: "挑战" }));
    waitTurns(1);
    fireEvent.click(screen.getByRole("button", { name: "标准" }));
    fireEvent.click(
      within(screen.getByRole("dialog", { name: "切换模式确认" })).getByRole("button", { name: /确认切换/ }),
    );
    expect(document.querySelector(".turnchip-num")?.textContent).toBe("0");
    waitTurns(2);
    press("z");
    expect(document.querySelector(".turnchip-num")?.textContent).toBe("1");
  });
});

describe("daily challenge", () => {
  it("wins, records the day, and offers a campaign return instead of a next level", () => {
    const today = todayKey();
    const base = dailyBaseById(dailyLevelId(today))!;
    const design = dailyLevelFor(base.id, 2)!;
    // Penultimate solver state: one legal action away from a par win.
    const sol = solveLevel(design)!;
    const state = marched(design, 0, sol.actions.slice(0, -1));
    const last = sol.actions[sol.actions.length - 1];
    writeSave(baseSave({ daily: { date: today, levelId: base.id, gear: 2, state, history: [] } }));
    render(<App />);

    expect(screen.getByText(new RegExp(`每日挑战 · ${today}`))).toBeTruthy();
    expect(document.querySelector(".turnchip-cap")?.textContent).toBe(`/ ${design.par + 4}`);
    expect(screen.getByRole("button", { name: /返回战役/ })).toBeTruthy();

    playAction(design, state, last);

    const win = screen.getByRole("dialog", { name: "通关" });
    expect(within(win).getByText("每日挑战达成")).toBeTruthy();
    expect(within(win).getAllByText(String(design.par)).length).toBeGreaterThan(0);
    // Daily ids are d1–d16, so the campaign best table must not be shown as a record.
    expect(within(win).queryByText(/本地最佳/)).toBeNull();
    expect(within(win).getByText("本次档位")).toBeTruthy();
    expect(within(win).queryByRole("button", { name: /下一关/ })).toBeNull();
    expect(within(win).queryByRole("button", { name: /返回选关/ })).toBeNull();

    const saved = JSON.parse(localStorage.getItem("dirilend.save")!);
    expect(saved.dailyDone).toContain(today);

    // 返回战役 leaves the daily slice without touching campaign progress.
    fireEvent.click(within(win).getByRole("button", { name: /返回战役/ }));
    expect(screen.queryByRole("dialog", { name: "通关" })).toBeNull();
    expect(screen.queryByRole("button", { name: /返回战役/ })).toBeNull();
    expect(JSON.parse(localStorage.getItem("dirilend.save")!).completed).toEqual([]);
  });

  it("keeps 留在棋盘 available after a daily win", () => {
    const today = todayKey();
    const base = dailyBaseById(dailyLevelId(today))!;
    const design = dailyLevelFor(base.id, 2)!;
    const sol = solveLevel(design)!;
    const state = marched(design, 0, sol.actions.slice(0, -1));
    writeSave(baseSave({ daily: { date: today, levelId: base.id, gear: 2, state, history: [] } }));
    render(<App />);
    playAction(design, state, sol.actions[sol.actions.length - 1]);
    fireEvent.click(screen.getByRole("button", { name: "留在棋盘" }));
    expect(screen.getByRole("button", { name: /每日挑战，连续 1 天/ })).toBeTruthy();
  });

  it("fails exactly when each gear's cap is used up, and wins exactly on the cap", () => {
    const today = todayKey();
    const base = dailyBaseById(dailyLevelId(today))!;
    for (const gear of [1, 2, 3] as const) {
      const design = dailyLevelFor(base.id, gear)!;
      const cap = dailyCap(design.par, gear);
      writeSave(
        baseSave({ daily: { date: today, levelId: base.id, gear, state: marched(design, cap), history: [] } }),
      );
      const view = render(<App />);
      expect(document.querySelector(".turnchip-cap")?.textContent).toBe(`/ ${cap}`);
      const lose = screen.getByRole("dialog", { name: "回合耗尽" });
      expect(within(lose).getAllByText(String(cap)).length).toBeGreaterThanOrEqual(2);
      view.unmount();
    }

    // Winning on the very last allowed turn is legal in every gear.
    const design = dailyLevelFor(base.id, 3)!;
    const cap = dailyCap(design.par, 3);
    const sol = solveLevel(design)!;
    const pre = marched(design, cap - design.par, sol.actions.slice(0, -1));
    expect(pre.turn).toBe(cap - 1);
    writeSave(baseSave({ daily: { date: today, levelId: base.id, gear: 3, state: pre, history: [] } }));
    render(<App />);
    playAction(design, pre, sol.actions[sol.actions.length - 1]);
    const win = screen.getByRole("dialog", { name: "通关" });
    expect(within(win).getAllByText(String(cap)).length).toBeGreaterThan(0);
  });

  it("restarts a failed daily from its modal instead of returning to the frozen board", () => {
    const today = todayKey();
    const base = dailyBaseById(dailyLevelId(today))!;
    const design = dailyLevelFor(base.id, 2)!;
    const cap = dailyCap(design.par, 2);
    writeSave(
      baseSave({ daily: { date: today, levelId: base.id, gear: 2, state: marched(design, cap), history: [] } }),
    );
    render(<App />);
    expect(screen.getByRole("dialog", { name: "回合耗尽" })).toBeTruthy();
    press("Escape");

    fireEvent.click(screen.getByRole("button", { name: /每日挑战/ }));
    const modal = screen.getByRole("dialog", { name: "每日挑战" });
    fireEvent.click(within(modal).getByRole("button", { name: "重新挑战" }));
    expect(document.querySelector(".turnchip-num")?.textContent).toBe("0");
    expect(screen.queryByRole("dialog", { name: "回合耗尽" })).toBeNull();
  });

  it("reviews a completed daily without reopening the win dialog", () => {
    const today = todayKey();
    const base = dailyBaseById(dailyLevelId(today))!;
    const design = dailyLevelFor(base.id, 2)!;
    let state = createInitialState(design);
    for (const action of solveLevel(design)!.actions) state = applyAction(design, state, action).state;
    expect(state.won).toBe(true);
    writeSave(
      baseSave({
        daily: { date: today, levelId: base.id, gear: 2, state, history: [] },
        dailyDone: [today],
      }),
    );
    render(<App />);
    expect(screen.queryByRole("button", { name: /返回战役/ })).toBeNull();

    fireEvent.click(screen.getByRole("button", { name: /每日挑战/ }));
    const modal = screen.getByRole("dialog", { name: "每日挑战" });
    fireEvent.click(within(modal).getByRole("button", { name: "回顾今日棋盘" }));
    expect(screen.getByRole("button", { name: /返回战役/ })).toBeTruthy();
    expect(screen.queryByRole("dialog", { name: "通关" })).toBeNull();
  });

  it("leaves yesterday's daily board at local midnight", () => {
    vi.useFakeTimers();
    vi.setSystemTime(new Date(2026, 10, 29, 23, 59, 58));
    const date = "2026-11-29";
    const base = dailyBaseById(dailyLevelId(date))!;
    const design = dailyLevelFor(base.id, 2)!;
    writeSave(baseSave({ daily: { date, levelId: base.id, gear: 2, state: createInitialState(design), history: [] } }));
    render(<App />);
    expect(screen.getByText(new RegExp(`每日挑战 · ${date}`))).toBeTruthy();

    act(() => vi.advanceTimersByTime(3000));
    expect(screen.queryByText(new RegExp(`每日挑战 · ${date}`))).toBeNull();
    expect(screen.getByText(/每日挑战已更新/)).toBeTruthy();
  });

  it("does not accumulate midnight timers when the window regains focus", () => {
    vi.useFakeTimers();
    render(<App />);
    const timers = vi.getTimerCount();
    fireEvent.focus(window);
    fireEvent.focus(window);
    expect(vi.getTimerCount()).toBe(timers);
  });

  it("starts a fresh daily from the modal and locks the mode switch", () => {
    render(<App />);
    fireEvent.click(screen.getByRole("button", { name: /每日挑战/ }));
    const modal = screen.getByRole("dialog", { name: "每日挑战" });
    expect(modal.querySelector("time")?.dateTime).toBe(todayKey());
    expect(within(modal).queryByText("开始后不能换档或撤销。")).toBeNull();
    fireEvent.click(within(modal).getByRole("button", { name: "开始挑战" }));
    expect(screen.getByRole("button", { name: /返回战役/ })).toBeTruthy();
    expect(screen.getByRole("button", { name: "标准" })).toHaveProperty("disabled", true);
    expect(screen.getByRole("button", { name: "挑战" }).getAttribute("aria-pressed")).toBe("true");
    fireEvent.click(screen.getByRole("button", { name: /返回战役/ }));
    expect(screen.queryByRole("button", { name: /返回战役/ })).toBeNull();
  });

  it("gear III tightens the daily cap and locks once the run starts", () => {
    const today = todayKey();
    const par = dailyLevelFor(dailyLevelId(today), 3)!.par;
    render(<App />);
    fireEvent.click(screen.getByRole("button", { name: /每日挑战/ }));
    const modal = screen.getByRole("dialog", { name: "每日挑战" });
    fireEvent.click(within(modal).getByRole("button", { name: /极限/ }));
    expect(within(modal).getByText(new RegExp(`上限 ${par + 2}`))).toBeTruthy();
    fireEvent.click(within(modal).getByRole("button", { name: "开始挑战" }));
    expect(document.querySelector(".turnchip-cap")?.textContent).toBe(`/ ${par + 2}`);
    expect(screen.getByText(/档位 Ⅲ/)).toBeTruthy();

    fireEvent.click(screen.getByRole("button", { name: /每日挑战/ }));
    const reopened = screen.getByRole("dialog", { name: "每日挑战" });
    expect(within(reopened).getByRole("button", { name: /极限/ })).toHaveProperty("disabled", true);
    expect(reopened.querySelectorAll(".daily-gear:disabled")).toHaveLength(3);
    expect(reopened.querySelector('.daily-gear[aria-pressed="true"]')?.textContent).toContain("极限");
    expect(within(reopened).queryByText(/今日档位已锁定/)).toBeNull();
  });
});

describe("resume after a win", () => {
  it("continues on the next level instead of replaying the completion dialog", () => {
    const level = LEVELS[0];
    const sol = solveLevel(level)!;
    let state = createInitialState(level);
    for (const a of sol.actions) state = applyAction(level, state, a).state;
    expect(state.won).toBe(true);
    writeSave(baseSave({ state, completed: [level.id], best: { [level.id]: state.turn } }));
    render(<App />);
    expect(screen.queryByRole("dialog", { name: "通关" })).toBeNull();
    expect(document.querySelector(".level-name")?.textContent).toContain(LEVELS[1].name);
    expect(JSON.parse(localStorage.getItem("dirilend.save")!).levelId).toBe(LEVELS[1].id);
  });
});

describe("reference & completion", () => {
  it("exposes board terrain and entity positions as text", () => {
    render(<App />);
    const description = document.querySelector(".board .sr-only")?.textContent ?? "";
    expect(description).toContain("出口位于");
    expect(description).toContain("玩家位于");
    expect(description).toContain("托盘：");
  });

  it("announces player and tray changes through a concise live status", () => {
    writeSave(baseSave());
    render(<App />);
    const status = screen.getByRole("status");
    expect(status.textContent).toContain("第 0 回合");
    expect(status.textContent).toContain("玩家位于 1 列 1 行");

    press("ArrowRight");
    expect(status.textContent).toContain("第 1 回合");
    expect(status.textContent).toContain("玩家位于 2 列 1 行");

    fireEvent.click(document.querySelector<HTMLButtonElement>(".tray-slot")!);
    fireEvent.click(screen.getByRole("button", { name: /借出 →/ }));
    expect(status.textContent).toContain("第 2 回合");
    expect(status.textContent).toContain("H 在 4 列 1 行，持有→键");
  });

  it("steps through the crossing without changing the active game", () => {
    render(<App />);
    fireEvent.click(screen.getByRole("button", { name: "规则手册" }));
    const modal = screen.getByRole("dialog", { name: "规则手册" });
    const heads = within(modal).getAllByRole("heading", { level: 3 }).map((h) => h.textContent);
    expect(heads).toEqual(["借出", "乘坐", "回收", "同时结算", "联动", "标准"]);
    const next = within(modal).getByRole("button", { name: "下一步" });
    for (let i = 1; i <= 6; i++) {
      fireEvent.click(next);
      expect(within(modal).getByText(i + " / 6")).toBeTruthy();
    }
    expect(within(modal).getByText("通关")).toBeTruthy();
    expect(next.hasAttribute("disabled")).toBe(true);
    fireEvent.click(within(modal).getByRole("button", { name: "上一步" }));
    expect(within(modal).getByText("5 / 6")).toBeTruthy();
    fireEvent.keyDown(modal, { key: "Escape" });
    expect(screen.queryByRole("dialog")).toBeNull();
    expect(document.querySelector(".topbar")?.textContent).toContain("回合 0");
  });

  it("shows the campaign settlement once all campaign levels are complete", () => {
    const completed = LEVELS.map((l) => l.id);
    const best = Object.fromEntries(LEVELS.map((l) => [l.id, l.par]));
    writeSave(baseSave({ completed, best }));
    render(<App />);
    fireEvent.click(screen.getByRole("button", { name: "选关" }));
    const select = screen.getByRole("dialog", { name: "选择关卡" });
    expect(select.querySelector(".campaign-progress strong")?.textContent).toBe(String(LEVELS.length));
    fireEvent.click(within(select).getByRole("button", { name: "战役结算" }));
    const done = screen.getByRole("dialog", { name: "战役结算" });
    expect(within(done).getByText(/三十六关全通/)).toBeTruthy();
    expect(within(done).getByText("最佳总回合")).toBeTruthy();
  });
});
describe("modal keyboard access", () => {
  it("moves focus into the dialog, keeps Tab inside it, and Esc closes it", () => {
    render(<App />);
    fireEvent.click(screen.getByRole("button", { name: "规则手册" }));
    const dialog = screen.getByRole("dialog", { name: "规则手册" });
    expect(document.activeElement).toBe(dialog);

    const focusables = Array.from(
      dialog.querySelectorAll<HTMLElement>("button:not([disabled]), summary"),
    );
    const first = focusables[0];
    const last = focusables[focusables.length - 1];
    last.focus();
    fireEvent.keyDown(last, { key: "Tab" });
    expect(document.activeElement).toBe(first);
    fireEvent.keyDown(first, { key: "Tab", shiftKey: true });
    expect(document.activeElement).toBe(last);

    press("Escape");
    expect(screen.queryByRole("dialog", { name: "规则手册" })).toBeNull();
  });
  it("keeps the demo video inside the modal focus loop", () => {
    render(<App />);
    fireEvent.click(screen.getByRole("button", { name: "设置" }));
    const settings = screen.getByRole("dialog", { name: "设置" });
    fireEvent.click(within(settings).getByRole("link", { name: /实机演示/ }));

    const demo = screen.getByRole("dialog", { name: "实机演示" });
    const video = demo.querySelector("video")!;
    video.focus();
    fireEvent.keyDown(video, { key: "Tab" });
    expect(document.activeElement).toBe(within(demo).getByRole("button", { name: "关闭" }));
  });
});

describe("theme toggle", () => {
  it("switches light/dark from the topbar sun/moon button and persists it", () => {
    render(<App />);
    fireEvent.click(screen.getByRole("button", { name: "切换到亮色模式" }));
    expect(document.documentElement.dataset.theme).toBe("light");
    expect(JSON.parse(localStorage.getItem("dirilend.save")!).theme).toBe("light");
    fireEvent.click(screen.getByRole("button", { name: "切换到暗色模式" }));
    expect(document.documentElement.dataset.theme).toBe("dark");
    expect(JSON.parse(localStorage.getItem("dirilend.save")!).theme).toBe("dark");
  });
});

describe("quiet board", () => {
  it("shows no persistent instruction line when idle; controls live in the rules manual", () => {
    writeSave(baseSave());
    render(<App />);
    expect(document.querySelector(".hintbar")).toBeNull();
    expect(screen.queryByText(/WASD/)).toBeNull();
    fireEvent.click(screen.getByRole("button", { name: "规则手册" }));
    const modal = screen.getByRole("dialog", { name: "规则手册" });
    expect(modal.querySelector(".rules-keys")?.textContent).toMatch(/方向键 \/ WASD 移动/);
  });
});

describe("interaction regressions", () => {
  it("keeps the level-selector header outside the scrollable campaign content", () => {
    render(<App />);
    fireEvent.click(screen.getByRole("button", { name: "选关" }));
    const select = screen.getByRole("dialog", { name: "选择关卡" });
    const head = select.querySelector(".modal-head");
    const body = select.querySelector(".modal-body");

    expect(head).toBeTruthy();
    expect(body).toBeTruthy();
    expect(head?.contains(body)).toBe(false);
    expect(body?.querySelector(".campaign-progress strong")?.textContent).toBe("0");
    expect(body?.querySelector('[role="progressbar"]')?.getAttribute("aria-valuemax")).toBe(String(LEVELS.length));
    expect(body?.querySelector(".chapter-head")?.textContent).toContain("第一章");
    expect(body?.querySelectorAll(".chapter-head")).toHaveLength(5);
  });

  it("keeps gameplay shortcuts active after a tray receives mouse focus", () => {
    writeSave(baseSave());
    render(<App />);
    const tray = document.querySelector<HTMLButtonElement>(".tray-slot")!;
    tray.focus();
    fireEvent.keyDown(tray, { key: "ArrowRight" });
    expect(document.querySelector(".turnchip-num")?.textContent).toBe("1");
    expect(JSON.parse(localStorage.getItem("dirilend.save")!).state.player.x).toBe(1);
  });

  it("clears a stale action preview when the selected tray is dismissed", () => {
    writeSave(baseSave());
    render(<App />);
    press("ArrowRight");
    const tray = document.querySelector<HTMLButtonElement>(".tray-slot")!;
    fireEvent.click(tray);
    const option = screen.getByRole("button", { name: /借出 →/ });
    fireEvent.mouseEnter(option);
    expect(document.querySelector(".board-traces")).toBeTruthy();

    fireEvent.click(tray);
    expect(document.querySelector(".traypanel")).toBeNull();
    expect(document.querySelector(".board-traces")).toBeNull();
  });

  it("requires confirmation for touch input even on a hover-capable device", () => {
    writeSave(baseSave());
    render(<App />);
    press("ArrowRight");
    fireEvent.click(document.querySelector<HTMLButtonElement>(".tray-slot")!);
    const option = screen.getByRole("button", { name: /借出 →/ });

    const touchClick = () => {
      const event = new MouseEvent("click", { bubbles: true, cancelable: true });
      Object.defineProperty(event, "pointerType", { value: "touch" });
      fireEvent(option, event);
    };

    touchClick();
    expect(document.querySelector(".turnchip-num")?.textContent).toBe("1");
    expect(option.textContent).toContain("确认借出 →");

    touchClick();
    expect(document.querySelector(".turnchip-num")?.textContent).toBe("2");
  });

  it("protects a parked campaign when switching levels inside a daily game", () => {
    writeSave(baseSave({ completed: ["l01"], best: { l01: 6 } }));
    render(<App />);
    press("ArrowRight");
    fireEvent.click(screen.getByRole("button", { name: /^每日挑战，/ }));
    fireEvent.click(document.querySelector(".daily .btn-primary")!);
    press(" ");
    const before = localStorage.getItem(SAVE_KEY);
    fireEvent.click(screen.getByRole("button", { name: "选关" }));
    const change = () => fireEvent.click(document.querySelectorAll(".levelcard")[1]);
    change();
    fireEvent.click(screen.getByRole("button", { name: "取消" }));
    expect(localStorage.getItem(SAVE_KEY)).toBe(before);
    change();
    fireEvent.click(screen.getByRole("button", { name: "确认切换" }));
    expect(JSON.parse(localStorage.getItem(SAVE_KEY)!)).toMatchObject({
      dailyActive: false, daily: { state: { turn: 1 } }, levelId: LEVELS[1].id,
      history: [], state: { turn: 0 }, best: { l01: 6 },
    });
  });

  it("closes the level selector without erasing a run when the current level is chosen", () => {
    render(<App />);
    press("ArrowRight");
    const before = JSON.parse(localStorage.getItem("dirilend.save")!);
    expect(before.history).toHaveLength(1);

    fireEvent.click(screen.getByRole("button", { name: "选关" }));
    const select = screen.getByRole("dialog", { name: "选择关卡" });
    fireEvent.click(select.querySelector('[aria-current="step"]')!);

    expect(screen.queryByRole("dialog", { name: "选择关卡" })).toBeNull();
    const after = JSON.parse(localStorage.getItem("dirilend.save")!);
    expect(after.state).toEqual(before.state);
    expect(after.history).toEqual(before.history);
    press("z");
    expect(document.querySelector(".turnchip-num")?.textContent).toBe("0");
  });

  it("dismisses a loss without spending a restart or reopening it", () => {
    const level = LEVELS[0];
    writeSave(baseSave({
      mode: "challenge",
      challengeRestartsLeft: 2,
      state: marched(level, challengeCap(level.par)),
    }));
    render(<App />);
    expect(screen.getByRole("dialog", { name: "回合耗尽" })).toBeTruthy();

    press("Escape");
    expect(screen.queryByRole("dialog", { name: "回合耗尽" })).toBeNull();
    expect(screen.getByRole("button", { name: /重来 2\/3/ })).toBeTruthy();
    expect(JSON.parse(localStorage.getItem("dirilend.save")!).challengeRestartsLeft).toBe(2);
    press("ArrowRight");
    expect(document.querySelector(".turnchip-num")?.textContent).toBe(String(challengeCap(level.par)));
    expect(screen.queryByRole("dialog", { name: "回合耗尽" })).toBeNull();
  });

  it("closes the run-over dialog without looping back into the loss dialog", () => {
    writeSave(baseSave({
      mode: "challenge",
      challengeRestartsLeft: 0,
      state: marched(LEVELS[0], 1),
    }));
    render(<App />);
    fireEvent.click(screen.getByRole("button", { name: /重来 0\/3/ }));
    const over = screen.getByRole("dialog", { name: "挑战结束" });
    fireEvent.click(within(over).getByRole("button", { name: "关闭" }));

    expect(screen.queryByRole("dialog", { name: "挑战结束" })).toBeNull();
    expect(screen.queryByRole("dialog", { name: "回合耗尽" })).toBeNull();
    expect(JSON.parse(localStorage.getItem("dirilend.save")!).challengeRestartsLeft).toBe(0);
  });

  it("disables tray buttons on terminal boards", () => {
    // Resume intentionally skips completed campaign boards, so use the final
    // level to inspect the won board itself rather than its auto-advance.
    const level = LEVELS[LEVELS.length - 1];
    let state = createInitialState(level);
    for (const action of solveLevel(level)!.actions) {
      state = applyAction(level, state, action).state;
    }
    writeSave(baseSave({
      levelId: level.id,
      state,
      completed: LEVELS.map((entry) => entry.id),
      best: Object.fromEntries(LEVELS.map((entry) => [entry.id, entry.par])),
    }));
    render(<App />);

    const trays = document.querySelectorAll<HTMLButtonElement>(".tray-slot");
    expect(trays.length).toBeGreaterThan(0);
    for (const tray of trays) expect(tray.disabled).toBe(true);
    press("Escape");
    expect(screen.queryByRole("dialog", { name: "通关" })).toBeNull();
    for (const tray of trays) expect(tray.disabled).toBe(true);
  });
});

describe("keyboard console", () => {
  it("keeps Tab and Space native when a real control has focus", () => {
    render(<App />);
    const button = screen.getByRole("button", { name: "选关" });
    button.focus();
    expect(fireEvent.keyDown(button, { key: " " })).toBe(true);
    expect(fireEvent.keyDown(button, { key: "Tab" })).toBe(true);
    expect(document.querySelector(".turnchip-num")?.textContent).toBe("0");
  });

  it("selects a tray with Q, lends with 2, recovers with 0, restarts with R", () => {
    writeSave(baseSave());
    render(<App />);
    press("ArrowRight");
    press("ArrowRight"); // step onto the first tray
    press("q");
    expect(document.querySelector(".traypanel")).toBeTruthy();
    press("2"); // lend → to the horizontal tray
    expect(document.querySelector(".dpad-right.is-lent .dpad-owner")?.textContent).toBe("H");
    press("Escape");
    expect(document.querySelector(".traypanel")).toBeNull();
    fireEvent.click(document.querySelector(".dpad-right.is-lent")!);
    expect(document.querySelector(".opt-recover")).toBeTruthy();
    expect(document.querySelector(".turnchip-num")?.textContent).toBe("3");
    press("0"); // recover it
    expect(document.querySelector(".dpad-owner")).toBeNull();
    expect(document.querySelector(".dpad-right.is-lent")).toBeNull();
    press("r");
    expect(document.querySelector(".turnchip-num")?.textContent).toBe("0");
  });

  it("announces a board edge without putting text over the game", () => {
    writeSave(baseSave());
    render(<App />);
    press("ArrowUp");
    expect(document.querySelector(".player-bump")).toBeTruthy();
    expect(document.querySelector(".hint-zone .sr-only")?.textContent).toBe("前方是棋盘之外");
    expect(document.querySelector(".hintbar")).toBeNull();
  });

  it("lending without a selected tray asks for a tray", () => {
    writeSave(baseSave());
    render(<App />);
    press("2");
    expect(screen.getByText(/请先选择托盘/)).toBeTruthy();
  });
});

describe("multi-tab save sync", () => {
  const remoteWrite = (save: SaveData) => {
    writeSave(save);
    act(() => {
      window.dispatchEvent(new StorageEvent("storage", { key: SAVE_KEY, newValue: JSON.stringify(save) }));
    });
  };

  it("applies preferences without announcing a progress change", () => {
    writeSave(baseSave());
    render(<App />);
    remoteWrite(baseSave({ theme: "light" }));
    expect(document.documentElement.dataset.theme).toBe("light");
    expect(document.querySelector(".hintbar")).toBeNull();
  });

  it("keeps an in-progress board when another tab writes its own position", () => {
    writeSave(baseSave());
    render(<App />);
    press("ArrowRight");
    expect(document.querySelector(".turnchip-num")?.textContent).toBe("1");

    remoteWrite(baseSave({ state: marched(LEVELS[0], 5), completed: [LEVELS[0].id] }));

    expect(document.querySelector(".turnchip-num")?.textContent).toBe("1");
    expect(screen.queryByText(/已同步另一标签页的进度/)).toBeNull();
  });

  it("still adopts another tab's save while this tab is idle", () => {
    writeSave(baseSave());
    render(<App />);
    expect(document.querySelector(".turnchip-num")?.textContent).toBe("0");

    remoteWrite(baseSave({ state: marched(LEVELS[0], 3) }));

    expect(document.querySelector(".turnchip-num")?.textContent).toBe("3");
    expect(screen.getByText(/已同步另一标签页的进度/)).toBeTruthy();
  });
});

describe("daily modal status", () => {
  it("uses only the resume action to indicate daily progress", () => {
    render(<App />);
    fireEvent.click(screen.getByRole("button", { name: /每日挑战/ }));
    fireEvent.click(within(screen.getByRole("dialog", { name: "每日挑战" })).getByRole("button", { name: "开始挑战" }));
    fireEvent.click(screen.getByRole("button", { name: /返回战役/ }));

    fireEvent.click(screen.getByRole("button", { name: /每日挑战/ }));
    const reopened = screen.getByRole("dialog", { name: "每日挑战" });
    expect(within(reopened).queryByText("进行中")).toBeNull();
    expect(within(reopened).getByRole("button", { name: "继续挑战" })).toBeTruthy();
  });
});

describe("session boundaries", () => {
  const daily = () => {
    fireEvent.click(screen.getByRole("button", { name: /每日挑战/ }));
    fireEvent.click(screen.getByRole("button", { name: "开始挑战" }));
  };
  const read = (): SaveData => JSON.parse(localStorage.getItem(SAVE_KEY)!);

  it("resumes the campaign after leaving an unfinished daily, retaining both boards", () => {
    const app = render(<App />);
    press("ArrowRight");
    daily();
    waitTurns(2);
    fireEvent.click(screen.getByRole("button", { name: /返回战役/ }));
    app.unmount();
    render(<App />);
    expect(document.querySelector(".level-name")?.textContent).toContain("初次借力");
    expect(read().daily?.state.turn).toBe(2);
    press("z");
    expect(read().state.turn).toBe(0);
  });

  it("selecting the parked campaign level exits daily without resetting it", () => {
    render(<App />);
    press("ArrowRight");
    daily();
    fireEvent.click(screen.getByRole("button", { name: "选关" }));
    fireEvent.click(document.querySelector(".levelcard")!);
    expect(document.querySelector(".daily-exit")).toBeNull();
    expect(read().history).toHaveLength(1);
  });

  it("keeps the original touch pointer when WebKit synthesizes a mouse click", () => {
    render(<App />);
    press("ArrowRight");
    press("e");
    const option = screen.getByRole("button", { name: /借出 →/ });
    const tap = () => {
      fireEvent.pointerDown(option, { pointerType: "touch" });
      fireEvent.pointerUp(option, { pointerType: "touch" });
      fireEvent(option, new PointerEvent("click", { pointerType: "mouse", bubbles: true, detail: 1 }));
    };
    tap();
    expect(read().state.turn).toBe(1);
    expect(document.querySelector(".board-traces")).toBeTruthy();
    tap();
    expect(read().state.turn).toBe(2);
  });

  it("never republishes a busy tab's old board on storage events or settings changes", () => {
    writeSave(baseSave({ completed: ["l01"], best: {l01: 6} }));
    render(<App />);
    press("ArrowRight");
    const remote = baseSave({ state: marched(LEVELS[0], 5), completed: ["l02"], best: {l01: 9, l02: 8} });
    writeSave(remote);
    act(() => window.dispatchEvent(new StorageEvent("storage", { key: SAVE_KEY, newValue: JSON.stringify(remote) })));
    expect(read()).toEqual(remote);
    fireEvent.click(screen.getByRole("button", { name: "开启音效" }));
    expect(read().state.turn).toBe(5);
    expect(read().best).toEqual({l01: 6, l02: 8});
    expect(read().completed.sort()).toEqual(["l01","l02"]);
    expect(document.querySelector(".turnchip-num")?.textContent).toBe("1");
  });
});
