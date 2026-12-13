import { useEffect, useState } from "react";
import { todayKey } from "../lib/progress";

export function useLocalDay() {
  const [today, setToday] = useState(todayKey);
  // Daily rotation follows the player's local midnight, including tabs left open.
  useEffect(() => {
    let timer: number | undefined;
    const schedule = () => {
      window.clearTimeout(timer);
      const now = new Date();
      const next = new Date(now.getFullYear(), now.getMonth(), now.getDate() + 1);
      timer = window.setTimeout(() => {
        setToday(todayKey());
        schedule();
      }, Math.min(next.getTime() - now.getTime() + 100, 2_147_483_647));
    };
    const refresh = () => {
      setToday(todayKey());
      schedule();
    };
    const onVisibility = () => {
      if (document.visibilityState === "visible") refresh();
    };
    schedule();
    document.addEventListener("visibilitychange", onVisibility);
    window.addEventListener("focus", refresh);
    return () => {
      window.clearTimeout(timer);
      document.removeEventListener("visibilitychange", onVisibility);
      window.removeEventListener("focus", refresh);
    };
  }, []);

  return today;
}
