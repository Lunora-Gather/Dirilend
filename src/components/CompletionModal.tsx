import { LEVELS } from "../levels";
import { campaignStats, MEDAL_LABEL, type Medal } from "../lib/progress";
import { useI18n } from "../lib/i18n";
import { MedalIcon } from "./Medal";
import { Modal } from "./Modal";

interface CompletionModalProps {
  completed: string[];
  best: Record<string, number>;
  challengeCompleted: string[];
  streak: number;
  onClose: () => void;
  onLevels: () => void;
}

const CN_DIGITS = ["零", "一", "二", "三", "四", "五", "六", "七", "八", "九"];
/** Spoken-style numerals for the settlement line, so the copy follows the level count. */
function cnNumber(n: number): string {
  if (n < 10) return CN_DIGITS[n];
  const tens = Math.floor(n / 10);
  const ones = n % 10;
  const head = tens === 1 ? "十" : `${CN_DIGITS[tens]}十`;
  return ones === 0 ? head : `${head}${CN_DIGITS[ones]}`;
}

export function CompletionModal({ completed, best, challengeCompleted, streak, onClose, onLevels }: CompletionModalProps) {
  const { lang, t, tf } = useI18n();
  const stats = campaignStats(completed, best);
  const sumPar = LEVELS.reduce((s, l) => s + l.par, 0);
  const sumBest = LEVELS.reduce((s, l) => s + (best[l.id] ?? l.par), 0);
  const medals: Medal[] = ["gold", "silver", "bronze"];
  const counts = { gold: stats.gold, silver: stats.silver, bronze: stats.bronze };
  const count = lang === "en" ? String(LEVELS.length) : cnNumber(LEVELS.length);
  return (
    <Modal title={t("战役结算")} onClose={onClose}>
      <div className="win completion">
        <svg className="win-emblem" viewBox="0 0 64 64" aria-hidden>
          <circle cx="32" cy="32" r="27" fill="none" stroke="var(--dl-v)" strokeWidth="1" opacity="0.4" />
          <circle cx="32" cy="32" r="20" fill="none" stroke="var(--dl-v)" strokeWidth="1.5" strokeDasharray="4 5" opacity="0.8" />
          <path d="M32 18l4.2 8.6 9.5 1.4-6.9 6.7 1.6 9.5-8.4-4.5-8.4 4.5 1.6-9.5-6.9-6.7 9.5-1.4z" fill="var(--dl-v)" opacity="0.85" />
        </svg>
        <p className="win-level">
          {tf("{count}关全通", { count })}
        </p>
        <div className="completion-medals">
          {medals.map((m) => (
            <span key={m} className={`campaign-medal medal-${m}`}>
              <MedalIcon medal={m} size={18} /> {counts[m]}
              <small>{t(MEDAL_LABEL[m]).split(" · ")[0]}</small>
            </span>
          ))}
        </div>
        <div className="win-stats">
          <div className="win-stat">
            <span className="win-num">{sumBest}</span>
            <span className="win-label">{t("最佳总回合")}</span>
          </div>
          <div className="win-stat">
            <span className="win-num">{sumPar}</span>
            <span className="win-label">{t("理论最短")}</span>
          </div>
          <div className="win-stat">
            <span className="win-num">{challengeCompleted.length}</span>
            <span className="win-label">{t("挑战达成")}</span>
          </div>
          <div className="win-stat">
            <span className="win-num">{streak}</span>
            <span className="win-label">{t("每日连续")}</span>
          </div>
        </div>
        <div className="win-actions">
          <button type="button" className="btn btn-primary" onClick={onLevels}>
            {t("返回选关")}
          </button>
          <button type="button" className="btn" onClick={onClose}>
            {t("留在棋盘")}
          </button>
        </div>
      </div>
    </Modal>
  );
}