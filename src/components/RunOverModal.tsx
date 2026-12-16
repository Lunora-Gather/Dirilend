import type { LevelData } from "../engine/types";
import { useI18n } from "../lib/i18n";
import { Modal } from "./Modal";

interface RunOverModalProps {
  level: LevelData;
  onRenew: () => void;
  onLevels: () => void;
  onClose: () => void;
}

/** Shown when a campaign challenge attempt runs out of restarts. */
export function RunOverModal({ level, onRenew, onLevels, onClose }: RunOverModalProps) {
  const { t } = useI18n();
  return (
    <Modal title={t("挑战结束")} onClose={onClose}>
      <div className="win lose">
        <svg className="win-emblem lose-emblem" viewBox="0 0 64 64" aria-hidden>
          <circle cx="32" cy="32" r="27" fill="none" stroke="var(--dl-danger)" strokeWidth="1" opacity="0.35" />
          <circle cx="32" cy="32" r="20" fill="none" stroke="var(--dl-danger)" strokeWidth="1.5" strokeDasharray="4 5" opacity="0.7" />
          <path d="M22 32h20" fill="none" stroke="var(--dl-danger)" strokeWidth="2.5" strokeLinecap="round" />
        </svg>
        <p className="win-level">
          {t(level.name)}
        </p>
        <p className="lose-note">{t("重来次数已用尽。")}</p>
        <div className="win-actions">
          <button type="button" className="btn" onClick={onLevels}>
            {t("返回选关")}
          </button>
          <button type="button" className="btn btn-primary" onClick={onRenew}>
            {t("⟲ 重新挑战")}
          </button>
        </div>
      </div>
    </Modal>
  );
}