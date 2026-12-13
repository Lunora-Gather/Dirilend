/** Save persistence: v1→v2 migration, round-trip, corrupt-data fallback. */
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { createInitialState } from "../engine/engine";
import { createSessionStore } from "./sessionStore";
import { LEVELS } from "../levels";
import { dailyLevelFor } from "../levels/dailyDesigns";
import { loadSave, SAVE_VERSION, writeSave, type SaveData } from "./storage";

const store = new Map<string, string>();
beforeEach(() => {
  store.clear();
  (globalThis as Record<string, unknown>).localStorage = {
    getItem: (k: string) => store.get(k) ?? null,
    setItem: (k: string, v: string) => void store.set(k, v),
    removeItem: (k: string) => void store.delete(k),
  };
});
afterEach(() => {
  delete (globalThis as Record<string, unknown>).localStorage;
});

function freshSave(): SaveData {
  const level = LEVELS[0];
  return {
    version: SAVE_VERSION,
    levelId: level.id,
    state: createInitialState(level),
    history: [],
    completed: [],
    best: {},
    muted: false,
    reduceMotion: false,
    theme: "dark",
    hintsSeen: [],
    mode: "standard",
    challengeCompleted: [],
    challengeRestartsLeft: 3,
    daily: null,
    dailyDone: [],
    language: "zh-CN",
  };
}

/** An unusable board slice must cost the board only: fresh board, progress kept,
 *  and the original payload preserved for inspection. */
function expectBoardReset(loaded: SaveData | null, levelId: string) {
  expect(loaded).not.toBeNull();
  const level = LEVELS.find((candidate) => candidate.id === levelId)!;
  expect(loaded!.levelId).toBe(levelId);
  expect(loaded!.state).toEqual(createInitialState(level));
  expect(loaded!.history).toEqual([]);
  expect(store.get("dirilend.save.corrupt")).toBeTruthy();
}

describe("save persistence", () => {
  it("round-trips the current save schema", () => {
    const data = freshSave();
    data.mode = "challenge";
    data.challengeRestartsLeft = 1;
    data.challengeCompleted = ["l01"];
    data.dailyDone = ["2026-11-27", "2026-11-28"];
    writeSave(data);
    const loaded = loadSave();
    expect(loaded).not.toBeNull();
    expect(loaded!.mode).toBe("challenge");
    expect(loaded!.challengeRestartsLeft).toBe(1);
    expect(loaded!.challengeCompleted).toEqual(["l01"]);
    expect(loaded!.dailyDone).toEqual(["2026-11-27", "2026-11-28"]);
    expect(loaded!.state.player).toEqual(data.state.player);
  });

  it("migrates a v1 save with defaults for the new fields", () => {
    const level = LEVELS[0];
    const v1 = {
      version: 1,
      levelId: level.id,
      state: createInitialState(level),
      history: [],
      completed: [level.id],
      best: { [level.id]: 6 },
      muted: true,
      reduceMotion: false,
      hintsSeen: ["l02"],
    };
    store.set("dirilend.save", JSON.stringify(v1));
    const loaded = loadSave();
    expect(loaded).not.toBeNull();
    expect(loaded!.version).toBe(SAVE_VERSION);
    expect(loaded!.mode).toBe("standard");
    expect(loaded!.challengeCompleted).toEqual([]);
    expect(loaded!.daily).toBeNull();
    expect(loaded!.dailyDone).toEqual([]);
    expect(loaded!.completed).toEqual([level.id]);
    expect(loaded!.muted).toBe(true);
    expect(loaded!.language).toBe("zh-CN");
  });

  it("defaults old saves to Chinese and round-trips all supported languages", () => {
    const { language: _language, ...oldSave } = freshSave();
    store.set("dirilend.save", JSON.stringify({ ...oldSave, version: 1 }));
    expect(loadSave()!.language).toBe("zh-CN");

    for (const language of ["zh-CN", "zh-TW", "en"] as const) {
      const data = freshSave();
      data.language = language;
      writeSave(data);
      expect(loadSave()!.language).toBe(language);
    }

    const invalid = freshSave();
    (invalid as { language: unknown }).language = "xx";
    writeSave(invalid);
    expect(loadSave()!.language).toBe("zh-CN");
  });

  it("keeps a valid daily slice and drops an invalid one", () => {
    const dailyLevel = dailyLevelFor("d1", 3)!;
    const data = freshSave();
    data.daily = {
      date: "2026-11-28",
      levelId: dailyLevel.id,
      gear: 3,
      state: createInitialState(dailyLevel),
      history: [],
    };
    writeSave(data);
    expect(loadSave()!.daily).not.toBeNull();
    expect(loadSave()!.daily!.gear).toBe(3);

    data.daily = { date: "2026-11-28", levelId: "nope", gear: 2, state: data.state, history: [] };
    writeSave(data);
    expect(loadSave()!.daily).toBeNull();
  });

  it("migrates a v2 daily slice without a gear to the default gear", () => {
    const dailyLevel = dailyLevelFor("d1", 2)!;
    const v2 = {
      ...freshSave(),
      version: 2,
      daily: {
        date: "2026-11-28",
        levelId: dailyLevel.id,
        state: createInitialState(dailyLevel),
        history: [],
      },
    };
    store.set("dirilend.save", JSON.stringify(v2));
    const loaded = loadSave();
    expect(loaded).not.toBeNull();
    expect(loaded!.version).toBe(SAVE_VERSION);
    expect(loaded!.daily!.gear).toBe(2);
  });

  it("round-trips every campaign level's valid initial state", () => {
    for (const level of LEVELS) {
      const data = freshSave();
      data.levelId = level.id;
      data.state = createInitialState(level);
      writeSave(data);
      const loaded = loadSave();
      expect(loaded, level.id).not.toBeNull();
      expect(loaded!.levelId, level.id).toBe(level.id);
      expect(loaded!.state.player, level.id).toEqual(level.player);
    }
  });

  it("resets an unridden void position away from the level spawn", () => {
    const level = LEVELS.find((candidate) =>
      candidate.cells[candidate.player.y][candidate.player.x] === "void",
    )!;
    const data = freshSave();
    data.levelId = level.id;
    data.state = createInitialState(level);
    data.state.turn = 1;
    data.state.player = { x: (level.player.x + 1) % level.width, y: level.player.y };
    if (data.state.trays.some((tray) => tray.x === data.state.player.x && tray.y === data.state.player.y)) {
      data.state.player = { x: (level.player.x + 2) % level.width, y: level.player.y };
    }
    data.completed = [level.id];
    store.set("dirilend.save", JSON.stringify(data));
    expectBoardReset(loadSave(), level.id);
    expect(loadSave()!.completed).toEqual([level.id]);
  });

  it("resets duplicate tray ids and duplicate lent keys", () => {
    const level = LEVELS.find((candidate) => candidate.trays.length >= 2)!;
    const duplicateId = freshSave();
    duplicateId.levelId = level.id;
    duplicateId.state = createInitialState(level);
    duplicateId.state.trays[1].id = duplicateId.state.trays[0].id;
    store.set("dirilend.save", JSON.stringify(duplicateId));
    expectBoardReset(loadSave(), level.id);

    const pair = LEVELS.find((candidate) => {
      const h = candidate.trays.filter((tray) => tray.kind === "H").length;
      const v = candidate.trays.filter((tray) => tray.kind === "V").length;
      return h >= 2 || v >= 2;
    })!;
    const duplicateKey = freshSave();
    duplicateKey.levelId = pair.id;
    duplicateKey.state = createInitialState(pair);
    const first = duplicateKey.state.trays.find((tray) =>
      duplicateKey.state.trays.some((other) => other.id !== tray.id && other.kind === tray.kind),
    )!;
    const second = duplicateKey.state.trays.find((tray) => tray.id !== first.id && tray.kind === first.kind)!;
    first.key = first.kind === "H" ? "right" : "up";
    second.key = first.key;
    store.set("dirilend.save", JSON.stringify(duplicateKey));
    expectBoardReset(loadSave(), pair.id);
  });

  it("resets overlapping tray positions even when their ids are distinct", () => {
    const level = LEVELS.find((candidate) => candidate.trays.length >= 2)!;
    const data = freshSave();
    data.levelId = level.id;
    data.state = createInitialState(level);
    data.state.trays[1].x = data.state.trays[0].x;
    data.state.trays[1].y = data.state.trays[0].y;
    store.set("dirilend.save", JSON.stringify(data));
    expectBoardReset(loadSave(), level.id);
  });

  it("resets invalid coordinates and turns, and drops an invalid history chain", () => {
    const badPosition = freshSave();
    badPosition.state.player.x = -1;
    store.set("dirilend.save", JSON.stringify(badPosition));
    expectBoardReset(loadSave(), LEVELS[0].id);

    const badTurn = freshSave();
    badTurn.state.turn = -1;
    store.set("dirilend.save", JSON.stringify(badTurn));
    expectBoardReset(loadSave(), LEVELS[0].id);

    const badHistory = freshSave();
    badHistory.state.turn = 2;
    badHistory.history = [createInitialState(LEVELS[0])];
    store.set("dirilend.save", JSON.stringify(badHistory));
    expect(loadSave()!.history).toEqual([]);
  });

  it("recovers the campaign if a tray was saved off its rail", () => {
    const level = LEVELS.at(-1)!;
    const data = { ...freshSave(), levelId: level.id, state: createInitialState(level), completed: ["l01"] };
    const tray = data.state.trays.find(tray => tray.kind === "H")!;
    tray.y = (tray.y + 1) % level.height;
    expect(level.cells[tray.y][tray.x]).not.toBe("wall");
    const loaded = loadSave(JSON.stringify(data));
    expectBoardReset(loaded, level.id);
    expect(loaded?.completed).toEqual(["l01"]);
  });

  it("filters invalid progress entries instead of trusting the save", () => {
    const data = freshSave();
    data.completed = ["l01", "l01", "not-a-level"];
    data.challengeCompleted = ["l02", "not-a-level"];
    data.best = { l01: 5, l02: -3, nope: 99 };
    data.dailyDone = ["2026-11-28", "2026-11-28", "2026-99-99"];
    data.challengeRestartsLeft = 99;
    writeSave(data);
    const loaded = loadSave()!;
    expect(loaded.completed).toEqual(["l01"]);
    expect(loaded.challengeCompleted).toEqual(["l02"]);
    expect(loaded.best).toEqual({});
    expect(loaded.dailyDone).toEqual(["2026-11-28"]);
    expect(loaded.challengeRestartsLeft).toBe(3);
  });

  it("falls back to a fresh start on unparseable or incompatible data", () => {
    store.set("dirilend.save", "{not json");
    expect(loadSave()).toBeNull();
    store.set("dirilend.save", JSON.stringify({ version: 99 }));
    expect(loadSave()).toBeNull();
    const bad = freshSave();
    bad.completed = ["l01"];
    (bad.state as { turn: unknown }).turn = "twelve";
    store.set("dirilend.save", JSON.stringify(bad));
    expectBoardReset(loadSave(), LEVELS[0].id);
    expect(loadSave()!.completed).toEqual(["l01"]);
  });

  it("reports when the browser cannot persist a save", () => {
    (globalThis as Record<string, unknown>).localStorage = {
      getItem: () => null,
      setItem: () => { throw new DOMException("quota", "QuotaExceededError"); },
      removeItem: () => {},
    };
    expect(writeSave(freshSave())).toBe(false);
  });

  it("defaults old saves to dark and round-trips the light theme", () => {
    const level = LEVELS[0];
    const v1 = {
      version: 1,
      levelId: level.id,
      state: createInitialState(level),
      history: [],
      completed: [],
      best: {},
      muted: false,
      reduceMotion: false,
      hintsSeen: [],
    };
    store.set("dirilend.save", JSON.stringify(v1));
    expect(loadSave()!.theme).toBe("dark");

    const data = freshSave();
    data.theme = "light";
    writeSave(data);
    expect(loadSave()!.theme).toBe("light");

    (data as { theme: unknown }).theme = "neon";
    writeSave(data);
    expect(loadSave()!.theme).toBe("dark");
  });
});
describe("local persistence lifecycle", () => {
  it("retries progress after storage becomes writable again", () => {
    const game = createSessionStore("2026-12-13");
    game.initialize();
    const set = localStorage.setItem;
    localStorage.setItem = () => { throw new Error("storage unavailable"); };
    game.play({ type: "wait" }, "2026-12-13");
    expect(game.getSnapshot().saveAvailable).toBe(false);
    localStorage.setItem = set;
    game.send({ type: "preferences", values: { language: "en" } }, "2026-12-13");
    expect(game.getSnapshot().saveAvailable).toBe(true);
    expect(loadSave()).toMatchObject({ state: { turn: 1 }, language: "en" });
  });

  it("picks up a queued remote write before writing a local change", () => {
    const date = "2026-12-13";
    const a = createSessionStore(date);
    a.initialize();
    a.play({ type: "wait" }, date);
    const b = createSessionStore(date);
    b.initialize();
    b.play({ type: "wait" }, date);
    a.send({ type: "preferences", values: { theme: "light" } }, date);
    expect(a.getSnapshot().session.state.turn).toBe(1);
    expect(loadSave()).toMatchObject({ state: { turn: 2 }, theme: "light" });
    const before = store.get("dirilend.save");
    b.sync(date);
    expect(b.getSnapshot().session.theme).toBe("light");
    expect(store.get("dirilend.save")).toBe(before);
  });
});

it("preserves the v4 frontier, board and medals across the new order", () => {
  const data = { ...freshSave(), version: 4, completed: ["l01", "l02"], best: { l01: 6, l02: 8 } };
  const loaded = loadSave(JSON.stringify(data))!;
  expect(loaded).toMatchObject({ inherited: ["l03"], completed: data.completed, best: data.best, state: data.state });
  expect(loadSave(JSON.stringify(loaded))?.inherited).toEqual(["l03"]);
});
