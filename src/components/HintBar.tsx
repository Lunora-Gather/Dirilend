import { useEffect, useRef, useState } from "react";
import type { Flash } from "../hooks/useGame";
import { useI18n } from "../lib/i18n";

interface HintBarProps {
  flash: Flash | null;
  hint: string | null;
  onDismissHint: () => void;
  undoSteps: number;
  onRewind: (steps: number) => void;
}

/** Long enough for the leave animation, short enough that the slot never reads as
 *  "still showing something". */
const LEAVE_MS = 180;

/** Warnings take priority over guidance. Keep the last message during its
 * fade-out without letting a timer remove a newer hint. */
export function HintBar({ flash, hint, onDismissHint, undoSteps, onRewind }: HintBarProps) {
  const { t, tf } = useI18n();
  const [leaving, setLeaving] = useState(false);
  const shown = useRef<{ flash: Flash | null; hint: string | null }>({ flash: null, hint: null });

  useEffect(() => {
    if (flash || hint) {
      shown.current = { flash, hint };
      setLeaving(false);
      return;
    }
    if (!shown.current.flash && !shown.current.hint) return;
    setLeaving(true);
    const id = window.setTimeout(() => {
      shown.current = { flash: null, hint: null };
      setLeaving(false);
    }, LEAVE_MS);
    return () => window.clearTimeout(id);
  }, [flash, hint]);

  const current = flash || hint ? { flash, hint } : shown.current;
  // A new message always wins over the previous one's exit.
  const isLeaving = leaving && !flash && !hint;

  if (current.flash?.announceOnly) {
    return <span className="sr-only" key={current.flash.seq} role="status">{current.flash.text}</span>;
  }
  if (current.flash) {
    return (
      <div
        key={current.flash.seq}
        className={`hintbar is-flash flash-${current.flash.kind} ${isLeaving ? "is-leaving" : ""}`}
        role="status"
      >
        {current.flash.text}
      </div>
    );
  }
  if (current.hint) {
    return (
      <div className={`hintbar is-hint ${isLeaving ? "is-leaving" : ""}`} role="status">
        <span>{current.hint}</span>
        {undoSteps > 0 && (
          <button className="hint-undo" type="button" onClick={() => onRewind(undoSteps)}>
            {tf("撤销 {n} 步", { n: undoSteps })}
          </button>
        )}
        <button type="button" className="hintbar-close" onClick={onDismissHint} aria-label={t("收起提示")}>
          ✕
        </button>
      </div>
    );
  }
  return null;
}
