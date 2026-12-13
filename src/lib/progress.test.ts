import { describe, expect, it } from "vitest";
import { LEVELS } from "../levels";
import { campaignStats, chapterStats, challengeCap, CHALLENGE_RESTARTS, DAILY_GEARS, DAILY_POOL, dailyCap, dailyLevelId, dailyStreak, gearRoman, nextPuzzle, isDailyGear, isUnlocked, medalFor, todayKey } from "./progress";

describe("medalFor", () => {
  it("awards gold at par, silver within par+2, bronze otherwise", () => {
    expect(medalFor(undefined, 10)).toBeNull();
    expect(medalFor(10, 10)).toBe("gold");
    expect(medalFor(9, 10)).toBe("gold");
    expect(medalFor(11, 10)).toBe("silver");
    expect(medalFor(12, 10)).toBe("silver");
    expect(medalFor(13, 10)).toBe("bronze");
    expect(medalFor(40, 10)).toBe("bronze");
  });
});

describe("isUnlocked", () => {
  it("opens two unfinished boards after the first win", () => {
    expect(isUnlocked(0, [])).toBe(true);
    expect(isUnlocked(1, [])).toBe(false);
    expect(isUnlocked(1, [LEVELS[0].id])).toBe(true);
    expect(isUnlocked(2, ["l01"])).toBe(true);
    expect(isUnlocked(3, ["l01"])).toBe(false);
    expect(isUnlocked(3, ["l01", "l02"])).toBe(true);
    expect(isUnlocked(4, ["l01", "l02"])).toBe(false);
    expect(isUnlocked(5, [LEVELS[0].id])).toBe(false);
    expect(isUnlocked(15, LEVELS.slice(0, 15).map((l) => l.id))).toBe(true);
    expect(isUnlocked(99, [])).toBe(false);
  });
});

it("returns to skipped puzzles and visits inserted boards on an old complete run", () => {
  const done = LEVELS.slice(0, 6).map(l => l.id).filter(id => id !== "l05");
  expect(nextPuzzle(5, done)).toBe(1);
  const old = LEVELS.filter(l => Number(l.id.slice(1)) <= 29).map(l => l.id);
  expect(LEVELS[nextPuzzle(35, old)].id).toBe("l30");
  expect(nextPuzzle(35, LEVELS.map(l => l.id))).toBe(-1);
});

describe("stats", () => {
  it("counts chapter and campaign completion and medals", () => {
    const completed = [LEVELS[0].id, LEVELS[1].id, LEVELS[6].id];
    const best = { [LEVELS[0].id]: 6, [LEVELS[1].id]: 9, [LEVELS[6].id]: 13 };
    const ch1 = chapterStats(1, completed, best);
    expect(ch1).toEqual({ total: 6, done: 2, gold: 1 });
    const ch2 = chapterStats(2, completed, best);
    expect(ch2).toEqual({ total: 7, done: 1, gold: 0 });
    const all = campaignStats(completed, best);
    expect(all).toEqual({ total: 36, done: 3, gold: 1, silver: 1, bronze: 1 });
  });
});

describe("challenge & daily", () => {
  it("caps challenge turns at par + 2 with three restarts per attempt", () => {
    expect(challengeCap(6)).toBe(8);
    expect(challengeCap(24)).toBe(26);
    expect(CHALLENGE_RESTARTS).toBe(3);
  });

  it("rotates the daily level deterministically within the fixed pool", () => {
    const a = dailyLevelId("2026-11-28");
    const b = dailyLevelId("2026-11-29");
    expect(DAILY_POOL).toContain(a);
    expect(DAILY_POOL).toContain(b);
    expect(dailyLevelId("2026-11-28")).toBe(a);
    const seen = new Set<string>();
    for (let i = 0; i < DAILY_POOL.length; i++) {
      const d = new Date(Date.UTC(2026, 10, 1 + i)).toISOString().slice(0, 10);
      seen.add(dailyLevelId(d));
    }
    expect(seen.size).toBe(DAILY_POOL.length);
  });

  it("anchors the pool so growing it never switches a day in progress", () => {
    // 2026-11-29 was d3 on the 16-board pool; the 18-board rotation must keep it d3,
    // and the following days must continue the old sequence.
    expect(dailyLevelId("2026-11-29")).toBe("d3");
    expect(dailyLevelId("2026-11-30")).toBe("d4");
    expect(dailyLevelId("2026-12-01")).toBe("d5");
  });

  it("counts consecutive days ending today or yesterday", () => {
    expect(dailyStreak([], "2026-11-28")).toBe(0);
    expect(dailyStreak(["2026-11-28"], "2026-11-28")).toBe(1);
    expect(dailyStreak(["2026-11-26", "2026-11-27", "2026-11-28"], "2026-11-28")).toBe(3);
    expect(dailyStreak(["2026-11-26", "2026-11-27"], "2026-11-28")).toBe(2);
    expect(dailyStreak(["2026-11-25", "2026-11-27"], "2026-11-28")).toBe(1);
    expect(dailyStreak(["2026-11-20"], "2026-11-28")).toBe(0);
  });

  it("rolls the daily over at local midnight, not UTC", () => {
    expect(todayKey(new Date(2026, 10, 29, 0, 30))).toBe("2026-11-29");
    expect(todayKey(new Date(2026, 10, 28, 23, 59))).toBe("2026-11-28");
  });

  it("daily gears tighten the turn budget without touching par", () => {
    expect(dailyCap(14, 1)).toBe(20);
    expect(dailyCap(14, 2)).toBe(18);
    expect(dailyCap(14, 3)).toBe(16);
    expect(dailyCap(14, 3)).toBe(challengeCap(14));
    expect(DAILY_GEARS.map((g) => g.slack)).toEqual([6, 4, 2]);
    expect(gearRoman(3)).toBe("Ⅲ");
    expect(gearRoman(null)).toBe("Ⅱ");
    expect(isDailyGear(2)).toBe(true);
    expect(isDailyGear(4)).toBe(false);
  });
});
it("chains unearned challenges after the standard campaign, then settles", () => {
  const all = LEVELS.map(l => l.id);
  const remaining = all.filter((_, i) => i !== 2 && i !== 5);
  expect(nextPuzzle(3, all, remaining)).toBe(5);
  expect(nextPuzzle(6, all, remaining)).toBe(2);
  expect(nextPuzzle(6, all, all)).toBe(-1);
});
