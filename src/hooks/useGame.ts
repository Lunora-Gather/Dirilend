/** React adapter for the session. Audio, tutorials and transient feedback live here. */
import { useCallback, useEffect, useMemo, useRef, useState, useSyncExternalStore } from "react";
import { applyAction, linkPowered } from "../engine/engine";
import { type Action, type ActionResult, type Dir, type TurnEvents } from "../engine/types";
import { replayActions, replayHistory } from "../game/replay";
import { currentBoard, type Command, type Theme } from "../game/session";
import { LEVELS } from "../levels";
import { createSessionStore } from "../lib/sessionStore";
import { SAVE_KEY } from "../lib/storage";
import { challengeCap, CHALLENGE_RESTARTS, dailyStreak, nextPuzzle, type DailyGear, type Mode } from "../lib/progress";
import { translate, type Lang } from "../lib/i18n";
import { useAudio } from "./useAudio";
import { useLocalDay } from "./useLocalDay";

export interface Flash {
  text: string;
  trayId?: string;
  kind: "info" | "warn";
  announceOnly?: boolean;
  /** Bumped on every new flash, so a repeated message still replays its entry. */
  seq: number;
}

/** One-shot board feedback for the last action: a refused move, or a turn that
 *  passed without anything moving. Keyed by `seq` so repeats replay. */
export interface Nudge {
  kind: "bump" | "wait";
  dir?: Dir;
  seq: number;
}

export const ILLEGAL_TEXT: Record<string, string> = {
  "wait-disabled": "本局不能等待",
  "gate-closed": "先借出门上的方向键",
  "key-not-held": "方向键已借出",
  "out-of-bounds": "前方是棋盘之外",
  wall: "前方是墙壁",
  "void-no-tray": "需乘托盘过虚空",
  "tray-occupied-key": "托盘已持键",
  "tray-empty": "托盘未持键",
  "incompatible-key": "方向与托盘不符",
  "out-of-range": "请靠近托盘",
  "no-such-tray": "没有这台托盘",
  "already-won": "本关已完成",
};

export function useGame() {
  const today = useLocalDay();
  const [store] = useState(() => createSessionStore(today));
  const { session, saveAvailable } = useSyncExternalStore(store.subscribe, store.getSnapshot);
  const send = useCallback((command: Command) => store.send(command, today), [store, today]);
  const {
    language, muted, reduceMotion, theme, completed, best,
    challengeCompleted, dailyDone, challengeRestartsLeft: restartsLeft,
  } = session;
  const {
    level, levelIndex, state, history, actions, daily, dailyActive, dailyNeedsRestart,
    cap, lost, secret, mode: effectiveMode,
  } = useMemo(() => currentBoard(session, today), [session, today]);
  const [flash, setFlash] = useState<Flash | null>(null);
  const [nudge, setNudge] = useState<Nudge | null>(null);
  const [lastEvents, setLastEvents] = useState<TurnEvents | null>(null);
  const [finish, setFinish] = useState<{ newBest: boolean; improvement: number; chapterCleared: boolean } | null>(null);

  const play = useAudio(muted);
  const flashTimer = useRef<number | undefined>(undefined);
  const flashSeq = useRef(0);
  const nudgeSeq = useRef(0);

  const showFlash = useCallback((f: Omit<Flash, "seq">) => {
    window.clearTimeout(flashTimer.current);
    flashSeq.current += 1;
    setFlash({ ...f, seq: flashSeq.current });
    flashTimer.current = window.setTimeout(() => setFlash(null), 2200);
  }, []);

  const showNudge = useCallback((kind: Nudge["kind"], dir?: Dir) => {
    nudgeSeq.current += 1;
    setNudge({ kind, dir, seq: nudgeSeq.current });
  }, []);

  const clearFeedback = useCallback(() => {
    setLastEvents(null);
    setFinish(null);
    setFlash(null);
    setNudge(null);
  }, []);

  useEffect(() => {
    store.initialize();
    const onStorage = (event: StorageEvent) => {
      if (event.key !== SAVE_KEY || !event.newValue || !store.sync(today)) return;
      clearFeedback();
      showFlash({ text: translate(store.getSnapshot().session.language, "已同步另一标签页的进度"), kind: "info" });
    };
    window.addEventListener("storage", onStorage);
    return () => window.removeEventListener("storage", onStorage);
  }, [store, today, clearFeedback, showFlash]);

  useEffect(() => {
    if (!session.dailyActive || session.daily?.date === today) return;
    if (send({ type: "exitDaily" })) {
      clearFeedback();
      showFlash({ text: translate(language, "每日挑战已更新"), kind: "info" });
    }
  }, [session.dailyActive, session.daily, today, send, clearFeedback, showFlash, language]);

  const firstLesson = level.id === "l01" && effectiveMode === "standard" &&
    !completed.includes(level.id) && !session.hintsSeen.includes("first-crossing") &&
    !session.hintsSeen.includes("lend");

  useEffect(() => {
    if (lost) play("lose");
  }, [lost, play]);

  const dispatch = useCallback(
    (action: Action): ActionResult | null => {
      if (lost) {
        play("invalid");
        showFlash({ text: translate(language, "回合已用尽"), kind: "warn" });
        return null;
      }
      const { result, newBest } = store.play(action, today);
      if (!result) return null;
      if (!result.legal) {
        play("invalid");
        // The board has to show the refusal too: a flash alone reads as a frozen
        // game when the player keeps pushing into the same wall.
        if (action.type === "move") showNudge("bump", action.dir);
        let trayId: string | undefined;
        if (result.reason === "key-not-held" && action.type === "move") {
          trayId = state.trays.find((t) => t.key === action.dir)?.id;
        }
        showFlash({
          text: translate(language, ILLEGAL_TEXT[result.reason ?? ""] ?? "这一步不合法"),
          trayId,
          // Walking into a solid edge already gives a directional bump.
          announceOnly: result.reason === "out-of-bounds" || result.reason === "wall",
          kind: "warn",
        });
        return result;
      }

      setFlash(null);
      setNudge(null);
      setLastEvents(result.events);
      const ev = result.events;
      const { player } = result.state;
      if (!result.won && (ev.playerMove || ev.playerRode) && player.x === level.exit.x && player.y === level.exit.y) {
        showFlash({ text: translate(language, "收回全部方向键才能通关。"), kind: "warn" });
      }
      if (result.won) {
        const chapterCleared = !secret && !dailyActive && !completed.includes(level.id) &&
          LEVELS.every(l => l.chapter !== level.chapter || l.id === level.id || completed.includes(l.id));
        const improvement = newBest && best[level.id] ? best[level.id] - result.state.turn : 0;
        setFinish({ newBest, improvement, chapterCleared });
        play(chapterCleared ? "chapter" : "win");
      } else if (ev.lent && level.gates?.some(g => g.dir === ev.lent?.dir)) {
        play("gate");
      } else if (ev.lent && level.linked?.includes(ev.lent.trayId) && linkPowered(level, result.state)) {
        play("link");
      } else if (ev.lent) {
        play("lend");
      } else if (ev.recovered) {
        play("recover");
      } else if (ev.playerRode) {
        play("ride");
      } else if (ev.blocked.length > 0) {
        play("blocked");
      } else if (ev.playerMove) {
        play("move");
      } else {
        play("wait");
        // Nothing moved, so without this the only sign a turn passed is the counter.
        if (action.type === "wait") showNudge("wait");
      }
      return result;
    },
    [store, today, language, state, lost, play, showFlash, level, dailyActive, secret, completed, best, showNudge],
  );

  const undo = useCallback((steps = 1) => {
    if (effectiveMode === "challenge") {
      play("invalid");
      showFlash({ text: translate(language, "挑战模式不能撤销。"), kind: "warn" });
    } else if (send({ type: "undo", steps })) {
      clearFeedback();
      play("undo");
    }
  }, [effectiveMode, send, language, clearFeedback, play, showFlash]);

  const navigate = useCallback((command: Command) => {
    const changed = send(command);
    if (changed) clearFeedback();
    return changed;
  }, [send, clearFeedback]);

  const restart = useCallback(() => {
    const changed = navigate({ type: "restart" });
    if (!changed) play("invalid");
    return changed;
  }, [navigate, play]);

  const setMode = useCallback((mode: Mode) => {
    if (!dailyActive) navigate({ type: "mode", mode });
  }, [dailyActive, navigate]);

  /** Next-turn preview — the exact same engine call as live execution. */
  const preview = useCallback(
    (action: Action): ActionResult => applyAction(level, state, action),
    [level, state],
  );

  useEffect(
    () => () => {
      window.clearTimeout(flashTimer.current);
    },
    [],
  );

  const frames = useMemo(() => {
    if (!state.won && !lost) return [];
    if (actions) return replayActions(level, state, actions);
    return replayHistory(level, state, history.slice(-400));
  }, [level, state, history, actions, lost]);

  return {
    level,
    levelIndex,
    campaignInProgress: session.state.turn > 0 && !session.state.won &&
      (session.mode === "standard" || session.state.turn < challengeCap(LEVELS[levelIndex].par)),
    state,
    frames,
    history,
    dispatch,
    undo,
    restart,
    renewChallenge: () => navigate({ type: "renew" }),
    /** Restarts left in the current campaign challenge attempt; null outside it. */
    restartsLeft: effectiveMode === "challenge" && !dailyActive ? restartsLeft : null,
    restartsCap: CHALLENGE_RESTARTS,
    inherited: session.inherited,
    secret,
    enterSecret: (id: string) => navigate({ type: "secret", id }),
    nextIndex: state.won && !secret && !dailyActive ? nextPuzzle(levelIndex, completed, effectiveMode === "challenge" ? challengeCompleted : undefined) : -1,
    retryFrom: (turn: number) => navigate({ type: "retryFrom", turn }),
    selectLevel: (index: number) => navigate({ type: "select", index }),
    preview,
    canUndo: history.length > 0 && effectiveMode !== "challenge",
    completed,
    best,
    newBest: finish?.newBest ?? false,
    improvement: finish?.improvement ?? 0,
    chapterCleared: finish?.chapterCleared ?? false,
    muted,
    setMuted: (muted: boolean) => send({ type: "preferences", values: { muted } }),
    reduceMotion,
    setReduceMotion: (reduceMotion: boolean) => send({ type: "preferences", values: { reduceMotion } }),
    theme,
    setTheme: (theme: Theme) => send({ type: "preferences", values: { theme } }),
    language,
    setLanguage: (language: Lang) => send({ type: "preferences", values: { language } }),
    saveAvailable,
    firstLesson,
    flash,
    nudge,
    notify: showFlash,
    clearFlash: () => setFlash(null),
    lastEvents,
    mode: effectiveMode,
    setMode,
    cap,
    lost,
    dailyActive,
    dailyDate: dailyActive ? today : null,
    // A today slice exists even after leaving the daily back to the campaign;
    // the modal must keep reporting "in progress" and lock the gear.
    dailyStartedToday: Boolean(daily),
    dailyGear: daily?.gear ?? null,
    dailyDone,
    dailyStreak: dailyStreak(dailyDone, today),
    dailyDoneToday: dailyDone.includes(today),
    dailyNeedsRestart,
    startDaily: (gear: DailyGear = 2) => navigate({ type: "daily", gear }),
    exitDaily: () => navigate({ type: "exitDaily" }),
    challengeCompleted,
    campaignDone: completed.length === LEVELS.length,
    today,
  };
}

export type Game = ReturnType<typeof useGame>;
export type { Dir };