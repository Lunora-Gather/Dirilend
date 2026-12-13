import type { LevelData } from "../engine/types";
import { useI18n } from "../lib/i18n";
import { Modal } from "./Modal";

interface LoseOverlayProps {
  level: LevelData;
  turns: number;
  cap: number;
  /** Restarts left in this challenge attempt (campaign challenge only). */
  restartsLeft: number | null;
  onReplay?: () => void;
  onRetry: () => void;
  onRenew: () => void;
  onLevels: () => void;
  onClose: () => void;
}

export function LoseOverlay({ level, turns, cap, restartsLeft, onReplay, onRetry, onRenew, onLevels, onClose }: LoseOverlayProps) {
  const { t } = useI18n();
  const spent = restartsLeft === 0;
  return (
    <Modal title={spent ? t("挑战结束") : t("回合耗尽")} onClose={onClose}>
      <div className="win lose">
        <svg className="win-emblem lose-emblem" viewBox="0 0 64 64" aria-hidden>
          <circle cx="32" cy="32" r="27" fill="none" stroke="var(--dl-danger)" strokeWidth="1" opacity="0.35" />
          <circle cx="32" cy="32" r="20" fill="none" stroke="var(--dl-danger)" strokeWidth="1.5" strokeDasharray="4 5" opacity="0.7" />
          <path d="M25 25l14 14M39 25L25 39" fill="none" stroke="var(--dl-danger)" strokeWidth="2.5" strokeLinecap="round" />
        </svg>
        <p className="win-level">
          {t(level.name)}
        </p>
        <div className="win-stats">
          <div className="win-stat">
            <span className="win-num lose-num">{turns}</span>
            <span className="win-label">{t("已用回合")}</span>
          </div>
          <div className="win-stat">
            <span className="win-num">{cap}</span>
            <span className="win-label">{t("回合上限")}</span>
          </div>
          <div className="win-stat">
            <span className="win-num">{level.par}</span>
            <span className="win-label">{t("最短")}</span>
          </div>
          {restartsLeft !== null && (
            <div className="win-stat">
              <span className="win-num">{restartsLeft}</span>
              <span className="win-label">{t("剩余重来")}</span>
            </div>
          )}
        </div>
        <div className="win-actions">
          {spent ? (
            <>
              <button type="button" className="btn btn-primary" onClick={onRenew}>
                {t("⟲ 重新挑战")}
              </button>
              <button type="button" className="btn" onClick={onLevels}>
                {t("返回选关")}
              </button>
            </>
          ) : (
            <>
              <button type="button" className="btn btn-primary" onClick={onRetry}>
                {t("⟲ 重新开始")}
              </button>
              <button type="button" className="btn" onClick={onLevels}>
                {t("返回选关")}
              </button>
            </>
          )}
        </div>
        {onReplay && <button type="button" className="win-dismiss" onClick={onReplay}>{t("复盘路线")}</button>}
      </div>
    </Modal>
  );
}