import { useMemo, type ReactNode } from "react";
import { applyAction, createInitialState } from "../engine/engine";
import { DIR_ARROWS, type Action, type LevelData } from "../engine/types";
import type { Frame } from "../game/replay";
import { parseLevel } from "../levels/parse";
import { useI18n } from "../lib/i18n";
import { Board } from "./Board";
import { describeAction } from "./guidance";
import { Modal } from "./Modal";
import { Playback, usePlayback } from "./Playback";

/** A self-contained crossing keeps the manual independent of puzzle solutions. */
function demonstration(gated: boolean, noWait: boolean) {
  const right = { type: "move", dir: "right" } as const;
  const wait = { type: "wait" } as const;
  const lend = { type: "lend", dir: "right", trayId: "H" } as const;
  const recover = { type: "recover", trayId: "H" } as const;
  const actions: Action[] = noWait
    ? [right, lend, recover, lend, recover, lend, recover, right]
    : [right, lend, wait, wait, recover, right];
  const level = parseLevel({
    id: "lesson", name: "", tagline: "", chapter: 1, par: actions.length,
    width: 6, height: 1, rows: [gated ? "--.--E" : "--..-E"],
    player: { x: 0, y: 0 }, exit: { x: 5, y: 0 },
    trays: [{ id: lend.trayId, kind: "H", x: 1, y: 0 }],
    gates: gated ? [{ x: 3, y: 0, dir: "right" }] : undefined, noWait,
  });
  const frames: Frame[] = [{ state: createInitialState(level), events: null, action: null }];
  for (const action of actions) {
    const { state, events } = applyAction(level, frames[frames.length - 1].state, action);
    frames.push({ state, events, action });
  }
  return { level, frames };
}

function Lesson({ gated, noWait, reduceMotion }: { gated: boolean; noWait: boolean; reduceMotion: boolean }) {
  const { t, tf } = useI18n();
  const { level, frames } = useMemo(() => demonstration(gated, noWait), [gated, noWait]);
  const player = usePlayback(frames.length, !reduceMotion && !window.matchMedia("(prefers-reduced-motion: reduce)").matches);
  const { action, events, state } = frames[player.index];
  const caption = state.won ? t("通关")
    : action?.type === "lend" ? tf("借出 {arrow}", { arrow: DIR_ARROWS[action.dir] })
    : events?.recovered ? tf("收回 {arrow}", { arrow: DIR_ARROWS[events.recovered.dir] })
    : action?.type === "wait" ? t("等待")
    : action ? describeAction(action, tf) : t("起始局面");
  return (
    <div className="rule-lesson">
      <div className="lesson-board" data-start={!player.index} inert aria-hidden>
        <Board level={level} state={state} lastEvents={events} preview={null} disabled onTrayClick={() => {}} />
      </div>
      <div className="lesson-bar">
        <div className="lesson-step" aria-live={player.playing ? "off" : "polite"}>
          <span>{player.index} / {player.last}</span>
          <strong>{caption}</strong>
        </div>
        <Playback player={player} />
      </div>
    </div>
  );
}

function Rule({ title, children, graphic }: { title: string; children: ReactNode; graphic: ReactNode }) {
  return <section className="rule-card">
    <svg className="rule-diagram" viewBox="0 0 56 42" fill="none" stroke="currentColor" strokeWidth="2"
      strokeLinejoin="round" strokeLinecap="round" aria-hidden>{graphic}</svg>
    <div><h3>{title}</h3><p>{children}</p></div>
  </section>;
}

interface RulesProps {
  level: LevelData;
  challenge: boolean;
  daily: boolean;
  reduceMotion: boolean;
  onClose: () => void;
}

export function RulesModal({ level, challenge, daily, reduceMotion, onClose }: RulesProps) {
  const { t } = useI18n();
  return (
    <Modal title={t("规则手册")} onClose={onClose} className="modal-rules">
      <p className="rule-goal">{t("带齐四枚方向键抵达出口。")}</p>
      <Lesson key={level.id} gated={!!level.gates} noWait={!!level.noWait} reduceMotion={reduceMotion} />
      <p className="rule-touch">{t("点选托盘后，轻点操作预览，再点确认。")}</p>
      <div className="rules-grid">
        {level.gates && <Rule title={t("借键门")} graphic={<g className="door-ink">
          <path d="M17 6H10v30h7M39 6h7v30h-7M19 21h18m-7-7 7 7-7 7"/>
        </g>}>{t("借出门上标记的方向键，玩家和托盘才能进入。收回后门关闭，已在门内仍可离开。")}</Rule>}
        {level.noWait && <Rule title={t("不等待")} graphic={<path d="M14 7l28 28M48 21a20 20 0 1 1-40 0 20 20 0 1 1 40 0"/>}>
          {t("每回合只能移动、借出或回收。")}
        </Rule>}
        <Rule title={t("借出")} graphic={<>
          <rect className="diagram-tray" x="1" y="12" width="29" height="18" rx="6"/>
          <path d="m10 17-4 4 4 4m11-8 4 4-4 4"/>
          <g className="vertical-ink"><rect className="diagram-tray" x="36" y="4" width="18" height="34" rx="6"/>
            <path d="m41 14 4-4 4 4m-8 14 4 4 4-4"/></g>
        </>}>{t("靠近或站上托盘。蓝盘借左右键，黄盘借上下键。借出的方向暂时不能走。")}</Rule>
        <Rule title={t("乘坐")} graphic={<>
          <rect className="diagram-tray" x="2" y="10" width="32" height="22" rx="7"/>
          <circle className="diagram-ball" cx="18" cy="21" r="6"/><path d="M38 21h15l-6-6m6 6-6 6"/>
        </>}>{level.noWait ? t("站上托盘，随它跨过虚空。")
          : t("站上托盘跨过虚空。选择等待，持键的托盘仍会尝试前进一格。")}</Rule>
        <Rule title={t("回收")} graphic={<>
          <circle className="diagram-ball" cx="8" cy="21" r="7"/><path d="M18 21h13m-8-5-5 5 5 5"/>
          <g className="vertical-ink"><rect className="diagram-tray" x="36" y="4" width="18" height="34" rx="6"/>
            <path d="M45 28V14m-5 5 5-5 5 5"/></g>
        </>}>{t("在托盘上或旁边收回键，托盘就会停下。受阻时托盘仍持键。")}</Rule>
        <Rule title={t("同时结算")} graphic={<>
          <path d="M2 21h11l-5-5m5 5-5 5m46-5H43l5-5m-5 5 5 5"/>
          <g stroke="var(--dl-danger)"><circle cx="28" cy="21" r="10"/><path d="m24 17 8 8m0-8-8 8"/></g>
        </>}>{t("争同一格或目标格已被占用时，托盘停下。")}</Rule>
        <Rule title={t("联动")} graphic={<g strokeWidth="3">
          <path d="M31 13h-7a9 9 0 0 0 0 18h7" transform="translate(-10 -1)"/>
          <path className="vertical-ink" d="M35 12h7a9 9 0 0 1 0 18h-7"/><path d="M17 21h22"/>
        </g>}>{t("联动托盘需两台都持键才启动。收回任一键，两台都停。")}</Rule>
        <Rule title={level.gates ? t("秘境") : daily ? t("每日挑战") : challenge ? t("挑战") : t("标准")} graphic={<g stroke="var(--dl-exit)" strokeWidth="3">
          <path d="M22 6h-8v30h8m0-15h22l-8-8m8 8-8 8"/>
        </g>}>{daily ? t("不可撤销，可无限重来。每天锁定一档。")
          : challenge ? t("不可撤销，最多比最短多走 2 步。可重来 3 次。")
          : t("无限撤销，无回合上限。")}</Rule>
      </div>
      <details className="rule-shortcuts" onToggle={({ currentTarget }) => {
        if (currentTarget.open) currentTarget.scrollIntoView?.({ block: "nearest" });
      }}>
        <summary>{t("键盘操作")}</summary>
        <div className="rules-keys">
          <span><kbd>{t("方向键")}</kbd>{" / "}<kbd>WASD</kbd>{" "}{t("移动")}</span>
          {!level.noWait && <span><kbd>{t("空格")}</kbd>{t("等待")}</span>}
          <span><kbd>Q</kbd> / <kbd>E</kbd>{t("选择托盘")}</span>
          <span><kbd>1–4</kbd>{t("借出")} ↑ → ↓ ←</span>
          <span><kbd>0</kbd>{t("收回")}</span>
          {!challenge && <span><kbd>Z</kbd>{t("撤销")}</span>}
          {!challenge && <span><kbd>H</kbd>{t("提示")}</span>}
          <span><kbd>R</kbd>{t("重开")}</span>
        </div>
      </details>
    </Modal>
  );
}
