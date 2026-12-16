/** On-screen controls: D-pad, wait, undo, restart. Works for touch and mouse. */
import { DIR_ARROWS, type Action, type Dir, type TrayState } from "../engine/types";
import { useI18n } from "../lib/i18n";

/** Which on-screen control a keyboard shortcut just fired, so it can echo. */
export interface Pressed {
  id: string;
  seq: number;
}

interface ControlsProps {
  disabled: boolean;
  transfer?: Dir;
  noWait?: boolean;
  trays: readonly TrayState[];
  onLentClick: (dir: Dir) => void;
  canUndo: boolean;
  /** Campaign challenge restart quota; null in standard / daily play. */
  restartsLeft: number | null;
  restartsCap: number;
  pressed?: Pressed | null;
  onAction: (action: Action) => void;
  onUndo: () => void;
  onRestart: () => void;
  onPreview: (action: Action | null) => void;
}

const DPAD: { dir: Dir; label: string }[] = [
  { dir: "up", label: "上移" },
  { dir: "left", label: "左移" },
  { dir: "right", label: "右移" },
  { dir: "down", label: "下移" },
];

export function Controls({ disabled, noWait, transfer, trays, onLentClick, canUndo, restartsLeft, restartsCap, pressed = null, onAction, onUndo, onRestart, onPreview }: ControlsProps) {
  const { t, tf } = useI18n();
  const hover = (action: Action | null) => () => onPreview(action);
  // Keyboard play has no :active state, so the button it drove lights up instead.
  const echo = (id: string) =>
    pressed?.id === id ? <span key={pressed.seq} className="press-echo" aria-hidden /> : null;
  return (
    <div className="controls">
      <div className="dpad" role="group" aria-label={t("移动控制")}>
        {DPAD.map(({ dir, label }) => {
          const owner = trays.find(tray => tray.key === dir);
          const lentLabel = owner && tf("{arrow} 已借给托盘 {id}", { arrow: DIR_ARROWS[dir], id: owner.id });
          const preview = owner ? null : { type: "move" as const, dir };
          return (
            <button
              key={dir}
              type="button"
              className={`dpad-btn dpad-${dir} ${owner ? "is-lent" : ""}`}
              style={{ gridArea: dir }}
              disabled={disabled}
              aria-label={lentLabel ?? t(label)}
              onClick={() => owner ? onLentClick(dir) : onAction({ type: "move", dir })}
              onMouseEnter={hover(preview)}
              onMouseLeave={hover(null)}
              onFocus={hover(preview)}
              onBlur={hover(null)}
            >
              <span className="dpad-arrow" aria-hidden>
                <span className="sr-only">{DIR_ARROWS[dir]}</span>
                <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round" strokeLinejoin="round">
                  <path d="M12 20V4m-7 7 7-7 7 7" />
                </svg>
              </span>
              {owner && <span className={`dpad-owner tool-${owner.kind}`} aria-hidden>{owner.id}</span>}
              {transfer === dir && <span className="key-transfer" aria-hidden />}
              {echo(`dpad-${dir}`)}
            </button>
          );
        })}
        <button
          type="button"
          className="dpad-btn dpad-wait"
          style={{ gridArea: "wait" }}
          disabled={disabled || noWait}
          aria-label={noWait ? t("本局不能等待") : t("等待一回合")}
          onClick={() => onAction({ type: "wait" })}
          onMouseEnter={hover({ type: "wait" })}
          onMouseLeave={hover(null)}
          onFocus={hover({ type: "wait" })}
          onBlur={hover(null)}
        >
          {noWait ? <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" aria-hidden>
            <circle cx="12" cy="12" r="9" /><path d="m5.5 5.5 13 13" />
          </svg> : <>
            <span className="dpad-wait-dot" aria-hidden />
            <span className="dpad-wait-text">{t("等待")}</span>
          </>}
          {echo("dpad-wait")}
        </button>
      </div>
      <div className="control-side">
        <button
          type="button"
          className="btn"
          disabled={!canUndo}
          aria-keyshortcuts="Z"
          onClick={onUndo}
        >
          <svg width="16" height="16" viewBox="0 0 20 20" fill="none" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" strokeLinejoin="round" aria-hidden>
            <path d="m7.5 3.5-5 5 5 5M3 8.5h9a5 5 0 0 1 5 5v2" />
          </svg>
          {t("撤销")}
          {echo("undo")}
        </button>
        <button
          type="button"
          className={`btn restart-btn ${restartsLeft === 0 ? "is-spent" : ""}`}
          aria-keyshortcuts="R"
          onClick={onRestart}
        >
          <svg width="16" height="16" viewBox="0 0 20 20" fill="none" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" strokeLinejoin="round" aria-hidden>
            <path d="M3 3v5h5M3.5 8a6.8 6.8 0 1 1 .5 5" />
          </svg>
          {restartsLeft !== null ? tf("重来 {n}/{cap}", { n: restartsLeft, cap: restartsCap }) : t("重新开始")}
          {echo("restart")}
        </button>
      </div>
    </div>
  );
}