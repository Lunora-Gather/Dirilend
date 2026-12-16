import { useEffect, useLayoutEffect, useRef, useState } from "react";
import { SECRETS, alternateRoom, secretFor } from "../levels/secrets";
import { LEVELS } from "../levels";
import { CHAPTERS, campaignStats, chapterLevels, chapterStats, isUnlocked, medalFor } from "../lib/progress";
import { chapterOrd, useI18n } from "../lib/i18n";
import { MedalIcon } from "./Medal";
import { MiniMap } from "./MiniMap";
import { Modal } from "./Modal";

/** Keep the chapter shortcuts in the fixed header. Only this small group
 * updates as the player scrolls past the 36 board previews. */
function ChapterNav() {
  const { lang, t, tf } = useI18n();
  const nav = useRef<HTMLDivElement>(null);
  const [visible, setVisible] = useState(0);
  // On tall screens several shortcuts can land at the same scroll limit.
  // Keep the explicit choice until the player actually scrolls away.
  const jumpTop = useRef<number | null>(null);

  useEffect(() => {
    const list = nav.current?.closest(".modal")?.querySelector<HTMLElement>(".modal-body");
    if (!list) return;
    const chapters = Array.from(list.querySelectorAll<HTMLElement>(".chapter"));
    const update = () => {
      if (jumpTop.current === list.scrollTop) return;
      jumpTop.current = null;
      const end = list.scrollTop + list.clientHeight >= list.scrollHeight - 1;
      const first = chapters.filter(section => section.offsetTop <= list.scrollTop + 24).length - 1;
      setVisible(end && list.scrollTop > 0 ? chapters.length - 1 : Math.max(0, first));
    };
    const current = chapters.findIndex(chapter => chapter.querySelector(".is-current"));
    if (current >= 0) {
      jumpTop.current = list.scrollTop;
      setVisible(current);
    } else update();
    const resize = () => {
      jumpTop.current = null;
      update();
    };
    list.addEventListener("scroll", update);
    window.addEventListener("resize", resize);
    return () => {
      list.removeEventListener("scroll", update);
      window.removeEventListener("resize", resize);
    };
  }, []);

  const jump = (index: number) => {
    const list = nav.current?.closest(".modal")?.querySelector<HTMLElement>(".modal-body");
    const target = list?.querySelectorAll<HTMLElement>(".chapter")[index];
    if (!list || !target) return;
    list.scrollTop = index === 0 ? 0 : target.offsetTop - 12;
    jumpTop.current = list.scrollTop;
    setVisible(index);
  };

  return (
    <div ref={nav} className="chapter-nav" role="group" aria-label={t("选择关卡")}>
      {CHAPTERS.map(({ id, name }, index) => {
        const label = tf("第{ord}章 · {name}", { ord: chapterOrd(lang, id), name: t(name) });
        return (
          <button key={id} type="button" aria-label={label} title={label}
            aria-current={index === visible ? "location" : undefined} onClick={() => jump(index)}>
            <span className="jump-number">{String(id).padStart(2, "0")}</span>
            <span className="jump-name">{t(name)}</span>
          </button>
        );
      })}
    </div>
  );
}

interface LevelSelectProps {
  currentId: string;
  secretId?: string;
  onSecret: (id: string) => void;
  confirmChange: boolean;
  completed: string[];
  inherited?: string[];
  best: Record<string, number>;
  challengeCompleted: string[];
  campaignDone: boolean;
  onCompletion: () => void;
  onSelect: (index: number) => void;
  onClose: () => void;
}

export function LevelSelect({ currentId, secretId, onSecret, confirmChange, completed, inherited, best, challengeCompleted, campaignDone, onCompletion, onSelect, onClose }: LevelSelectProps) {
  const { lang, t, tf } = useI18n();
  const current = useRef<HTMLButtonElement>(null);
  const [pending, setPending] = useState<number | null>(null);
  useLayoutEffect(() => {
    const card = current.current;
    const body = card?.closest(".modal-body");
    if (!card || !body) return;
    const bounds = card.getBoundingClientRect();
    const view = body.getBoundingClientRect();
    const chapter = card.closest<HTMLElement>(".chapter");
    if (chapter && chapter.offsetHeight + 24 <= body.clientHeight && !chapter.matches(".chapter:first-of-type")) {
      body.scrollTop = chapter.offsetTop - 12;
    } else if (bounds.bottom > view.bottom || bounds.top < view.top) {
      body.scrollTop += bounds.top - view.top - (view.height - bounds.height) / 2;
    }
  }, [currentId, secretId, pending]);

  if (pending !== null) {
    const cancel = () => setPending(null);
    return (
      <Modal key="confirm" title={t("切换关卡")} onClose={cancel}>
        <div className="win confirm-change">
          <p>{tf("进入「{name}」将重置战役棋盘和撤销记录。奖牌与最佳成绩保留。", { name: t(LEVELS[pending].name) })}</p>
          <div className="win-actions">
            <button type="button" className="btn" onClick={cancel}>{t("取消")}</button>
            <button type="button" className="btn btn-primary" onClick={() => onSelect(pending)}>{t("确认切换")}</button>
          </div>
        </div>
      </Modal>
    );
  }
  const overall = campaignStats(completed, best);
  return (
    <Modal title={t("选择关卡")} onClose={onClose} wide className="levels" headerActions={<ChapterNav />}>
      <div className="campaign-head">
        <span className="campaign-progress">
          {t("战役进度")} <strong>{overall.done}</strong> / {overall.total}
        </span>
        {campaignDone && (
          <button type="button" className="btn btn-primary campaign-done" onClick={onCompletion}>
            {t("战役结算")}
          </button>
        )}
        {overall.done > 0 && <span className="campaign-medals">
          <span className="campaign-medal medal-gold"><MedalIcon medal="gold" size={14} /> {overall.gold}<small>{t("金")}</small></span>
          <span className="campaign-medal medal-silver"><MedalIcon medal="silver" size={14} /> {overall.silver}<small>{t("银")}</small></span>
          <span className="campaign-medal medal-bronze"><MedalIcon medal="bronze" size={14} /> {overall.bronze}<small>{t("铜")}</small></span>
        </span>}
        <span className="campaign-bar" role="progressbar" aria-label={t("战役进度")} aria-valuemin={0} aria-valuemax={overall.total} aria-valuenow={overall.done}>
          <span className="campaign-bar-fill" style={{ width: `${(overall.done / overall.total) * 100}%` }} />
        </span>
      </div>
      {CHAPTERS.map((chapter) => {
        const stats = chapterStats(chapter.id, completed, best);
        const entries = chapterLevels(chapter.id);
        const secret = SECRETS.find(l => l.chapter === chapter.id);
        const room = secret && secretFor(secret.id, completed);
        const rush = room && alternateRoom(room);
        const active = room && (room.id === secretId || rush?.id === secretId);
        const award = room && medalFor(best[room.id], room.par);
        const rushAward = rush && medalFor(best[rush.id], rush.par);
        return (
          <section key={chapter.id} className="chapter">
            <header className="chapter-head">
              <span className="chapter-num">{tf("第{ord}章", { ord: chapterOrd(lang, chapter.id) })}</span>
              <span className="chapter-name">{t(chapter.name)}</span>
              {room && <button className={`secret-link${active ? " is-current" : ""}`}
                ref={active ? current : undefined}
                aria-current={active ? "step" : undefined}
                aria-label={[tf("秘境 · {name}", { name: t(room.name) }), rushAward && t("不等待") + " ✓"].filter(Boolean).join(" · ")}
                title={t(room.tagline)} type="button" onClick={() => onSecret(active && secretId ? secretId : room.id)}>
                {award ? <MedalIcon medal={award} size={15} /> : <span aria-hidden>✦</span>}
                {t(room.name)}
                {rushAward && <svg width="14" height="14" viewBox="0 0 24 24" fill="currentColor" aria-hidden>
                  <path d="M13 2 4 14h6l-1 8 9-12h-6z" />
                </svg>}
              </button>}
              <span className="chapter-count">{stats.done}/{stats.total}</span>
            </header>
            <ul className="levellist">
              {entries.map(({ level, index }) => {
                const unlocked = level.id === currentId || isUnlocked(index, completed, inherited);
                const medal = medalFor(best[level.id], level.par);
                const done = completed.includes(level.id);
                return (
                  <li key={level.id}>
                    <button
                      type="button"
                      title={unlocked ? t(level.tagline) : t("未解锁")}
                      className={`levelcard ch-${chapter.id} ${!secretId && level.id === currentId ? "is-current" : ""} ${unlocked ? "" : "is-locked"}`}
                      disabled={!unlocked}
                      aria-current={!secretId && level.id === currentId ? "step" : undefined}
                      ref={!secretId && level.id === currentId ? current : undefined}
                      onClick={() => confirmChange && level.id !== currentId ? setPending(index) : onSelect(index)}
                    >
                      <span className="levelcard-index">{String(index + 1).padStart(2, "0")}</span>
                      <MiniMap level={level} className="levelcard-map" cell={9} />
                      <span className="levelcard-body">
                        <span className="levelcard-name">
                          {t(level.name)}
                          {medal && <MedalIcon medal={medal} size={15} />}
                          {challengeCompleted.includes(level.id) && (
                            <svg className="levelcard-challenge" width="13" height="13" viewBox="0 0 24 24" fill="currentColor" aria-label={t("挑战模式达成")}>
                              <path d="M13 2 4 14h6l-1 8 9-12h-6z" />
                            </svg>
                          )}
                          {done && !medal && <span className="levelcard-done">✓</span>}
                        </span>
                      </span>
                      <span className="levelcard-meta">
                        {unlocked ? (
                          <>
                            <span>{t("最短")} {level.par}</span>
                            {best[level.id] !== undefined && best[level.id] !== level.par && <span>{t("最佳")} {best[level.id]}</span>}
                          </>
                        ) : (
                          <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" aria-hidden>
                            <rect x="4" y="11" width="16" height="10" rx="2" />
                            <path d="M8 11V7a4 4 0 0 1 8 0v4" />
                          </svg>
                        )}
                      </span>
                    </button>
                  </li>
                );
              })}
            </ul>
          </section>
        );
      })}
    </Modal>
  );
}
