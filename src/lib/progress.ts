/** Progression rules: medals, unlocks, chapter grouping. Pure — shared by UI and tests. */
import { LEVELS } from "../levels";
import type { LevelData } from "../engine/types";

export type Medal = "gold" | "silver" | "bronze";

export const CHAPTERS: { id: number; name: string; tagline: string }[] = [
  { id: 1, name: "启程", tagline: "借出、乘坐与回收" },
  { id: 2, name: "进阶", tagline: "让路、预借与双键" },
  { id: 3, name: "大师", tagline: "联动、换向与回收" },
  { id: 4, name: "极境", tagline: "三键、错位与接力" },
  { id: 5, name: "绝径", tagline: "绕行、逆转与归位" },
];

/** gold = exactly par, silver = par+2 or better, bronze = completed. */
export function medalFor(best: number | undefined, par: number): Medal | null {
  if (best === undefined) return null;
  if (best <= par) return "gold";
  if (best <= par + 2) return "silver";
  return "bronze";
}

/** Keep two unfinished puzzles available after the introduction. Previously
 * opened boards are never relocked when a campaign is reordered. */
export function isUnlocked(index: number, completed: string[], inherited: string[] = []): boolean {
  const level = LEVELS[index];
  if (!level) return false;
  if (completed.includes(level.id) || inherited.includes(level.id) || index === 0) return true;
  if (!completed.includes(LEVELS[0].id)) return false;
  let open = 0;
  for (let i = 0; i < index; i++) {
    if (!completed.includes(LEVELS[i].id) && ++open === 2) return false;
  }
  return true;
}

/** Fill any skipped puzzle before moving on to a fresh chapter. */
export function nextPuzzle(index: number, completed: string[], challengeCompleted?: string[]): number {
  // After a full clear, a challenge replay should lead to the next unearned
  // challenge badge instead of reopening the settlement after every win.
  if (challengeCompleted && completed.length === LEVELS.length) {
    const missing = (l: typeof LEVELS[number]) => !challengeCompleted.includes(l.id);
    const ahead = LEVELS.findIndex((l, i) => i > index && missing(l));
    return ahead < 0 ? LEVELS.findIndex(missing) : ahead;
  }
  const first = LEVELS.findIndex(l => !completed.includes(l.id));
  if (first < 0) return -1;
  const next = index + 1;
  return LEVELS[next]?.chapter === LEVELS[first].chapter &&
    !completed.includes(LEVELS[next].id) && isUnlocked(next, completed) ? next : first;
}

export function chapterLevels(chapter: number): { level: LevelData; index: number }[] {
  return LEVELS.map((level, index) => ({ level, index })).filter((x) => x.level.chapter === chapter);
}

export function chapterStats(chapter: number, completed: string[], best: Record<string, number>) {
  const entries = chapterLevels(chapter);
  const done = entries.filter((x) => completed.includes(x.level.id)).length;
  const gold = entries.filter((x) => medalFor(best[x.level.id], x.level.par) === "gold").length;
  return { total: entries.length, done, gold };
}

export function campaignStats(completed: string[], best: Record<string, number>) {
  const gold = LEVELS.filter((l) => medalFor(best[l.id], l.par) === "gold").length;
  const silver = LEVELS.filter((l) => medalFor(best[l.id], l.par) === "silver").length;
  const bronze = LEVELS.filter((l) => medalFor(best[l.id], l.par) === "bronze").length;
  return { total: LEVELS.length, done: completed.length, gold, silver, bronze };
}

export const MEDAL_LABEL: Record<Medal, string> = {
  gold: "金牌 · 恰好最短",
  silver: "银牌 · 接近最短",
  bronze: "铜牌 · 完成通关",
};

/** Challenge mode: no undo, a hard turn budget of par + 2, and three restarts per attempt. */
export function challengeCap(par: number): number {
  return par + 2;
}

/** Free level restarts inside one challenge attempt; the fourth attempt ends the run. */
export const CHALLENGE_RESTARTS = 3;

export type Mode = "standard" | "challenge";

/** Daily gears: the same no-undo rule at three tightening turn budgets. */
export type DailyGear = 1 | 2 | 3;

export const DAILY_GEARS: { id: DailyGear; roman: string; name: string; slack: number; tag: string }[] = [
  { id: 1, roman: "Ⅰ", name: "余裕", slack: 6, tag: "加桥设计 · 六步余量" },
  { id: 2, roman: "Ⅱ", name: "交锋", slack: 4, tag: "基准设计 · 四步余量" },
  { id: 3, roman: "Ⅲ", name: "极限", slack: 2, tag: "撤桥设计 · 两步余量" },
];

export function isDailyGear(v: unknown): v is DailyGear {
  return v === 1 || v === 2 || v === 3;
}

export function dailyCap(par: number, gear: DailyGear): number {
  return par + (DAILY_GEARS.find((g) => g.id === gear)?.slack ?? 4);
}

export function gearRoman(gear: DailyGear | null | undefined): string {
  return DAILY_GEARS.find((g) => g.id === gear)?.roman ?? "Ⅱ";
}

/** Fixed handcrafted daily boards — date-seeded, never random-generated.
 *  The order is the rotation itself: 2026-11-29 has always been d3 and stays d3
 *  after the pool grew to 18, so extending the pool never switches a day in
 *  progress. New boards join the tail of the cycle. */
export const DAILY_POOL = [
  "d7", "d8", "d9", "d10", "d11", "d12", "d13", "d14", "d15",
  "d16", "d1", "d2", "d17", "d18", "d3", "d4", "d5", "d6",
];

export function todayKey(now = new Date()): string {
  // Local calendar day: the daily must roll over at the player's midnight, not UTC's.
  const m = String(now.getMonth() + 1).padStart(2, "0");
  const d = String(now.getDate()).padStart(2, "0");
  return `${now.getFullYear()}-${m}-${d}`;
}

export function dailyLevelId(dateKey: string): string {
  const days = Math.floor(Date.parse(`${dateKey}T00:00:00Z`) / 86400000);
  return DAILY_POOL[((days % DAILY_POOL.length) + DAILY_POOL.length) % DAILY_POOL.length];
}

/** Consecutive completed days ending today (or yesterday, if today is still open). */
export function dailyStreak(done: string[], today = todayKey()): number {
  const set = new Set(done);
  let cursor = Date.parse(`${today}T00:00:00Z`);
  if (!set.has(today)) cursor -= 86400000;
  let streak = 0;
  while (set.has(new Date(cursor).toISOString().slice(0, 10))) {
    streak += 1;
    cursor -= 86400000;
  }
  return streak;
}