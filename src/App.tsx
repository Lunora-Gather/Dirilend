/** DIRILEND · 借向而行 — game shell.
 *  Opens directly into play (or the restored save). The board is the center. */
import { type CSSProperties, useCallback, useEffect, useMemo, useRef, useState } from "react";
import { TopBar } from "./components/TopBar";
import { firstCrossing } from "./game/lesson";
import { BoardTools } from "./components/BoardTools";
import { useAdvice } from "./hooks/useAdvice";
import { Replay } from "./components/Replay";
import { Board } from "./components/Board";
import { CompletionModal } from "./components/CompletionModal";
import { Controls } from "./components/Controls";
import { DailyModal } from "./components/DailyModal";
import { LevelSelect } from "./components/LevelSelect";
import { LoseOverlay } from "./components/LoseOverlay";
import { ModeConfirmModal, ModeSwitch } from "./components/ModeSwitch";
import { RulesModal } from "./components/RulesModal";
import { RunOverModal } from "./components/RunOverModal";
import { DemoModal, Settings } from "./components/Settings";
import { TrayPanel } from "./components/TrayPanel";
import { WinOverlay } from "./components/WinOverlay";
import { inTrayRange } from "./engine/engine";
import { DIR_ARROWS, type Action, type Dir, type TrayAction } from "./engine/types";
import { useGameInput } from "./hooks/useGameInput";
import { useGame, type Game } from "./hooks/useGame";
import { type Mode } from "./lib/progress";
import { LanguageContext, useI18n } from "./lib/i18n";
import { SECRETS, alternateRoom } from "./levels/secrets";
import { LEVELS } from "./levels";

type ModalKind = "replay" | "levels" | "settings" | "demo" | "rules" | "daily" | "completion" | "runOver" | "modeConfirm" | null;

export default function App() {
  const game = useGame();
  return <LanguageContext.Provider value={game.language}><GameScreen game={game} /></LanguageContext.Provider>;
}

function GameScreen({ game }: { game: Game }) {
  const { lang, t, tf } = useI18n();
  const { level, levelIndex, state } = game;

  const [previewAction, setPreviewAction] = useState<Action | null>(null);
  const [selectedTrayId, setSelectedTrayId] = useState<string | null>(null);
  const [armed, setArmed] = useState<TrayAction | null>(null);
  const [modal, setModal] = useState<ModalKind>(null);
  const [winDismissed, setWinDismissed] = useState(false);
  const [lossDismissed, setLossDismissed] = useState(false);
  const [pendingMode, setPendingMode] = useState<Mode | null>(null);
  // Keyboard shortcuts have no :active state on the on-screen controls, so the
  // matching button echoes the press instead.
  const [pressed, setPressed] = useState<{ id: string; seq: number } | null>(null);
  const pressSeq = useRef(0);

  const echo = useCallback((id: string) => {
    pressSeq.current += 1;
    setPressed({ id, seq: pressSeq.current });
  }, []);

  const isTouch = useMemo(
    () => typeof window !== "undefined" && window.matchMedia("(hover: none)").matches,
    [],
  );

  const guide = useAdvice(game, game.mode === "standard" && !state.won && !modal);
  const suggestion = guide.advice?.kind === "step" ? guide.advice.action : null;
  const trayAdvice = suggestion && "trayId" in suggestion ? suggestion : null;
  const suggestedTray = trayAdvice?.trayId;
  const cue = suggestion?.type === "move" ? suggestion.dir : suggestion?.type;
  const preview = previewAction ?? suggestion;
  const toggleHint = () => {
    game.clearFlash();
    setArmed(null);
    setPreviewAction(null);
    guide.toggle();
  };
  const lesson = game.firstLesson ? firstCrossing(state, Boolean(selectedTrayId)) : undefined;
  const previewResult = useMemo(
    () => (preview && !state.won && !game.lost ? game.preview(preview) : null),
    [preview, state.won, game.lost, game.preview],
  );

  const nearby = state.won || game.lost ? [] : state.trays.filter(tray => inTrayRange(state, tray));
  const selectedTray = nearby.find(tray => tray.id === selectedTrayId);
  const suggested = nearby.find(tray => tray.id === suggestedTray);
  const nextTray = selectedTray
    ? nearby[(nearby.indexOf(selectedTray) + 1) % nearby.length]
    : suggested ?? nearby[0];

  const dispatch = useCallback(
    (action: Action) => {
      setPreviewAction(null);
      setArmed(null);
      game.dispatch(action);
    },
    [game.dispatch],
  );

  // A restart in challenge mode spends one of three restarts; with none left the
  // attempt is over, so the restart turns into an end-of-run dialog.
  const attemptRestart = useCallback(() => {
    setPreviewAction(null);
    setArmed(null);
    if (!game.restart()) {
      setLossDismissed(true);
      setModal("runOver");
    }
  }, [game.restart]);

  const renewChallenge = useCallback(() => {
    game.renewChallenge();
    setModal(null);
    setSelectedTrayId(null);
    setArmed(null);
    setPreviewAction(null);
  }, [game.renewChallenge]);

  const requestModeChange = useCallback(
    (next: Mode) => {
      if (game.dailyActive || next === game.mode) {
        game.setMode(next);
        return;
      }
      if (state.turn > 0) {
        setPendingMode(next);
        setModal("modeConfirm");
        return;
      }
      game.setMode(next);
    },
    [game.dailyActive, game.mode, game.setMode, state.turn],
  );

  const confirmModeChange = useCallback(() => {
    if (!pendingMode) return;
    game.setMode(pendingMode);
    setPendingMode(null);
    setModal(null);
    setSelectedTrayId(null);
    setArmed(null);
    setPreviewAction(null);
  }, [game.setMode, pendingMode]);

  const closeModeConfirm = useCallback(() => {
    setPendingMode(null);
    setModal(null);
  }, []);

  useEffect(() => {
    setSelectedTrayId(null);
    setArmed(null);
    setPreviewAction(null);
  }, [level.id, game.dailyDate]);

  // Drop tray selection / armed option when the situation changes.
  useEffect(() => {
    setArmed(null);
    setPreviewAction(null);
    if (selectedTrayId) {
      const tray = state.trays.find((t) => t.id === selectedTrayId);
      if (!tray || !inTrayRange(state, tray) || state.won || game.lost) setSelectedTrayId(null);
    }
  }, [state, selectedTrayId, game.lost, modal]);

  useEffect(() => {
    if (!state.won) setWinDismissed(false);
    if (!game.lost) setLossDismissed(false);
  }, [state.won, game.lost]);

  // Theme lives on <html> so the body background, scrollbars and form controls
  // follow too; the meta theme-color keeps the mobile browser chrome in sync.
  useEffect(() => {
    document.documentElement.dataset.theme = game.theme;
    document
      .querySelector('meta[name="theme-color"]')
      ?.setAttribute("content", getComputedStyle(document.documentElement).getPropertyValue("--site-bg").trim());
  }, [game.theme]);

  // Language drives the document lang and title so tabs and assistive tech follow.
  useEffect(() => {
    document.documentElement.lang = lang;
    document.title = `DIRILEND · ${t("借向而行")}`;
  }, [lang, t]);

  const handleTrayClick = useCallback(
    (trayId: string) => {
      if (state.won || game.lost) return;
      setArmed(null);
      setPreviewAction(null);
      const tray = state.trays.find((t) => t.id === trayId);
      if (!tray) return;
      if (!inTrayRange(state, tray)) {
        game.notify({ text: t("请靠近托盘"), trayId, kind: "info" });
        return;
      }
      setSelectedTrayId((cur) => (cur === trayId ? null : trayId));
    },
    [state, game.lost, game.notify, t],
  );

  const handleLentClick = useCallback(
    (dir: Dir) => {
      const owner = state.trays.find((t) => t.key === dir);
      if (owner && inTrayRange(state, owner)) {
        setArmed(null);
        setPreviewAction(null);
        setSelectedTrayId(owner.id);
        return;
      }
      game.notify({
        text: tf("{arrow} 已借给托盘 {id}", { arrow: DIR_ARROWS[dir], id: owner?.id ?? "?" }),
        trayId: owner?.id,
        kind: "info",
      });
    },
    [state, game.notify, tf],
  );

  useGameInput({
    game, dispatch, echo, attemptRestart, selectedTrayId,
    modalOpen: Boolean(modal),
    hint: toggleHint,
    selectTray: id => {
      setSelectedTrayId(id);
      setArmed(null);
      setPreviewAction(null);
    },
    escape: () => {
      guide.close();
      if (!modal) {
        if (game.lost) setLossDismissed(true);
        else if (state.won) setWinDismissed(true);
      }
      setModal(null);
      setSelectedTrayId(null);
      setArmed(null);
      setPreviewAction(null);
    },
  });

  const openReplay = game.frames.length > 1 ? () => setModal("replay") : undefined;
  useEffect(() => {
    if (modal === "replay" && game.frames.length < 2) setModal(null);
  }, [modal, game.frames]);

  const unlocked = game.chapterCleared && SECRETS.find(l => l.chapter === level.chapter);
  const exitSecret = () => game.selectLevel(levelIndex);
  const showWin = state.won && !winDismissed && !modal;

  return (
    <div className={`app ${game.reduceMotion ? "reduce-motion" : ""}`}>
      <TopBar game={game} open={setModal} />

      <main className="stage">
        <div className="cockpit" style={{ "--cols": level.width, "--ratio": level.width / level.height } as CSSProperties}
          data-shallow={level.height <= 2 || undefined}
          data-cue={cue}
          data-lesson={!guide.advice && !game.flash && !armed && !modal ? lesson : undefined}>
          <div className="playfield">
            <div className="board-column">
              <BoardTools
                game={game}
                hint={toggleHint}
                advice={guide.advice}
                results={() => {
                  setLossDismissed(false);
                  setWinDismissed(false);
                }}
              />
              <div className="board-zone">
                <Board
                  level={level}
                  state={state}
                  preview={previewResult}
                  lastEvents={game.lastEvents}
                  flashTrayId={game.flash?.trayId ?? suggestedTray}
                  selectedTrayId={selectedTrayId}
                  nudge={game.nudge}
                  disabled={state.won || game.lost}
                  onTrayClick={handleTrayClick}
                />
              </div>
            </div>
          </div>
          <div className="deck">
            <aside className="hud hud-right">
              <div className="deck-tools">
                {game.secret
                  ? <ModeSwitch secret mode={level.noWait ? "challenge" : "standard"} locked={false}
                      onChange={mode => {
                        if ((mode === "challenge") !== Boolean(level.noWait)) game.enterSecret(alternateRoom(level).id);
                      }} />
                  : <ModeSwitch mode={game.mode} locked={game.dailyActive} onChange={requestModeChange} />}
                {nextTray && !selectedTray && (
                  <button type="button" className={`board-tool nearby tool-${nextTray.kind}`}
                    onClick={() => handleTrayClick(nextTray.id)} aria-label={tf("选择附近托盘 {id}", { id: nextTray.id })}>
                    <span aria-hidden>{nextTray.key ? DIR_ARROWS[nextTray.key] : nextTray.kind === "H" ? "↔" : "↕"}</span>
                    {tf("托盘 {id}", { id: nextTray.id })}
                  </button>
                )}
              </div>
              <div className="panel-zone">
                {selectedTray ? (
                  <TrayPanel
                    state={state}
                    tray={selectedTray}
                    cycle={nearby.length > 1 ? () => handleTrayClick(nextTray.id) : undefined}
                    suggestion={armed ? null : trayAdvice}
                    linked={level.linked}
                    armed={armed}
                    isTouch={isTouch}
                    onArm={action => {
                      setArmed(action);
                      setPreviewAction(action);
                    }}
                    onOption={dispatch}
                    onPreview={setPreviewAction}
                    onClose={() => {
                      setSelectedTrayId(null);
                      setArmed(null);
                      setPreviewAction(null);
                    }}
                  />
                ) : null}
              </div>
              <Controls
                disabled={state.won || game.lost}
                noWait={level.noWait}
                transfer={game.lastEvents?.lent?.dir ?? game.lastEvents?.recovered?.dir}
                trays={state.trays}
                onLentClick={handleLentClick}
                canUndo={game.canUndo}
                restartsLeft={game.restartsLeft}
                restartsCap={game.restartsCap}
                pressed={pressed}
                onAction={dispatch}
                onUndo={() => game.undo()}
                onRestart={attemptRestart}
                onPreview={setPreviewAction}
              />
            </aside>
          </div>
        </div>
      </main>

      {game.lost && !lossDismissed && !modal && (
        <LoseOverlay
          level={level}
          turns={state.turn}
          cap={game.cap}
          restartsLeft={game.restartsLeft}
          onReplay={openReplay}
          onRetry={attemptRestart}
          onRenew={renewChallenge}
          onLevels={() => setModal("levels")}
          onClose={() => setLossDismissed(true)}
        />
      )}
      {modal === "runOver" && (
        <RunOverModal
          level={level}
          onRenew={renewChallenge}
          onLevels={() => setModal("levels")}
          onClose={() => setModal(null)}
        />
      )}
      {modal === "modeConfirm" && pendingMode && (
        <ModeConfirmModal mode={pendingMode} onConfirm={confirmModeChange} onClose={closeModeConfirm} />
      )}
      {showWin && (
        <WinOverlay
          level={level}
          turns={state.turn}
          best={game.best[level.id]}
          newBest={game.newBest}
          improvement={game.improvement}
          chapterCleared={game.chapterCleared}
          unlock={unlocked ? { label: tf("秘境 · {name}", { name: t(unlocked.name) }), open: () => game.enterSecret(unlocked.id) }
            : game.secret && !level.noWait ? { label: t("不等待"), open: () => game.enterSecret(alternateRoom(level).id) }
            : undefined}
          exitSecret={game.secret ? exitSecret : undefined}
          hasNext={game.nextIndex >= 0}
          challenge={game.mode === "challenge"}
          daily={game.dailyActive}
          dailyGear={game.dailyGear}
          campaignDone={game.campaignDone && game.nextIndex < 0}
          onReplay={openReplay}
          onRetry={game.restart}
          onNext={() => game.selectLevel(game.nextIndex)}
          onExitDaily={() => {
            game.exitDaily();
            setWinDismissed(true);
          }}
          onLevels={() => {
            setWinDismissed(true);
            setModal("levels");
          }}
          onCompletion={() => {
            setWinDismissed(true);
            setModal("completion");
          }}
          onClose={() => setWinDismissed(true)}
        />
      )}
      {modal === "replay" && game.frames.length > 1 && (
        <Replay level={level} frames={game.frames} onClose={() => setModal(null)}
          onRetryFrom={game.mode === "standard" && state.won ? turn => {
            if (game.retryFrom(turn)) setModal(null);
          } : undefined}
        />
      )}
      {modal === "levels" && (
        <LevelSelect
          currentId={LEVELS[levelIndex].id}
          secretId={game.secret?.id}
          onSecret={id => {
            game.enterSecret(id);
            setModal(null);
          }}
          inherited={game.inherited}
          confirmChange={game.campaignInProgress}
          completed={game.completed}
          best={game.best}
          challengeCompleted={game.challengeCompleted}
          campaignDone={game.campaignDone}
          onCompletion={() => setModal("completion")}
          onSelect={(i) => {
            game.selectLevel(i);
            setModal(null);
          }}
          onClose={() => setModal(null)}
        />
      )}
      {modal === "settings" && (
        <Settings
          dark={game.theme === "dark"}
          setDark={dark => game.setTheme(dark ? "dark" : "light")}
          muted={game.muted}
          setMuted={game.setMuted}
          reduceMotion={game.reduceMotion}
          setReduceMotion={game.setReduceMotion}
          saveAvailable={game.saveAvailable}
          language={game.language}
          setLanguage={game.setLanguage}
          onOpenDemo={() => setModal("demo")}
          onClose={() => setModal(null)}
        />
      )}
      {modal === "demo" && <DemoModal onClose={() => setModal("settings")} />}
      {modal === "rules" && <RulesModal level={level} challenge={game.mode === "challenge"}
        daily={game.dailyActive} reduceMotion={game.reduceMotion} onClose={() => setModal(null)} />}
      {modal === "daily" && (
        <DailyModal
          today={game.today}
          doneToday={game.dailyDoneToday}
          inProgress={game.dailyStartedToday}
          needsRestart={game.dailyNeedsRestart}
          lockedGear={game.dailyGear}
          onStart={(gear) => {
            if (game.dailyDoneToday) setWinDismissed(true);
            game.startDaily(gear);
            setModal(null);
          }}
          onClose={() => setModal(null)}
        />
      )}
      {modal === "completion" && (
        <CompletionModal
          completed={game.completed}
          best={game.best}
          challengeCompleted={game.challengeCompleted}
          streak={game.dailyStreak}
          onClose={() => setModal(null)}
          onLevels={() => setModal("levels")}
        />
      )}
    </div>
  );
}
