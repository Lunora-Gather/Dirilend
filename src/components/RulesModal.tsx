import { useI18n } from "../lib/i18n";
import { Modal } from "./Modal";

/** Rules reference with miniature board diagrams in the game's own palette. */
export function RulesModal({ gates, onClose }: { gates?: boolean; onClose: () => void }) {
  const { t } = useI18n();
  return (
    <Modal title={t("规则手册")} onClose={onClose} wide className="modal-rules">
      <div className="rules">
        <div className="rules-grid">
          {gates && <section className="rule-card rule-card-wide">
            <div className="rule-card-head"><h3>{t("借键门")}</h3></div>
            <p>{t("借出门上标记的方向键，玩家和托盘才能进入。收回后门关闭，已在门内仍可离开。")}</p>
          </section>}
          <section className="rule-card">
            <div className="rule-card-head">
              <h3>{t("借出")}</h3>
            </div>
            <div className="rule-diagram">
              <svg viewBox="0 0 132 44" aria-hidden>
                <rect x="2" y="2" width="40" height="40" rx="6" className="rule-floor" />
                <rect x="46" y="2" width="40" height="40" rx="6" className="rule-void" />
                <rect x="90" y="2" width="40" height="40" rx="6" className="rule-floor" />
                <circle cx="22" cy="22" r="7" className="rule-player" />
                <rect x="52" y="10" width="28" height="24" rx="5" className="rule-tray-h" />
                <path d="M58 22h16m0 0-4-4m4 4-4 4" className="rule-arrow-h" />
                <path d="M30 22h14m0 0-4-4m4 4 4 4" className="rule-move" />
              </svg>
            </div>
            <p>{t("站在托盘上或旁边，借出一枚键。蓝盘接收 ← →，黄盘接收 ↑ ↓。借出的方向暂时不能走。")}</p>
          </section>

          <section className="rule-card">
            <div className="rule-card-head">
              <h3>{t("乘坐")}</h3>
            </div>
            <div className="rule-diagram">
              <svg viewBox="0 0 132 44" aria-hidden>
                <rect x="2" y="2" width="40" height="40" rx="6" className="rule-void" />
                <rect x="46" y="2" width="40" height="40" rx="6" className="rule-void" />
                <rect x="90" y="2" width="40" height="40" rx="6" className="rule-void" />
                <rect x="52" y="10" width="28" height="24" rx="5" className="rule-tray-h" />
                <circle cx="66" cy="22" r="6" className="rule-player" />
                <path d="M84 22h16m0 0-4-4m4 4-4 4" className="rule-move" />
              </svg>
            </div>
            <p>{t("站上托盘过虚空。托盘有键时，每回合带你走一格。")}</p>
          </section>

          <section className="rule-card">
            <div className="rule-card-head">
              <h3>{t("回收")}</h3>
            </div>
            <div className="rule-diagram">
              <svg viewBox="0 0 132 44" aria-hidden>
                <rect x="2" y="2" width="40" height="40" rx="6" className="rule-floor" />
                <rect x="46" y="2" width="40" height="40" rx="6" className="rule-floor" />
                <rect x="90" y="2" width="40" height="40" rx="6" className="rule-floor" />
                <circle cx="22" cy="22" r="7" className="rule-player" />
                <rect x="52" y="10" width="28" height="24" rx="5" className="rule-tray-v" />
                <path d="M66 16v12m0-12-4 4m4-4 4 4" className="rule-arrow-v" />
                <path d="M44 22H30m0 0 4-4m-4 4 4 4" className="rule-move" />
              </svg>
            </div>
            <p>{t("在托盘上或旁边收回键，托盘就会停下。受阻时托盘仍持键。")}</p>
          </section>

          <section className="rule-card">
            <div className="rule-card-head">
              <h3>{t("同时结算")}</h3>
            </div>
            <div className="rule-diagram">
              <svg viewBox="0 0 132 44" aria-hidden>
                <rect x="2" y="2" width="40" height="40" rx="6" className="rule-void" />
                <rect x="46" y="2" width="40" height="40" rx="6" className="rule-void" />
                <rect x="90" y="2" width="40" height="40" rx="6" className="rule-void" />
                <rect x="8" y="10" width="28" height="24" rx="5" className="rule-tray-h" />
                <rect x="96" y="10" width="28" height="24" rx="5" className="rule-tray-h" />
                <path d="M36 22h12m0 0-4-4m4 4-4 4" className="rule-arrow-h" />
                <path d="M96 22H84m0 0 4-4m-4 4 4 4" className="rule-arrow-h" />
                <circle cx="66" cy="22" r="9" className="rule-conflict" />
                <path d="M62 18l8 8m0-8-8 8" className="rule-conflict-x" />
              </svg>
            </div>
            <p>{t("争同一格或目标格已被占用时，托盘停下。")}</p>
            <p>{t("联动托盘需两台都持键才启动。收回任一键，两台都停。")}</p>
          </section>

          <section className="rule-card rule-card-wide">
            <div className="rule-card-head">
              <h3>{t("通关")}</h3>
            </div>
            <div className="rule-win-layout">
              <div className="rule-diagram">
                <svg viewBox="0 0 132 44" aria-hidden>
                  <rect x="2" y="2" width="40" height="40" rx="6" className="rule-floor" />
                  <rect x="46" y="2" width="40" height="40" rx="6" className="rule-floor" />
                  <rect x="90" y="2" width="40" height="40" rx="6" className="rule-exit" />
                  <circle cx="22" cy="22" r="7" className="rule-player" />
                  <path d="M106 14h-3a2 2 0 0 0-2 2v12a2 2 0 0 0 2 2h3" className="rule-exit-glyph" />
                  <path d="M107 22h12" className="rule-exit-glyph" />
                  <path d="M115 18l4 4-4 4" className="rule-exit-glyph" />
                  <path d="M30 22h56m0 0-4-4m4 4-4 4" className="rule-move" />
                </svg>
              </div>
              <div className="rule-win-copy">
                <p className="rule-lead">{t("带齐四枚方向键抵达出口。")}</p>
                <div className="rule-mode-grid">
                  <div className="rule-mode">
                    <span>{t("标准")}</span>
                    <p>{t("无限撤销，无回合上限。")}</p>
                  </div>
                  <div className="rule-mode">
                    <span>{t("挑战")}</span>
                    <p>{t("不可撤销，最多比最短多走 2 步。可重来 3 次。")}</p>
                  </div>
                  <div className="rule-mode">
                    <span>{t("每日")}</span>
                    <p>{t("不可撤销，可无限重来。每天锁定一档。")}</p>
                  </div>
                </div>
              </div>
            </div>
          </section>
        </div>

        <section className="rules-controls" aria-label={t("操作说明")}>
          <div className="rules-controls-head">
            <span className="rules-controls-title">{t("操作")}</span>
          </div>
          <div className="rules-keys">
            <span><kbd>{t("方向键")}</kbd>{" / "}<kbd>WASD</kbd>{" "}{t("移动")}</span>
            <span><kbd>{t("空格")}</kbd>{t("等待")}</span>
            <span><kbd>Z</kbd>{t("撤销")}</span>
            <span><kbd>H</kbd>{t("提示（标准模式）")}</span>
            <span><kbd>R</kbd>{t("重开")}</span>
            <span><kbd>Q</kbd>{" / "}<kbd>E</kbd>{t("选择托盘")}</span>
            <span><kbd>1–4</kbd>{t("借出")} ↑ → ↓ ←</span>
            <span><kbd>0</kbd>{t("收回")}</span>
          </div>
          <p>{t("悬停预览。触屏借还时，点一次预览，再点确认。")}</p>
        </section>
      </div>
    </Modal>
  );
}