import type { AdviceState } from "../hooks/useAdvice";
import type { Game } from "../hooks/useGame";
import { useI18n } from "../lib/i18n";
import { gearRoman } from "../lib/progress";
import { HintBar } from "./HintBar";

interface Props {
  game: Game;
  hint: () => void;
  advice: AdviceState | null;
  results: () => void;
}

export function BoardTools({ game, hint, advice, results }: Props) {
  const { t, tf } = useI18n();
  const { state, level, dailyActive, dailyDate, dailyGear, mode, cap, lost } = game;
  const over = state.won || lost;
  const record = game.best[level.id];
  const label = advice ? t("收起提示") : t("提示");
  return (
    <div className="board-meta">
      <div className="board-status">
        <span className="benchmark">
          {dailyActive && <>
            <span className="sr-only">{tf("每日挑战 · {date} · 档位 {gear}", { date: dailyDate ?? "", gear: gearRoman(dailyGear) })}</span>
            <span aria-hidden>{gearRoman(dailyGear)} · </span>
          </>}
          {mode === "standard" ? tf("最短 {n}", { n: level.par }) : tf("剩余 {n} 步", { n: Math.max(0, cap - state.turn) })}
          {!dailyActive && record !== undefined && <span className="personal-best">{tf("最佳 {n}", { n: record })}</span>}
        </span>
        <div className="hint-zone">
          <HintBar flash={game.flash} advice={advice} onRewind={game.undo} />
        </div>
      </div>
      {over ? (
        <button type="button" className="board-tool" onClick={results}>{t("查看结果")}</button>
      ) : mode === "standard" && (
        <button type="button" className="board-tool ask-hint" aria-pressed={Boolean(advice)}
          aria-busy={advice?.kind === "loading"} aria-label={label} title={label}
          aria-keyshortcuts="H" onClick={hint}>
          <svg viewBox="0 0 24 24" width="19" height="19" stroke="currentColor" strokeWidth="1.8" fill="none" strokeLinecap="round" aria-hidden>
            <path d="M9 16v-1C9 12 5 12 5 8a7 7 0 0 1 14 0c0 4-4 4-4 7v1ZM9 19h6m-5 3h4"/>
          </svg>
        </button>
      )}
      {dailyActive && <button type="button" className="board-tool daily-exit" onClick={game.exitDaily}>{t("← 返回战役")}</button>}
    </div>
  );
}
