import { inTrayRange } from "../engine/engine";
import { DIR_ARROWS } from "../engine/types";
import type { Game } from "../hooks/useGame";
import { useI18n } from "../lib/i18n";
import { gearRoman } from "../lib/progress";

interface Props {
  game: Game;
  selected: string | null;
  select: (id: string) => void;
  hint: () => void;
  showingHint: boolean;
  results: () => void;
}

export function BoardTools({ game, selected, select, hint, showingHint, results }: Props) {
  const { t, tf } = useI18n();
  const { state, level, dailyActive, dailyDate, dailyGear, mode, cap, lost } = game;
  const over = state.won || lost;
  const nearby = state.trays.filter(tray => inTrayRange(state, tray));
  const index = nearby.findIndex(tray => tray.id === selected);
  const next = nearby.length ? nearby[(index + 1) % nearby.length] : undefined;
  const record = game.best[level.id];
  return (
    <div className="board-meta">
      <span className="benchmark">
        {dailyActive ? <>
          <span className="sr-only">{tf("每日挑战 · {date} · 档位 {gear}", { date: dailyDate ?? "", gear: gearRoman(dailyGear) })}</span>
          <span aria-hidden>{gearRoman(dailyGear)} · </span>
        </> : null}
        {mode === "standard" ? tf("最短 {n}", { n: level.par }) : tf("剩余 {n} 步", { n: Math.max(0, cap - state.turn) })}
        {!dailyActive && record !== undefined && <span className="personal-best">{tf("最佳 {n}", { n: record })}</span>}
      </span>
      {!over && next && (
        <button type="button" className={`board-tool nearby tool-${next.kind}`}
          onClick={() => select(next.id)} aria-label={tf("选择附近托盘 {id}", { id: next.id })}>
          <span aria-hidden>{next.key ? DIR_ARROWS[next.key] : next.kind === "H" ? "↔" : "↕"}</span>
          {next.id}
          {nearby.length > 1 && <span aria-hidden>⇄</span>}
        </button>
      )}
      {over ? (
        <button type="button" className="board-tool" onClick={results}>{t("查看结果")}</button>
      ) : mode === "standard" && (
        <button type="button" className="board-tool ask-hint" aria-pressed={showingHint}
          aria-keyshortcuts="H" onClick={hint}>
          <svg viewBox="0 0 24 24" width="16" height="16" stroke="currentColor" strokeWidth="1.8" fill="none" strokeLinecap="round" aria-hidden>
            <path d="M9 17v-1C9 13 5 13 5 8a7 7 0 0 1 14 0c0 5-4 5-4 8v1ZM9 20h6m-5 3h4"/>
          </svg>
          {t("提示")}
        </button>
      )}
      {dailyActive && <button type="button" className="board-tool daily-exit" onClick={game.exitDaily}>{t("← 返回战役")}</button>}
    </div>
  );
}
