import { useState } from "react";
import { dailyBaseById, dailyLevelFor } from "../levels/dailyDesigns";
import { DAILY_GEARS, dailyCap, dailyLevelId, type DailyGear } from "../lib/progress";
import { useI18n } from "../lib/i18n";
import { MiniMap } from "./MiniMap";
import { Modal } from "./Modal";

interface DailyModalProps {
  today: string;
  doneToday: boolean;
  inProgress: boolean;
  needsRestart: boolean;
  lockedGear: DailyGear | null;
  onStart: (gear: DailyGear) => void;
  onClose: () => void;
}

export function DailyModal({ today, doneToday, inProgress, needsRestart, lockedGear, onStart, onClose }: DailyModalProps) {
  const { t, tf } = useI18n();
  const base = dailyBaseById(dailyLevelId(today));
  const [sel, setSel] = useState<DailyGear>(lockedGear ?? 2);
  const gear = lockedGear ?? sel;
  const design = base ? dailyLevelFor(base.id, gear) : undefined;
  return (
    <Modal title={t("每日挑战")} onClose={onClose} className="daily-modal">
      <div className="daily">
        <div className="daily-title">
          <strong className="daily-name">{design ? t(design.name) : t("今日题目准备中")}</strong>
          <time className="daily-date" dateTime={today}>{today}</time>
        </div>
        {design && (
          <div className="daily-design">
            <div className="daily-map-swap" key={gear}>
              <MiniMap level={design} cell={34} />
            </div>
            <span className="daily-meta" role="status">
              <span>{tf("最短 {n}", { n: design.par })}</span>
              <span>{tf("上限 {cap}", { cap: dailyCap(design.par, gear) })}</span>
            </span>
          </div>
        )}
        <div className="daily-gears" role="group" aria-label={t("难度档位")}>
          {DAILY_GEARS.map(g => (
            <button
              key={g.id}
              type="button"
              className="daily-gear"
              disabled={lockedGear !== null}
              aria-pressed={gear === g.id}
              onClick={() => setSel(g.id)}
            >
              <span className="gear-name">{g.roman} {t(g.name)}</span>
              <span className="gear-slack">{tf("+{n} 步", { n: g.slack })}</span>
            </button>
          ))}
        </div>
        <button type="button" className="btn btn-primary" disabled={!design} onClick={() => onStart(gear)}>
          {doneToday ? t("回顾今日棋盘") : needsRestart ? t("重新挑战") : inProgress ? t("继续挑战") : t("开始挑战")}
        </button>
      </div>
    </Modal>
  );
}