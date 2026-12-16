import type { Game } from "../hooks/useGame";
import { useI18n } from "../lib/i18n";

interface Props {
  game: Game;
  open: (panel: "levels" | "daily" | "rules" | "settings") => void;
}

export function TopBar({ game, open }: Props) {
  const { t, tf } = useI18n();
  const { level, levelIndex, state } = game;
  const turnLeft = game.cap - state.turn;
  return (
    <header className="topbar">
      <div className="brand" title={t("借向而行")}>
        <svg className="brand-mark" viewBox="0 0 32 32" aria-hidden>
          <rect x="2" y="2" width="28" height="28" rx="9" fill="var(--well)" stroke="var(--rim)" strokeWidth="1.5" />
          <circle cx="16" cy="16" r="4.5" fill="var(--site-fg)" />
          <path d="M16 5.5v4M16 22.5v4M5.5 16h4M22.5 16h4" stroke="var(--site-accent)" strokeWidth="1.8" strokeLinecap="round" />
        </svg>
        <div className="brand-text">
          <span className="brand-name">DIRILEND</span>
        </div>
      </div>
      <div className="levelinfo">
        <span className="level-name">
          {level.noWait ? t("不等待") : game.secret ? t("秘境") : game.dailyActive ? t("每日") : String(levelIndex + 1).padStart(2, "0")} · {t(level.name)}
        </span>
      </div>
      <span
        className={`turnchip ${game.mode === "challenge" && turnLeft <= 2 && !state.won ? "is-low" : ""}`}
      >
        <span className="turn-label">{t("回合")}</span> <span key={state.turn} className="turnchip-num">{state.turn}</span>
        {game.mode === "challenge" && <span className="turnchip-cap">/ {game.cap}</span>}
      </span>
      <div className="topbar-right">
        <button type="button" className="btn levels-link" onClick={() => open("levels")} aria-label={t("选关")} title={t("选关")}>
          <svg className="levels-icon" viewBox="0 0 16 16" fill="none" stroke="currentColor" strokeWidth="1.4" aria-hidden>
            <rect x="1.5" y="1.5" width="5" height="5" rx="1.4" />
            <rect x="9.5" y="1.5" width="5" height="5" rx="1.4" />
            <rect x="1.5" y="9.5" width="5" height="5" rx="1.4" />
            <rect x="9.5" y="9.5" width="5" height="5" rx="1.4" />
          </svg>
          <span className="btn-text">{t("选关")}</span>
        </button>
        <button
          type="button"
          className={`btn daily-link ${game.dailyDoneToday ? "is-done" : ""}`}
          onClick={() => open("daily")}
          aria-label={tf("每日挑战，连续 {n} 天", { n: game.dailyStreak })}
          title={t("每日挑战")}
        >
          <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden>
            <rect x="3" y="5" width="18" height="16" rx="3" />
            <path d="M8 3v4M16 3v4M3 10h18" />
          </svg>
          <span className="btn-text">{t("每日")}</span>
          {game.dailyStreak > 0 && <span className="btn-badge">{game.dailyStreak}</span>}
        </button>
        <span className="nav-divider" aria-hidden />
        <button
          type="button"
          className="btn preference"
          onClick={() => game.setMuted(!game.muted)}
          aria-label={game.muted ? t("开启音效") : t("静音")}
          title={game.muted ? t("开启音效") : t("静音")}
        >
          {game.muted ? (
            <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden>
              <path d="M11 5 6 9H2v6h4l5 4z" />
              <line x1="22" y1="9" x2="16" y2="15" />
              <line x1="16" y1="9" x2="22" y2="15" />
            </svg>
          ) : (
            <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden>
              <path d="M11 5 6 9H2v6h4l5 4z" />
              <path d="M15.5 8.5a5 5 0 0 1 0 7" />
              <path d="M18.5 5.5a9 9 0 0 1 0 13" />
            </svg>
          )}
        </button>
        <button
          type="button"
          className="btn preference"
          onClick={() => game.setTheme(game.theme === "light" ? "dark" : "light")}
          aria-label={game.theme === "light" ? t("切换到暗色模式") : t("切换到亮色模式")}
          title={game.theme === "light" ? t("切换到暗色模式") : t("切换到亮色模式")}
        >
          {game.theme === "light" ? (
            <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden>
              <path d="M21 12.8A9 9 0 1 1 11.2 3a7 7 0 0 0 9.8 9.8z" />
            </svg>
          ) : (
            <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden>
              <circle cx="12" cy="12" r="4" />
              <path d="M12 2v2" />
              <path d="M12 20v2" />
              <path d="m4.9 4.9 1.4 1.4" />
              <path d="m17.7 17.7 1.4 1.4" />
              <path d="M2 12h2" />
              <path d="M20 12h2" />
              <path d="m6.3 17.7-1.4 1.4" />
              <path d="m19.1 4.9-1.4 1.4" />
            </svg>
          )}
        </button>
        <button type="button" className="btn rules-link" onClick={() => open("rules")} aria-label={t("规则手册")} title={t("规则手册")}>
          <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden>
            <circle cx="12" cy="12" r="9" />
            <path d="M9.5 9.3a2.6 2.6 0 0 1 5.1.7c0 1.7-2.6 2.2-2.6 3.5" />
            <path d="M12 17h.01" />
          </svg>
          <span className="btn-text">{t("规则")}</span>
        </button>
        <button type="button" className="btn" onClick={() => open("settings")} aria-label={t("设置")} title={t("设置")}>
          <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden>
            <circle cx="12" cy="12" r="3" />
            <path d="M19.4 15a1.7 1.7 0 0 0 .34 1.87l.06.06a2 2 0 1 1-2.83 2.83l-.06-.06a1.7 1.7 0 0 0-1.87-.34 1.7 1.7 0 0 0-1 1.55V21a2 2 0 1 1-4 0v-.09a1.7 1.7 0 0 0-1-1.55 1.7 1.7 0 0 0-1.87.34l-.06.06a2 2 0 1 1-2.83-2.83l.06-.06a1.7 1.7 0 0 0 .34-1.87 1.7 1.7 0 0 0-1.55-1H3a2 2 0 1 1 0-4h.09a1.7 1.7 0 0 0 1.55-1 1.7 1.7 0 0 0-.34-1.87l-.06-.06a2 2 0 1 1 2.83-2.83l.06.06a1.7 1.7 0 0 0 1.87.34h.08a1.7 1.7 0 0 0 1-1.55V3a2 2 0 1 1 4 0v.09a1.7 1.7 0 0 0 1 1.55h.08a1.7 1.7 0 0 0 1.87-.34l.06-.06a2 2 0 1 1 2.83 2.83l-.06.06a1.7 1.7 0 0 0-.34 1.87v.08a1.7 1.7 0 0 0 1.55 1H21a2 2 0 1 1 0 4h-.09a1.7 1.7 0 0 0-1.55 1z" />
          </svg>
          <span className="btn-text">{t("设置")}</span>
        </button>
      </div>
    </header>
  );
}
