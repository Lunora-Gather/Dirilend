import type { LevelData } from "../engine/types";

/** Static mini-map of a board: geometry + tray design + player/exit markers.
 *  Shared by the daily design preview and the campaign level-select thumbnails. */
export function MiniMap({
  level,
  className = "daily-map",
  cell = 22,
}: {
  level: LevelData;
  className?: string;
  cell?: number;
}) {
  const pitch = 13;
  const w = level.width * pitch - 1;
  const h = level.height * pitch - 1;
  return (
    <svg
      className={className}
      viewBox={`0 0 ${w} ${h}`}
      style={{ width: `min(100%, ${level.width * cell}px)` }}
      aria-hidden
    >
      {level.cells.map((row, y) =>
        row.map((cellType, x) => (
          <rect
            key={`${x}-${y}`}
            className={`mini-cell mini-cell-${cellType}`}
            x={x * pitch}
            y={y * pitch}
            width={pitch - 1}
            height={pitch - 1}
            rx={2}
          />
        )),
      )}
      <g
        transform={`translate(${level.exit.x * pitch + 1}, ${level.exit.y * pitch + 1})`}
        fill="none"
        stroke="var(--dl-exit)"
        strokeWidth={1.5}
        strokeLinecap="round"
        strokeLinejoin="round"
      >
        <path d="M4 1H2.5a1 1 0 0 0-1 1v6a1 1 0 0 0 1 1H4" />
        <path d="M4.5 5h5" />
        <path d="M7.5 3l2 2-2 2" />
      </g>
      {level.linked && (() => {
        const [a, b] = level.trays.filter(t => level.linked?.includes(t.id));
        return <line x1={a.x * pitch + 6} y1={a.y * pitch + 6} x2={b.x * pitch + 6} y2={b.y * pitch + 6}
          stroke="var(--site-fg)" strokeWidth="1.5" strokeDasharray="2 1" />;
      })()}
      {level.trays.map(tray => {
        const horizontal = tray.kind === "H";
        return (
          <g key={tray.id} color={horizontal ? "var(--dl-h)" : "var(--dl-v)"}
            transform={`translate(${tray.x * pitch + 6} ${tray.y * pitch + 6}) rotate(${horizontal ? 0 : 90})`}>
            <rect x="-5.2" y="-3.2" width="10.4" height="6.4" rx="2"
              fill="color-mix(in srgb, currentColor 18%, var(--site-bg))" stroke="currentColor" strokeWidth={cell > 12 ? 0.85 : 1.5} />
            {cell > 12 && (
              <path d="M-2.6 -1.3 -4 0l1.4 1.3M2.6 -1.3 4 0 2.6 1.3" fill="none"
                stroke="currentColor" strokeWidth=".9" strokeLinecap="round" strokeLinejoin="round" />
            )}
          </g>
        );
      })}
      <circle cx={level.player.x * pitch + 6} cy={level.player.y * pitch + 6}
        r={level.trays.some(t => t.x === level.player.x && t.y === level.player.y) ? 2 : 3.2} fill="var(--dl-player)" stroke="var(--site-bg)" strokeWidth=".45" />
    </svg>
  );
}
