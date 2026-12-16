import { readFileSync, readdirSync } from "node:fs";
import { join } from "node:path";
import { fileURLToPath } from "node:url";
import { describe, expect, it } from "vitest";
import { DAILY_BOARDS, DAILY_DESIGNS } from "../levels/dailyDesigns";
import { SECRETS } from "../levels/secrets";
import { OPENINGS } from "../game/clues";
import { LEVELS } from "../levels";
import { ILLEGAL_TEXT } from "../hooks/useGame";
import { CHAPTERS, DAILY_GEARS, MEDAL_LABEL } from "./progress";
import { EN } from "./i18n.en";
import { translate } from "./i18n";

const srcDir = fileURLToPath(new URL("..", import.meta.url));
const componentDir = join(srcDir, "components");
const uiFiles = [
  join(srcDir, "App.tsx"),
  join(srcDir, "hooks", "useGame.ts"),
  join(srcDir, "hooks", "useGameInput.ts"),
  ...readdirSync(componentDir)
    .filter((file) => /\.tsx?$/.test(file) && !file.includes(".test."))
    .map((file) => join(componentDir, file)),
];

describe("i18n dictionary", () => {
  it("covers every direct UI translation key", () => {
    const missing: string[] = [];
    for (const file of uiFiles) {
      const text = readFileSync(file, "utf8");
      for (const match of text.matchAll(/\btf?\("([^"]+)"/g)) {
        if (!(match[1] in EN)) missing.push(`${file.split("/").pop()}: ${match[1]}`);
      }
    }
    expect(missing).toEqual([]);
  });

  it("covers campaign, daily, chapter, gear, hint, and medal copy", () => {
    const sources = [
      ...Object.values(OPENINGS),
      ...[...LEVELS, ...SECRETS].flatMap((level) => [level.name, level.tagline]),
      ...DAILY_BOARDS.flatMap((level) => [level.name, level.tagline]),
      ...Object.values(DAILY_DESIGNS).flatMap((design) => [design[1].tagline, design[3].tagline]),
      ...CHAPTERS.flatMap((chapter) => [chapter.name, chapter.tagline]),
      ...DAILY_GEARS.flatMap((gear) => [gear.name, gear.tag]),
      ...Object.values(MEDAL_LABEL),
      ...Object.values(ILLEGAL_TEXT),
    ];
    for (const source of sources) {
      expect(EN[source], source).toBeTypeOf("string");
      expect(translate("zh-TW", source), source).not.toBe("");
    }
  });

  it("keeps English template placeholders aligned with the source", () => {
    const placeholders = (text: string) => [...(text.match(/\{\w+\}/g) ?? [])].sort();
    for (const [source, english] of Object.entries(EN)) {
      expect(placeholders(english), source).toEqual(placeholders(source));
    }
  });

  it("translates representative UI text and interpolates templates", () => {
    expect(translate("zh-CN", "方向有限，可能无限")).toBe("方向有限，可能无限");
    expect(translate("zh-TW", "方向有限，可能无限")).toBe("方向有限，可能無限");
    expect(translate("en", "方向有限，可能无限")).toBe("Finite directions, infinite possibilities");
    expect(translate("en", "第{ord}章 · {name}", { ord: "2", name: "Advanced" })).toBe(
      "Chapter 2 · Advanced",
    );
    expect(translate("en", "{tray}，持有{arrow}键", { tray: "Tray A", arrow: "→" })).toBe(
      "Tray A, holding →",
    );
  });
});
