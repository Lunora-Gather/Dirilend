/** Board rendering: cells, trays, player, preview ghosts. Display only —
 *  every position comes straight from the rule engine. */
import { useId, useMemo, type CSSProperties } from "react";
import { inTrayRange, linkPowered, playerHolds } from "../engine/engine";
import type { Nudge } from "../hooks/useGame";
import type { ActionResult, Dir, GameState, LevelData, Pos, TrayBlockEvent, TurnEvents } from "../engine/types";
import { DIR_ARROWS } from "../engine/types";
import { toTraditional, useI18n } from "../lib/i18n";

interface BoardProps {
  level: LevelData;
  state: GameState;
  preview: ActionResult | null;
  lastEvents: TurnEvents | null;
  flashTrayId?: string;
  selectedTrayId?: string | null;
  nudge?: Nudge | null;
  disabled?: boolean;
  onTrayClick: (trayId: string) => void;
}

const pct = (n: number, total: number) => `${(n / total) * 100}%`;
const CELL_NAMES = { floor: "地板", void: "虚空", wall: "墙壁", exit: "出口" } as const;
const CELL_EN = { floor: "floor", void: "void", wall: "wall", exit: "exit" } as const;

/** How far the refused-move echo lunges, as a share of its own size. */
const BUMP: Record<Dir, { x: string; y: string }> = {
  up: { x: "0%", y: "-46%" },
  down: { x: "0%", y: "46%" },
  left: { x: "-46%", y: "0%" },
  right: { x: "46%", y: "0%" },
};

/** Match the CSS grid exactly, including responsive padding and gap tokens. */
function cellFrame(x: number, y: number, w: number, h: number): CSSProperties {
  return {
    left: `calc(${1 - (2 * x) / w} * var(--board-pad) + ${x / w} * var(--board-gap) + ${pct(x, w)})`,
    top: `calc(${1 - (2 * y) / h} * var(--board-pad) + ${y / h} * var(--board-gap) + ${pct(y, h)})`,
    width: `calc(${100 / w}% - ${2 / w} * var(--board-pad) - ${(w - 1) / w} * var(--board-gap))`,
    height: `calc(${100 / h}% - ${2 / h} * var(--board-pad) - ${(h - 1) / h} * var(--board-gap))`,
  };
}

function cellCenter(x: number, y: number, w: number, h: number): CSSProperties {
  const cx = (x + 0.5) / w;
  const cy = (y + 0.5) / h;
  return {
    left: `calc(${1 - 2 * cx} * var(--board-pad) + ${cx} * var(--board-gap) + ${pct(x + 0.5, w)})`,
    top: `calc(${1 - 2 * cy} * var(--board-pad) + ${cy} * var(--board-gap) + ${pct(y + 0.5, h)})`,
  };
}

// Walking onto a running tray makes a two-leg turn. Preserve the corner
// in both the forecast and the short wake left by the previous turn.
function journey(events: TurnEvents, destination: Pos) {
  const ride = events.playerRode && events.trayMoves.find(m => m.to.x === destination.x && m.to.y === destination.y);
  const points: Pos[] = [];
  if (events.playerMove) points.push(events.playerMove.from);
  if (ride) points.push(ride.from);
  return [...points, destination].map(p => `${p.x + 0.5},${p.y + 0.5}`).join(" ");
}

export function Board({
  level,
  state,
  preview,
  lastEvents,
  flashTrayId,
  selectedTrayId,
  nudge = null,
  disabled = false,
  onTrayClick,
}: BoardProps) {
  const { lang, t, tf } = useI18n();
  const { width: w, height: h } = level;
  const riding = state.trays.find((t) => t.x === state.player.x && t.y === state.player.y);
  const previewState = preview?.legal ? preview.state : null;
  const paired = level.linked;
  const powered = linkPowered(level, state);
  const linkCount = paired ? state.trays.filter(t => paired.includes(t.id) && t.key).length : 0;
  const linkLabel = paired ? tf("联动 {a} 和 {b}，已借 {n}/2", { a: paired[0], b: paired[1], n: linkCount }) : "";
  const blockedNow = new Map(lastEvents?.blocked.map((b) => [b.trayId, b]) ?? []);
  const blockerIds = new Set(lastEvents?.blocked.map((b) => b.blockerTrayId).filter((id): id is string => Boolean(id)) ?? []);
  const movedNow = new Set(lastEvents?.trayMoves.map((m) => m.trayId) ?? []);
  const nextMoves = new Set(preview?.events.trayMoves.map((m) => m.trayId) ?? []);
  const playerMoved = Boolean(lastEvents?.playerMove || lastEvents?.playerRode);
  const descriptionId = useId();
  const gates = level.gates?.map(g => ({
    ...g, open: !playerHolds(state, g.dir),
    changes: previewState && playerHolds(previewState, g.dir) !== playerHolds(state, g.dir),
  }));
  const gateSummary = gates?.map(g => tf("第{x}列第{y}行，{arrow}门{status}", {
    x: g.x + 1, y: g.y + 1, arrow: DIR_ARROWS[g.dir], status: g.open ? t("已开") : t("已关"),
  })).join(" ");

  const blockedText = (reason: TrayBlockEvent["reason"], blockerTrayId?: string): string => {
    switch (reason) {
      case "tray": return tf("本回合被 {id} 挡住", { id: blockerTrayId ?? t("另一台托盘") });
      case "gate": return t("先借出门上的方向键");
      case "wall": return t("本回合被墙壁挡住");
      case "bounds": return t("本回合已到棋盘边缘");
      case "player": return t("本回合被玩家挡住");
      case "conflict": return t("本回合与另一台托盘争位");
      default: return t("本回合被阻挡");
    }
  };

  // Terrain is static. Only the small live summary changes each turn.
  const terrain = useMemo(() => {
    if (lang === "en") return [
      `${w} columns, ${h} rows.`,
      ...level.cells.map((row, y) => `Row ${y + 1}: ${row.map((cell, x) => `col ${x + 1} ${CELL_EN[cell]}`).join(", ")}.`),
      `Exit at column ${level.exit.x + 1}, row ${level.exit.y + 1}.`,
    ].join(" ");
    const zh = [
      `${w} 列 ${h} 行。`,
      ...level.cells.map((row, y) => `第 ${y + 1} 行：${row.map((cell, x) => `${x + 1} 列${CELL_NAMES[cell]}`).join("，")}。`),
      `出口位于 ${level.exit.x + 1} 列 ${level.exit.y + 1} 行。`,
    ].join(" ");
    return lang === "zh-TW" ? toTraditional(zh) : zh;
  }, [level, w, h, lang]);

  const liveSummary = useMemo(() => {
    if (lang === "en") {
      return [
        `Turn ${state.turn}.`,
        `Player at column ${state.player.x + 1}, row ${state.player.y + 1}${riding ? `, riding tray ${riding.id}` : ""}.`,
        `Trays: ${state.trays.map((tray) => `${tray.id} at column ${tray.x + 1}, row ${tray.y + 1}, ${tray.key ? `holding ${DIR_ARROWS[tray.key]}` : "no key"}`).join("; ")}.`,
      ].join(" ");
    }
    const zh = [
      `第 ${state.turn} 回合。`,
      `玩家位于 ${state.player.x + 1} 列 ${state.player.y + 1} 行${riding ? `，乘坐托盘 ${riding.id}` : ""}。`,
      `托盘：${state.trays.map((tray) => `${tray.id} 在 ${tray.x + 1} 列 ${tray.y + 1} 行，${tray.key ? `持有${DIR_ARROWS[tray.key]}键` : "未持键"}`).join("；")}。`,
    ].join(" ");
    return lang === "zh-TW" ? toTraditional(zh) : zh;
  }, [lang, riding, state.player, state.trays, state.turn]);

  return (
    <div
      className={`board ${state.won ? "is-won" : ""}`}
      role="group"
      aria-label={tf("{name} 棋盘，{w} 列 {h} 行", { name: t(level.name), w, h })}
      aria-describedby={descriptionId}
      tabIndex={0}
      style={{ "--cols": w, "--ratio": w / h } as CSSProperties}
    >
      <span id={descriptionId} className="sr-only">{terrain} {liveSummary} {linkLabel} {gateSummary}</span>
      <span className="sr-only" role="status" aria-live="polite" aria-atomic="true">{liveSummary} {linkLabel} {gateSummary}</span>

      {/* terrain */}
      <div
        className="board-cells"
        style={{ gridTemplateColumns: `repeat(${w}, 1fr)`, gridTemplateRows: `repeat(${h}, 1fr)` }}
      >
        {level.cells.flatMap((row, y) =>
          row.map((cell, x) => (
            <div key={`${x}-${y}`} className={`cell cell-${cell}`}>
              {cell === "exit" && (
                <span className="exit-mark" aria-hidden>
                  {/* doorway + outward arrow: reads as "leave here", not a target */}
                  <svg className="exit-glyph" viewBox="0 0 24 24" fill="none">
                    <path d="M9 4H6a2 2 0 0 0-2 2v12a2 2 0 0 0 2 2h3" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round" />
                    <path d="M10 12h10" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" />
                    <path d="M16 8l4 4-4 4" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round" />
                  </svg>
                </span>
              )}
            </div>
          )),
        )}
      </div>

      {gates?.map(g => (
        <div key={`${g.x}-${g.y}`} className="key-gate" data-open={g.open} data-preview={g.changes || undefined}
          style={cellFrame(g.x, g.y, w, h)} aria-hidden>
          <svg viewBox="0 0 40 40" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round">
            <path className="gate-left" d="M13 7H8v26h5" />
            <path className="gate-right" d="M27 7h5v26h-5" />
            <path transform={`rotate(${{ up: 0, right: 90, down: 180, left: 270 }[g.dir]} 20 20)`}
              strokeLinejoin="round" d="M20 26V14m-5 5 5-5 5 5"/>
          </svg>
        </div>
      ))}

      {lastEvents && playerMoved && (
        <svg key={state.turn} className="wake" viewBox={`0 0 ${w} ${h}`} preserveAspectRatio="none" aria-hidden>
          <polyline points={journey(lastEvents, state.player)} data-ride={lastEvents.playerRode} />
        </svg>
      )}

      {/* preview trajectories */}
      {previewState && preview && (
        <svg className="board-traces" viewBox={`0 0 ${w} ${h}`} preserveAspectRatio="none" aria-hidden>
          {preview.events.trayMoves.map((m) => {
            const kind = state.trays.find((t) => t.id === m.trayId)?.kind;
            return (
              <line
                key={m.trayId}
                x1={m.from.x + 0.5}
                y1={m.from.y + 0.5}
                x2={m.to.x + 0.5}
                y2={m.to.y + 0.5}
                className={`trace trace-${kind === "H" ? "h" : "v"}`}
              />
            );
          })}
          {preview.events.blocked.map((b) => {
            const t = state.trays.find((x) => x.id === b.trayId)!;
            return (
              <line
                key={b.trayId}
                x1={t.x + 0.5}
                y1={t.y + 0.5}
                x2={b.target.x + 0.5}
                y2={b.target.y + 0.5}
                className="trace trace-blocked"
              />
            );
          })}
          {(preview.events.playerMove || preview.events.playerRode) && (
            <polyline points={journey(preview.events, previewState.player)} className="trace trace-player" />
          )}
        </svg>
      )}

      {/* trays */}
      {state.trays.map((tray) => {
        const blocked = blockedNow.get(tray.id);
        const blockedLabel = blocked ? blockedText(blocked.reason, blocked.blockerTrayId) : null;
        const flashing = flashTrayId === tray.id;
        const selected = selectedTrayId === tray.id;
        const moved = movedNow.has(tray.id);
        const blocker = blockerIds.has(tray.id);
        const canMoveNext = Boolean(tray.key && nextMoves.has(tray.id));
        const orient = `${t(tray.kind === "H" ? "横向托盘" : "纵向托盘")} ${tray.id}`;
        let trayLabel = tray.key
          ? tf("{tray}，持有{arrow}键", { tray: orient, arrow: DIR_ARROWS[tray.key] })
          : tf("{tray}，未持键", { tray: orient });
        const linked = paired?.includes(tray.id);
        if (linked) trayLabel = tf("{a}，{b}", { a: trayLabel, b: linkLabel });
        if (blockedLabel) {
          trayLabel = tf("{a}，{b}", { a: trayLabel, b: blockedLabel });
          if (canMoveNext) trayLabel = tf("{a}，{b}", { a: trayLabel, b: t("下一回合可移动") });
        }
        return (
          <button
            key={tray.id}
            type="button"
            className={`entity tray-slot ${!disabled && inTrayRange(state, tray) ? "is-near" : ""} ${selected ? "is-selected" : ""} ${flashing ? "is-flash" : ""} ${
              riding?.id === tray.id ? "has-rider" : ""
            } ${tray.key ? "is-keyed" : ""} ${blocked ? "is-blocked" : ""} ${blocker ? "is-blocker" : ""}`}
            style={cellFrame(tray.x, tray.y, w, h)}
            disabled={disabled}
            onClick={() => onTrayClick(tray.id)}
            aria-pressed={selected}
            aria-label={trayLabel}
            data-tray-id={tray.id}
            data-link={linked ? (powered ? "on" : linkCount && !tray.key ? "waiting" : "off") : undefined}
          >
            <span key={blocked ? state.turn : "idle"} className={`tray-body tray-${tray.kind.toLowerCase()}`}>
              {tray.kind === "H" ? (
                <svg className="tray-arrows" viewBox="0 0 44 16" aria-hidden>
                  <path d="M9 3 4 8l5 5" fill="none" stroke="currentColor" strokeWidth="2.6" strokeLinecap="round" strokeLinejoin="round" />
                  <path d="M35 3l5 5-5 5" fill="none" stroke="currentColor" strokeWidth="2.6" strokeLinecap="round" strokeLinejoin="round" />
                </svg>
              ) : (
                <svg className="tray-arrows tray-arrows-v" viewBox="0 0 16 44" aria-hidden>
                  <path d="M3 9 8 4l5 5" fill="none" stroke="currentColor" strokeWidth="2.6" strokeLinecap="round" strokeLinejoin="round" />
                  <path d="M3 35l5 5 5-5" fill="none" stroke="currentColor" strokeWidth="2.6" strokeLinecap="round" strokeLinejoin="round" />
                </svg>
              )}
              {tray.key ? (
                <span className={`tray-key key-${tray.kind.toLowerCase()}`}>{DIR_ARROWS[tray.key]}</span>
              ) : (
                <span className="tray-socket" aria-hidden />
              )}
              {/* a recovered key leaves the tray instead of vanishing */}
              {tray.key === null && lastEvents?.recovered?.trayId === tray.id && (
                <span key={`out-${state.turn}`} className="tray-key key-out" aria-hidden>
                  {DIR_ARROWS[lastEvents.recovered.dir]}
                </span>
              )}
              {moved && <span key={state.turn} className="move-flare" aria-hidden />}
            </span>
            {/* bay index sits in the slot corner so it never cuts the capsule rim */}
            <span className="tray-id">{tray.id}</span>
            {linked && (
              <svg aria-hidden className="link-mark" viewBox="0 0 24 24" fill="none"
                stroke="currentColor" strokeWidth="2.4" strokeLinecap="round">
                <path d="M9 14l6-6M11 6l2-2a5 5 0 0 1 7 7l-3 3M13 18l-2 2a5 5 0 0 1-7-7l3-3" />
              </svg>
            )}
            {blocked && (
              <span key={state.turn} className={`blocked-mark${canMoveNext ? " can-move" : ""}`} aria-hidden>
                {canMoveNext && tray.key ? DIR_ARROWS[tray.key] : "⊘"}
              </span>
            )}
          </button>
        );
      })}

      {/* player */}
      <div
        className={`entity player-slot ${riding ? "is-riding" : ""}`}
        style={cellFrame(state.player.x, state.player.y, w, h)}
        aria-label={tf("玩家位于 ({x}, {y})", { x: state.player.x + 1, y: state.player.y + 1 }) + (riding ? tf("，乘坐 {id}", { id: riding.id }) : "")}
      >
        <span className="player-halo" aria-hidden />
        {playerMoved && <span key={state.turn} className="player-ripple" aria-hidden />}
        {nudge?.kind === "bump" && nudge.dir && (
          <span
            key={nudge.seq}
            className="player-bump"
            style={{ "--bump-x": BUMP[nudge.dir].x, "--bump-y": BUMP[nudge.dir].y } as CSSProperties}
            aria-hidden
          />
        )}
        {nudge?.kind === "wait" && <span key={nudge.seq} className="player-pulse" aria-hidden />}
        <span className="player-core" />
      </div>

      {/* win spark burst, radiating from the exit */}
      {state.won && (
        <div
          className="win-burst"
          aria-hidden
          style={cellCenter(state.player.x, state.player.y, w, h)}
        >
          {Array.from({ length: 14 }, (_, i) => (
            <span
              key={i}
              className="win-spark"
              style={
                {
                  "--spark-a": `${i * (360 / 14)}deg`,
                  "--spark-d": `${30 + (i % 3) * 16}px`,
                  "--spark-t": `${i * 30}ms`,
                } as CSSProperties
              }
            />
          ))}
        </div>
      )}

      {/* preview ghosts */}
      {previewState && preview && (
        <div className="ghost-layer" aria-hidden>
          {preview.events.trayMoves.map((m) => {
            const kind = state.trays.find((t) => t.id === m.trayId)?.kind;
            return (
              <span
                key={m.trayId}
                className={`ghost ghost-tray ghost-${kind === "H" ? "h" : "v"}`}
                style={cellFrame(m.to.x, m.to.y, w, h)}
              />
            );
          })}
          {preview.events.blocked.map((b) => (
            <span
              key={b.trayId}
              className="ghost ghost-blocked"
              style={cellFrame(b.target.x, b.target.y, w, h)}
            >
              ⊘
            </span>
          ))}
          {(preview.events.playerMove || preview.events.playerRode) && (
            <span
              className="ghost ghost-player"
              style={cellFrame(previewState.player.x, previewState.player.y, w, h)}
            />
          )}
        </div>
      )}
    </div>
  );
}