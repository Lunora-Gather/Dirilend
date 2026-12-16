import type { Flash } from "../hooks/useGame";
import type { AdviceState } from "../hooks/useAdvice";
import { useI18n } from "../lib/i18n";
import { adviceText, describeAction } from "./guidance";

interface HintBarProps {
  flash: Flash | null;
  advice: AdviceState | null;
  onRewind: (steps: number) => void;
}

/** Clues need visible copy. Exact movement cues already appear on the pad. Keep the full
 * instruction available to screen readers even when the pad shows it. */
export function HintBar({ flash, advice, onRewind }: HintBarProps) {
  const { tf } = useI18n();
  if (flash) {
    return <div key={flash.seq} role="status"
      className={flash.announceOnly ? "sr-only" : `hintbar is-flash flash-${flash.kind}`}>{flash.text}</div>;
  }
  if (!advice) return null;
  const announcement = adviceText(advice, tf);
  if (advice.kind === "loading" || advice.kind === "step") {
    const action = advice.kind === "step" ? advice.action : null;
    return <>
      <span role="status" className="sr-only">{announcement}</span>
      {action && "trayId" in action && (
        <span className="hintbar is-hint" aria-hidden>{describeAction(action, tf)}</span>
      )}
    </>;
  }
  const undo = advice.kind === "dead-end" ? advice.undo : 0;
  return (
    <div className="hintbar is-hint" role="status">
      <span>{announcement}</span>
      {undo > 0 && (
        <button className="hint-undo" type="button" onClick={() => onRewind(undo)}>
          {tf("撤销 {n} 步", { n: undo })}
        </button>
      )}
    </div>
  );
}
