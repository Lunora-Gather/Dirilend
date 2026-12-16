import type { LevelData } from "../engine/types";
import { DAILY_GEARS, MEDAL_LABEL, medalFor, type DailyGear } from "../lib/progress";
import { chapterOrd, useI18n } from "../lib/i18n";
import { MedalIcon } from "./Medal";
import { Modal } from "./Modal";

interface WinOverlayProps {
  level: LevelData;
  turns: number;
  best?: number;
  newBest: boolean;
  improvement: number;
  chapterCleared: boolean;
  unlock?: { label: string; open: () => void };
  exitSecret?: () => void;
  hasNext: boolean;
  challenge: boolean;
  daily: boolean;
  dailyGear?: DailyGear | null;
  campaignDone: boolean;
  onReplay?: () => void;
  onRetry: () => void;
  onNext: () => void;
  onLevels: () => void;
  onCompletion: () => void;
  onExitDaily: () => void;
  onClose: () => void;
}

export function WinOverlay({
  level,
  turns,
  best,
  newBest,
  improvement,
  chapterCleared, unlock, exitSecret,
  hasNext,
  challenge,
  daily,
  dailyGear,
  campaignDone,
  onReplay,
  onRetry,
  onNext,
  onLevels,
  onCompletion,
  onExitDaily,
  onClose,
}: WinOverlayProps) {
  const { t, tf, lang } = useI18n();
  const medal = medalFor(turns, level.par);
  return (
    <Modal title={chapterCleared ? tf("第{ord}章完成", { ord: chapterOrd(lang, level.chapter) }) : t("通关")} onClose={onClose}>
      <div className={chapterCleared ? "win chapter-clear" : "win"}>
        <svg className="win-emblem" viewBox="0 0 64 64" aria-hidden>
          <circle cx="32" cy="32" r="27" fill="none" stroke="var(--dl-exit)" strokeWidth="1" opacity="0.35" />
          <circle cx="32" cy="32" r="20" fill="none" stroke="var(--dl-exit)" strokeWidth="1.5" strokeDasharray="4 5" opacity="0.7" />
          <path d="M24 32.5l6 6 11-12.5" fill="none" stroke="var(--dl-exit)" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round" />
        </svg>
        <p className="win-level">{t(level.name)}{level.noWait && ` · ${t("不等待")}`}</p>
        {(challenge || daily) && (
          <p className="win-badges">
            {daily && <span className="win-badge badge-daily">{t("每日挑战达成")}</span>}
            {!daily && challenge && <span className="win-badge badge-challenge">{t("挑战达成")}</span>}
          </p>
        )}
        <div className="win-stats">
          <div className="win-stat">
            <span className={newBest ? "win-num is-record" : "win-num"}>{turns}</span>
            <span className="win-label">
              {newBest ? t("新纪录") : t("本次回合")}
              {improvement > 0 && <strong className="best-delta"> −{improvement}</strong>}
            </span>
          </div>
          <div className="win-stat">
            <span className="win-num">{level.par}</span>
            <span className="win-label">{t("最短")}</span>
          </div>
          {daily ? (
            // Daily boards use their own d1–d18 ids, so the campaign best table
            // does not describe them: show the gear instead of a fake record.
            <div className="win-stat">
              <span className="win-num">
                {DAILY_GEARS.find((g) => g.id === dailyGear)?.roman ?? "Ⅱ"}
              </span>
              <span className="win-label">{t("本次档位")}</span>
            </div>
          ) : best !== undefined && best !== turns && (
            <div className="win-stat">
              <span className="win-num">{best}</span>
              <span className="win-label">{t("本地最佳")}</span>
            </div>
          )}
        </div>
        <div className="win-rewards">
          {medal && <p className={`win-medal stamp-${medal}`}>
            <MedalIcon medal={medal} size={22} />
            {t(MEDAL_LABEL[medal])}
          </p>}
          {unlock && <button className="secret-link" type="button" onClick={unlock.open}>
            <span aria-hidden>✦</span>{unlock.label} →
          </button>}
        </div>
        <div className="win-actions">
          <button type="button" className="btn" onClick={onRetry}>
            ⟲ {daily ? t("再玩一次") : t("再试一次")}
          </button>
          {daily ? (
            <button type="button" className="btn btn-primary" onClick={onExitDaily}>
              {t("← 返回战役")}
            </button>
          ) : exitSecret ? (
            <button type="button" className="btn btn-primary" onClick={exitSecret}>{t("← 返回战役")}</button>
          ) : campaignDone ? (
            <button type="button" className="btn btn-primary" onClick={onCompletion}>
              {t("战役结算 →")}
            </button>
          ) : hasNext ? (
            <button type="button" className="btn btn-primary" onClick={onNext}>
              {t("下一关 →")}
            </button>
          ) : (
            <button type="button" className="btn btn-primary" onClick={onLevels}>
              {t("返回选关")}
            </button>
          )}
        </div>
        <div className="win-links">
          {onReplay && <button type="button" className="win-dismiss" onClick={onReplay}>{t("复盘路线")}</button>}
          <button type="button" className="win-dismiss" onClick={onClose}>
            {t("留在棋盘")}
          </button>
        </div>
      </div>
    </Modal>
  );
}