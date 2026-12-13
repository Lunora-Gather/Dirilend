import type { Medal } from "../lib/progress";

const MEDAL_FILL: Record<Medal, string> = {
  gold: "var(--dl-gold)",
  silver: "var(--dl-silver)",
  bronze: "var(--dl-bronze)",
};

/** Small engraved medal disc, shared by level select and the win stamp. */
export function MedalIcon({ medal, size = 16 }: { medal: Medal; size?: number }) {
  const fill = MEDAL_FILL[medal];
  return (
    <svg width={size} height={size} viewBox="0 0 20 20" className={`medal-icon medal-${medal}`} aria-hidden>
      <circle cx="10" cy="10" r="8.2" fill="none" stroke={fill} strokeWidth="1.6" />
      <circle cx="10" cy="10" r="5" fill={fill} opacity="0.28" />
      {medal === "gold" ? (
        <path d="M10 5.6l1.3 2.7 3 .4-2.2 2.1.5 3-2.6-1.4-2.6 1.4.5-3-2.2-2.1 3-.4z" fill={fill} />
      ) : (
        <path d="M7 10.4l2.1 2.1 4-4.6" fill="none" stroke={fill} strokeWidth="1.7" strokeLinecap="round" strokeLinejoin="round" />
      )}
    </svg>
  );
}