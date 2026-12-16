/** Lend / recover options for the selected tray.
 *  On touch devices the first tap arms (and previews) an option,
 *  the second tap commits — so mobile also gets a pre-commit preview. */
import { useRef } from "react";
import { inTrayRange, trayActions } from "../engine/engine";
import { ALL_DIRS, DIR_ARROWS, type Action, type GameState, type TrayAction, type TrayState } from "../engine/types";
import { useI18n } from "../lib/i18n";

interface TrayPanelProps {
  state: GameState;
  tray: TrayState;
  cycle?: () => void;
  suggestion: TrayAction | null;
  linked?: [string, string];
  armed: TrayAction | null;
  isTouch: boolean;
  onArm: (action: TrayAction) => void;
  onOption: (action: TrayAction) => void;
  onPreview: (action: Action | null) => void;
  onClose: () => void;
}

function sameAction(a: TrayAction | null, b: TrayAction): boolean {
  if (!a || a.type !== b.type) return false;
  if (a.type === "lend" && b.type === "lend") return a.trayId === b.trayId && a.dir === b.dir;
  if (a.type === "recover" && b.type === "recover") return a.trayId === b.trayId;
  return false;
}

export function TrayPanel({
  state,
  tray,
  cycle,
  suggestion,
  linked,
  armed,
  isTouch,
  onArm,
  onOption,
  onPreview,
  onClose,
}: TrayPanelProps) {
  const { t, tf } = useI18n();
  // WebKit can send a mouse click after touch pointerdown/up. Capture the
  // initiating pointer on this control only, without cancelling native clicks.
  const pointer = useRef<{ button: HTMLButtonElement; type: string } | null>(null);
  const paired = linked?.includes(tray.id);
  const count = paired ? state.trays.filter(t => linked?.includes(t.id) && t.key).length : 0;
  const inRange = inTrayRange(state, tray);
  const options = trayActions(state, tray).map(action => action.type === "recover"
    ? {
        action,
        label: tf("收回 {arrow}", { arrow: DIR_ARROWS[tray.key!] }),
        cls: "opt-recover",
        kbd: "0",
      }
    : {
        action,
        label: tf("借出 {arrow}", { arrow: DIR_ARROWS[action.dir] }),
        cls: `opt-lend key-${tray.kind.toLowerCase()}`,
        kbd: String(ALL_DIRS.indexOf(action.dir) + 1),
      });

  return (
    <div className="traypanel" role="group" aria-label={tf("托盘 {id} 操作", { id: tray.id })}>
      {/* the dismiss lives in the header, not beside the lend options: at option
          height it read as a third action and made the card taller than the socket */}
      <div className="traypanel-head">
        {cycle ? (
          <button type="button" className="traypanel-title cycle-tray" onClick={cycle}
            data-suggested={(suggestion && suggestion.trayId !== tray.id) || undefined}
            aria-label={tf("切换托盘，当前 {id}", { id: tray.id })}>
            {tray.id} ⇄ {paired && <span className="link-count">{count}/2</span>}
          </button>
        ) : (
          <span className="traypanel-title">
            <span className={`dot dot-${tray.kind.toLowerCase()}`} aria-hidden />
            <span className={paired ? "paired-name" : "full-name"}>{paired ? t("联动") : t(tray.kind === "H" ? "横向托盘" : "纵向托盘")}</span>
            {tray.id}
            {paired && <span className="link-count">{count}/2</span>}
          </span>
        )}
        <button type="button" className="btn traypanel-close" onClick={onClose} aria-label={t("关闭托盘操作")}>
          ✕
        </button>
      </div>
      <div className="traypanel-options">
        {!inRange && <span className="traypanel-note">{t("请靠近托盘")}</span>}
        {inRange && options.length === 0 && (
          <span className="traypanel-note">
            {tray.key !== null ? "" : t("没有可借的方向键")}
          </span>
        )}
        {options.map(({ action, label, cls, kbd }) => {
          const isArmed = sameAction(armed, action);
          return (
            <button
              key={label}
              aria-keyshortcuts={kbd}
              data-suggested={sameAction(suggestion, action) || undefined}
              data-direction={action.type === "lend" ? action.dir : undefined}
              type="button"
              className={`btn opt ${cls} ${isArmed ? "is-armed" : ""}`}
              onPointerDown={event => {
                pointer.current = { button: event.currentTarget, type: event.pointerType };
              }}
              onPointerCancel={() => { pointer.current = null; }}
              onKeyDown={() => { pointer.current = null; }}
              onClick={event => {
                const start = pointer.current;
                pointer.current = null;
                const type = start?.button === event.currentTarget
                  ? start.type
                  : (event.nativeEvent as PointerEvent).pointerType;
                const confirm = type ? type !== "mouse" : isTouch && event.detail > 0;
                if (confirm && !isArmed) onArm(action);
                else onOption(action);
              }}
              onMouseEnter={() => !isTouch && onPreview(action)}
              onMouseLeave={() => !isTouch && onPreview(null)}
              onFocus={() => !isTouch && onPreview(action)}
              onBlur={() => !isTouch && onPreview(null)}
            >
              {isArmed ? tf("确认{label}", { label }) : label}
            </button>
          );
        })}
      </div>
    </div>
  );
}