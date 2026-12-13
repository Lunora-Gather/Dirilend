import { useState } from "react";
import { getPlayerKeys } from "../engine/engine";
import type { LevelData } from "../engine/types";
import type { Frame } from "../game/replay";
import { useI18n } from "../lib/i18n";
import { Board } from "./Board";
import { describeAction } from "./guidance";
import { Modal } from "./Modal";

interface Props {
  level: LevelData;
  frames: Frame[];
  onRetryFrom?: (turn: number) => void;
  onClose: () => void;
}

/** Scrubbing is read-only. Standard wins can explicitly branch from a frame. */
export function Replay({ level, frames, onRetryFrom, onClose }: Props) {
  const { t, tf } = useI18n();
  const [position, setPosition] = useState(0);
  const last = frames.length - 1;
  const index = Math.min(position, last);
  const { state, action, events } = frames[index];
  return (
    <Modal title={t("复盘路线")} onClose={onClose} className="replay">
      <div className="replay-line">
        <strong>{t(level.name)}</strong>
        <span>{tf("在手 {n}/4", { n: getPlayerKeys(state).length })}</span>
      </div>
      <div className="replay-board">
        <Board level={level} state={state} preview={null} lastEvents={events} disabled onTrayClick={() => {}} />
      </div>
      <div className="replay-line" role="status">
        <strong>{action ? describeAction(action, tf) : state.turn ? t("复盘起点") : t("起始局面")}</strong>
        <span>{state.turn} / {frames[last].state.turn}</span>
      </div>
      <input aria-label={t("复盘回合")} type="range" min={frames[0].state.turn} max={frames[last].state.turn} value={state.turn}
        onChange={event => setPosition(event.currentTarget.valueAsNumber - frames[0].state.turn)} />
      <div className="replay-controls">
        <button className="btn" disabled={!index} onClick={() => setPosition(index - 1)}>{t("上一步")}</button>
        <button className="btn" onClick={onClose}>{t("返回结果")}</button>
        <button className="btn btn-primary" disabled={index === last} onClick={() => setPosition(index + 1)}>{t("下一步")}</button>
      </div>
      {onRetryFrom && (
        <button type="button" className="btn replay-retry" disabled={index === last}
          onClick={() => onRetryFrom(state.turn)}>{t("从这里重试")}</button>
      )}
    </Modal>
  );
}
