/** Session rules. All time, browser storage and feedback come from the caller. */
import { applyAction, createInitialState } from "../engine/engine";
import type { Action, GameState, LevelData } from "../engine/types";
import { secretFor } from "../levels/secrets";
import { LEVELS } from "../levels";
import { dailyLevelFor } from "../levels/dailyDesigns";
import type { Lang } from "../lib/i18n";
import {
  challengeCap, CHALLENGE_RESTARTS, dailyCap, dailyLevelId, isUnlocked, nextPuzzle,
  type DailyGear, type Mode,
} from "../lib/progress";

interface BoardRun {
  levelId: string;
  state: GameState;
  history: GameState[];
  actions?: Action[];
}

export interface DailySlice extends BoardRun {
  date: string;
  gear: DailyGear;
}

export type Theme = "dark" | "light";
export interface Preferences {
  muted: boolean;
  reduceMotion: boolean;
  theme: Theme;
  language: Lang;
}

export interface Session extends BoardRun, Preferences {
  mode: Mode;
  challengeRestartsLeft: number;
  secrets?: Record<string, BoardRun>;
  secretId?: string;
  daily: DailySlice | null;
  dailyActive: boolean;
  completed: string[];
  inherited?: string[];
  best: Record<string, number>;
  challengeCompleted: string[];
  dailyDone: string[];
  hintsSeen: string[];
}

function fresh(level: LevelData): BoardRun {
  return { levelId: level.id, state: createInitialState(level), history: [], actions: undefined };
}

export function newSession(reduceMotion = false): Session {
  return {
    ...fresh(LEVELS[0]), mode: "standard", challengeRestartsLeft: CHALLENGE_RESTARTS,
    daily: null, dailyActive: false, dailyDone: [],
    best: {}, completed: [], challengeCompleted: [], hintsSeen: [],
    muted: false, reduceMotion, theme: "dark", language: "zh-CN",
  };
}

export function resume(session: Session, today: string): Session {
  const { daily, dailyDone, state, completed } = session;
  const dailyActive = session.dailyActive && daily?.date === today && !dailyDone.includes(today);
  const index = LEVELS.findIndex(l => l.id === session.levelId);
  const next = state.won && completed.includes(session.levelId)
    ? LEVELS[nextPuzzle(index, completed, session.mode === "challenge" ? session.challengeCompleted : undefined)]
    : undefined;
  if (next) {
    return { ...session, ...fresh(next), dailyActive };
  }
  return dailyActive === session.dailyActive ? session : { ...session, dailyActive };
}

export function currentBoard(s: Session, today: string) {
  const levelIndex = LEVELS.findIndex(l => l.id === s.levelId);
  const daily = s.daily?.date === today ? s.daily : null;
  const design = daily && dailyLevelFor(daily.levelId, daily.gear);
  const dailyActive = Boolean(s.dailyActive && design);
  const secret = !dailyActive && s.secretId ? secretFor(s.secretId, s.completed) : undefined;
  const level = secret ?? (dailyActive && design ? design : LEVELS[levelIndex]);
  const run = secret ? s.secrets?.[secret.id] ?? fresh(secret) : dailyActive && daily ? daily : s;
  const { state, history, actions } = run;
  const mode = secret ? "standard" : dailyActive ? "challenge" : s.mode;
  const cap = dailyActive && daily ? dailyCap(level.par, daily.gear) : challengeCap(level.par);
  const lost = mode === "challenge" && !state.won && state.turn >= cap;
  const dailyNeedsRestart = Boolean(daily && design && !daily.state.won &&
    daily.state.turn >= dailyCap(design.par, daily.gear));
  return { levelIndex, level, secret, state, history, actions, mode, cap, lost, dailyActive, daily, dailyNeedsRestart };
}

function include(ids: string[], id: string) {
  return ids.includes(id) ? ids : [...ids, id];
}

/** Only a legal turn can change a board. Its records and quota change atomically. */
export function advance(s: Session, today: string, action: Action) {
  const { level, state, mode, secret, history, lost, dailyActive, daily } = currentBoard(s, today);
  const result = lost ? null : applyAction(level, state, action);
  if (!result?.legal) return { session: s, result, newBest: false };
  if (secret) {
    const run = { levelId: level.id, state: result.state, history: [...history, state] };
    const newBest = result.won && result.state.turn < (s.best[level.id] ?? Infinity);
    const best = newBest ? { ...s.best, [level.id]: result.state.turn } : s.best;
    return { session: { ...s, secrets: { ...s.secrets, [level.id]: run }, best }, result, newBest };
  }
  const log = dailyActive ? daily?.actions : s.actions;
  const actions = mode === "challenge" && (log?.length ?? 0) === state.turn ? [...(log ?? []), action] : undefined;
  if (dailyActive && daily) {
    const session = {
      ...s, daily: { ...daily, state: result.state, actions, history: [] },
      dailyDone: result.won ? include(s.dailyDone, today) : s.dailyDone,
    };
    return { session, result, newBest: false };
  }

  const challenge = mode === "challenge";
  const session = { ...s, state: result.state, actions, history: challenge ? [] : [...s.history, state] };
  if (!result.won) return { session, result, newBest: false };

  const turns = result.state.turn;
  const newBest = turns < (s.best[level.id] ?? Infinity);
  session.completed = include(s.completed, level.id);
  if (newBest) session.best = { ...s.best, [level.id]: turns };
  if (challenge) {
    session.challengeCompleted = include(s.challengeCompleted, level.id);
    session.challengeRestartsLeft = CHALLENGE_RESTARTS;
  }
  return { session, result, newBest };
}

export type Command =
  | { type: "undo"; steps?: number }
  | { type: "restart" | "renew" | "exitDaily" }
  | { type: "retryFrom"; turn: number }
  | { type: "mode"; mode: Mode }
  | { type: "secret"; id: string }
  | { type: "select"; index: number }
  | { type: "daily"; gear: DailyGear }
  | { type: "preferences"; values: Partial<Preferences> };

export function transition(s: Session, today: string, command: Command): Session {
  const { dailyActive, daily, dailyNeedsRestart, level, state, mode, secret, history } = currentBoard(s, today);
  const rewind = (index: number): Session => {
    const frame = { state: history[index], history: history.slice(0, index) };
    if (!secret) return { ...s, ...frame };
    return { ...s, secrets: { ...s.secrets, [secret.id]: { levelId: secret.id, ...frame } } };
  };
  switch (command.type) {
    case "undo": {
      const steps = command.steps ?? 1;
      if (mode === "challenge" || !Number.isSafeInteger(steps) || steps < 1 || steps > history.length) return s;
      return rewind(history.length - steps);
    }
    case "retryFrom": {
      if (dailyActive || mode !== "standard" || !state.won) return s;
      const index = history.findIndex(frame => frame.turn === command.turn);
      if (index < 0) return s;
      return rewind(index);
    }
    case "restart": {
      if (secret) return { ...s, secrets: { ...s.secrets, [secret.id]: fresh(secret) } };
      if (dailyActive && daily) return { ...s, daily: { ...daily, ...fresh(level) } };
      let left = s.challengeRestartsLeft;
      if (mode === "challenge") {
        if (state.won) left = CHALLENGE_RESTARTS;
        else if (state.turn > 0) {
          if (!left) return s;
          left--;
        }
      }
      return { ...s, ...fresh(level), challengeRestartsLeft: left };
    }
    case "renew":
      if (dailyActive || mode !== "challenge") return s;
      return { ...s, ...fresh(level), challengeRestartsLeft: CHALLENGE_RESTARTS };
    case "mode":
      if (secret || dailyActive || mode === command.mode) return s;
      return { ...s, ...fresh(level), mode: command.mode, challengeRestartsLeft: CHALLENGE_RESTARTS };
    case "secret": {
      const target = secretFor(command.id, s.completed);
      if (!target || target === secret) return s;
      const saved = s.secrets?.[target.id];
      const run = saved && !saved.state.won ? saved : fresh(target);
      return { ...resume(s, today), dailyActive: false, secretId: target.id, secrets: { ...s.secrets, [target.id]: run } };
    }
    case "select": {
      const target = LEVELS[command.index];
      if (!target) return s;
      if (target.id === s.levelId) return dailyActive || secret ? { ...s, dailyActive: false, secretId: undefined } : s;
      if (!isUnlocked(command.index, s.completed, s.inherited)) return s;
      return { ...s, ...fresh(target), secretId: undefined, dailyActive: false, challengeRestartsLeft: CHALLENGE_RESTARTS };
    }
    case "daily": {
      const gear = daily?.gear ?? command.gear;
      const design = dailyLevelFor(daily?.levelId ?? dailyLevelId(today), gear);
      if (!design) return s;
      const run = daily && !dailyNeedsRestart ? daily : { ...fresh(design), date: today, gear };
      return { ...s, secretId: undefined, dailyActive: true, daily: run };
    }
    case "exitDaily":
      return s.dailyActive ? { ...s, dailyActive: false } : s;
    case "preferences":
      return { ...s, ...command.values };
  }
}
