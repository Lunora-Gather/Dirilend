// @vitest-environment happy-dom
import { describe, expect, it, vi } from "vitest";
import { render, screen } from "@testing-library/react";
import { applyAction, createInitialState } from "../engine/engine";
import type { LevelData, TurnEvents } from "../engine/types";
import { Board } from "./Board";

const level: LevelData = {
  id: "feedback",
  name: "受阻反馈",
  tagline: "",
  width: 3,
  height: 2,
  cells: [["floor", "floor", "floor"], ["floor", "floor", "floor"]],
  player: { x: 2, y: 0 },
  exit: { x: 2, y: 1 },
  trays: [{ id: "H1", kind: "H", x: 0, y: 0 }, { id: "V1", kind: "V", x: 1, y: 1 }],
  par: 1,
  chapter: 1,
};

function setup(previewNextMove: boolean) {
  const state = createInitialState(level);
  state.trays[0].key = "right";
  const events: TurnEvents = {
    playerMove: null,
    playerRode: false,
    lent: null,
    recovered: null,
    trayMoves: [],
    blocked: [{ trayId: "H1", reason: "tray", target: { x: 1, y: 0 }, blockerTrayId: "V1" }],
  };
  const preview = previewNextMove ? applyAction(level, state, { type: "wait" }) : null;
  render(<Board level={level} state={state} preview={preview} lastEvents={events} onTrayClick={vi.fn()} />);
}

describe("board blocked feedback", () => {
  it("names and highlights the actual blocking tray", () => {
    setup(false);
    expect(screen.queryByText("本回合被 V1 挡住")).toBeNull();
    const tray = screen.getByRole("button", { name: /横向托盘 H1.*本回合被 V1 挡住/ });
    expect(tray.querySelector(".blocked-mark")?.textContent).toBe("⊘");
    expect(screen.getByRole("button", { name: /纵向托盘 V1/ }).classList.contains("is-blocker")).toBe(true);
    expect(screen.queryByRole("button", { name: /下一回合可移动/ })).toBeNull();
  });

  it("shows a next-turn arrow only when the preview predicts movement", () => {
    setup(true);
    expect(screen.getByRole("button", { name: /下一回合可移动/ }).querySelector(".can-move")?.textContent).toBe("→");
  });
});
