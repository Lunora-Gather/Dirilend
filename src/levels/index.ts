import raw from "./levels.json";
import { parseLevel, type RawLevel } from "./parse";

export const LEVELS = (raw.levels as RawLevel[]).map(parseLevel);
const byId = new Map(LEVELS.map(level => [level.id, level]));
if (byId.size !== LEVELS.length) throw new Error("Duplicate campaign level id");

export function levelById(id: string) {
  return byId.get(id);
}
