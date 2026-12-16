import { useEffect, useState } from "react";
import { clueFor } from "../game/clues";
import type { Advice, Question } from "../game/advice";

type Reply = Advice | { kind: "loading" };
export type AdviceState = Reply | { kind: "clue"; text: string };

/** Start solving only by explicit request. The identity check also protects
 * against a queued message arriving in the render before effect cleanup. */
export function useAdvice({ level, state, history }: Question, enabled: boolean) {
  const [request, setRequest] = useState<Question | null>(null);
  const [revealed, setRevealed] = useState(false);
  const [reply, setReply] = useState<Reply>({ kind: "loading" });
  const current = enabled && request?.state === state && request.level === level ? request : null;
  useEffect(() => {
    if (!current) {
      setRequest(null);
      return;
    }
    let worker: Worker | undefined;
    let done = false;
    const finish = (answer: Reply) => {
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

  const clue = current && !revealed && reply.kind === "step" && level.id !== "l01"
    ? clueFor(level, state, reply.action) : null;
  const advice: AdviceState | null = clue ? { kind: "clue", text: clue } : current ? reply : null;
  return {
    advice,
    close: () => setRequest(null),
    toggle: () => {
      if (clue) setRevealed(true);
      else if (!enabled || current) setRequest(null);
      else {
        setRevealed(false);
        setReply({ kind: "loading" });
        setRequest({ level, state, history: history.slice(-32) });
      }
    },
  };
}
