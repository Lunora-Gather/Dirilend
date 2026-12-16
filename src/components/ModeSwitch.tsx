import type { Mode } from "../lib/progress";
import { useI18n } from "../lib/i18n";
import { Modal } from "./Modal";

interface ModeSwitchProps {
  mode: Mode;
  locked: boolean;
  secret?: boolean;
  onChange: (mode: Mode) => void;
}

/** Difficulty control shares its slot with the active tray. */
export function ModeSwitch({ mode, locked, secret, onChange }: ModeSwitchProps) {
  const { t } = useI18n();
  return (
    <div className="modeswitch" role="group" aria-label={t("难度模式")}>
      <button
        type="button"
        aria-pressed={mode === "standard"}
        disabled={locked}
        onClick={() => onChange("standard")}
      >
        {t("标准")}
      </button>
      <button
        type="button"
        aria-pressed={mode === "challenge"}
        disabled={locked}
        onClick={() => onChange("challenge")}
      >
        {secret ? t("不等待") : t("挑战")}
      </button>
    </div>
  );
}

export function ModeConfirmModal({ mode, onConfirm, onClose }: { mode: Mode; onConfirm: () => void; onClose: () => void }) {
  const { t } = useI18n();
  return (
    <Modal title={t("切换模式确认")} onClose={onClose}>
      <div className="win confirm-change">
        <p>{t("切换后将重开本关，清空撤销记录。")}</p>
        <div className="win-actions">
          <button type="button" className="btn" onClick={onClose}>{t("取消")}</button>
          <button type="button" className="btn btn-primary" onClick={onConfirm}>
            {`${t("确认切换")} · ${t(mode === "challenge" ? "挑战" : "标准")}`}
          </button>
        </div>
      </div>
    </Modal>
  );
}
