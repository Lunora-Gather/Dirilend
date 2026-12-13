/**
 * Strategy audit — run with `npm run audit` (AUDIT=1). Skipped in normal `npm test`.
 *
 * For every campaign level and every daily design it reports: shortest solution,
 * which trays it uses, lends/recovers, max simultaneous keys, same-turn multi-tray
 * moves, blocks, and the constraint ablations that decide whether a mechanism is
 * actually required by optimal play:
 *   - oneKeyShortest  > par  → simultaneous key lending is required;
 *   - noMultiShortest > par  → same-turn multi-tray motion is required;
 *   - withoutTray[id] == par → that tray is decoration for optimal play.
 */
import fs from "node:fs";
import { describe, it } from "vitest";
import { LEVELS } from "../levels";
import { dailyBaseById, dailyLevelFor } from "../levels/dailyDesigns";
import { DAILY_POOL, type DailyGear } from "./progress";
import { auditLevel, type LevelAudit } from "./strategy";

function summary(a: LevelAudit) {
  return {
    id: a.id,
    name: a.name,
    par: a.par,
    traysMoved: a.solution.traysMoved,
    traysLent: a.solution.traysLent,
    lends: a.solution.lends,
    recovers: a.solution.recovers,
    maxLent: a.solution.maxLent,
    multiMoveTurns: a.solution.multiMoveTurns,
    blocks: a.solution.blocks,
    shortestSolutions: a.shortestSolutions,
    oneKeyShortest: a.oneKeyShortest,
    twoKeyShortest: a.twoKeyShortest,
    noMultiShortest: a.noMultiShortest,
    withoutTray: a.withoutTray,
    budgetNote: a.budgetNote,
  };
}

const enabled = Boolean(process.env.AUDIT);

describe.skipIf(!enabled)("strategy audit", () => {
  it("audits the campaign", () => {
    const rows = LEVELS.map((l) => summary(auditLevel(l)));
    for (const r of rows) {
      const flags = [
        r.oneKeyShortest === r.par ? "1key-ok" : `1key:${r.oneKeyShortest}`,
        r.twoKeyShortest === r.par ? "" : `2key:${r.twoKeyShortest}`,
        r.noMultiShortest === r.par ? "nomulti-ok" : `nomulti:${r.noMultiShortest}`,
        Object.entries(r.withoutTray)
          .filter(([, v]) => v === r.par)
          .map(([t]) => `deco:${t}`)
          .join(",") || "",
      ].filter(Boolean);
      console.log(
        [
          r.id,
          r.name,
          `par ${r.par}`,
          `sols ${r.shortestSolutions}`,
          `trays ${r.traysMoved.join("+") || "-"}`,
          `lend ${r.lends}/${r.recovers}`,
          `maxLent ${r.maxLent}`,
          `multi ${r.multiMoveTurns}`,
          `blocks ${r.blocks}`,
          flags.join(" | "),
        ].join(" | "),
      );
    }
    fs.mkdirSync("audit", { recursive: true });
    fs.writeFileSync("audit/campaign.json", JSON.stringify(rows, null, 2));
  }, 600_000);

  it(`audits the ${DAILY_POOL.length * 3} daily designs`, () => {
    const rows: (ReturnType<typeof summary> & { board: string; gear: DailyGear })[] = [];
    for (const board of DAILY_POOL) {
      for (const gear of [1, 2, 3] as DailyGear[]) {
        const design = dailyLevelFor(board, gear);
        const base = dailyBaseById(board);
        if (!design || !base) continue;
        rows.push({ ...summary(auditLevel(design)), board: base.id, gear });
      }
    }
    for (const r of rows) {
      console.log(
        [
          `${r.board}/g${r.gear}`,
          `${r.name}`,
          `par ${r.par}`,
          `sols ${r.shortestSolutions}`,
          `trays ${r.traysMoved.join("+") || "-"}`,
          `lend ${r.lends}/${r.recovers}`,
          `maxLent ${r.maxLent}`,
          `multi ${r.multiMoveTurns}`,
          `blocks ${r.blocks}`,
        ].join(" | "),
      );
    }
    fs.mkdirSync("audit", { recursive: true });
    fs.writeFileSync("audit/daily.json", JSON.stringify(rows, null, 2));
  }, 600_000);
});
