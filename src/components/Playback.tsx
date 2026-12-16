import { useEffect, useState } from "react";
import { useI18n } from "../lib/i18n";

/** Both players only index immutable frames. A manual step or scrub always pauses. */
export function usePlayback(length: number, loop = false) {
  const [position, setPosition] = useState(0);
  const [playing, setPlaying] = useState(loop);
  const last = length - 1;
  const index = Math.min(position, last);
  const ended = index === last;

  useEffect(() => {
    if (!playing) return;
    if (ended && !loop) {
      setPlaying(false);
      return;
    }
    const timer = window.setTimeout(() => {
      setPosition(ended ? 0 : index + 1);
    }, loop ? (ended ? 2300 : 1450) : 900);
    return () => window.clearTimeout(timer);
  }, [playing, ended, loop, index]);

  function seek(next: number) {
    setPlaying(false);
    setPosition(Math.max(0, Math.min(next, last)));
  }
  function toggle() {
    if (!playing && ended) setPosition(0);
    setPlaying(!playing);
  }
  return { index, last, playing, seek, toggle };
}

export function Playback({ player }: { player: ReturnType<typeof usePlayback> }) {
  const { t } = useI18n();
  const { index, last, playing, seek, toggle } = player;
  const label = playing ? t("暂停") : index === last ? t("重播") : t("播放");
  return (
    <div className="playback">
      <button type="button" aria-label={t("上一步")} title={t("上一步")} disabled={!index} onClick={() => seek(index - 1)}>
        <svg viewBox="0 0 24 24" aria-hidden><path d="M6 5v14M19 5 9 12l10 7Z" /></svg>
      </button>
      <button type="button" className="play-toggle" aria-label={label} title={label} onClick={toggle}>
        <svg viewBox="0 0 24 24" aria-hidden>
          {playing ? <path d="M8 5v14m8-14v14" strokeWidth="4"/> : <path d="M7 4v16l13-8Z" fill="currentColor"/>}
        </svg>
      </button>
      <button type="button" aria-label={t("下一步")} title={t("下一步")} disabled={index === last} onClick={() => seek(index + 1)}>
        <svg viewBox="0 0 24 24" aria-hidden><path d="M18 5v14M5 5l10 7-10 7Z" /></svg>
      </button>
    </div>
  );
}
