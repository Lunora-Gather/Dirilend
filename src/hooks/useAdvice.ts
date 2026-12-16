import { useEffect, useState } from "react";
import type { Advice, Question } from "../game/advice";

export type AdviceState = Advice | { kind: "loading" };

/** Start solving only by explicit request. The identity check also protects
 * against a queued message arriving in the render before effect cleanup. */
export function useAdvice({ level, state, history }: Question, enabled: boolean) {
  const [request, setRequest] = useState<Question | null>(null);
  const [reply, setReply] = useState<AdviceState>({ kind: "loading" });
  const current = enabled && request?.state === state && request.level === level ? request : null;
  useEffect(() => {
    if (!current) {
      setRequest(null);
      return;
    }
    let worker: Worker | undefined;
    let done = false;
    const finish = (answer: AdviceState) => {
      if (!done) setReply(answer);
      done = true;
      worker?.terminate();
      clearTimeout(timer);
    };
    const fail = () => finish({ kind: "unknown" });
    const timer = window.setTimeout(fail, 4500);
    try {
      worker = new Worker(new URL("../game/advice.worker.ts", import.meta.url), { type: "module" });
      worker.onmessage = (event: MessageEvent<Advice>) => finish(event.data);
      worker.onerror = fail;
      worker.postMessage(current);
    } catch {
      fail();
    }
    return () => {
      done = true;
      clearTimeout(timer);
      worker?.terminate();
    };
  }, [current]);

  return {
    advice: current ? reply : null,
    close: () => setRequest(null),
    toggle: () => {
      if (!enabled || current) setRequest(null);
      else {
        setReply({ kind: "loading" });
        setRequest({ level, state, history: history.slice(-32) });
      }
    },
  };
}
