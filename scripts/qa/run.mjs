import { webkit } from "playwright-core";
import { preview } from "vite";
import { material } from "./material.mjs";
import { smoke } from "./smoke.mjs";
import { playthrough } from "./playthrough.mjs";

const args = process.argv.slice(2);
const target = args.find(a => !a.startsWith("--"));
let server;
let browser;
try {
  if (!target) server = await preview({ base: "/Dirilend/", preview: { host: "127.0.0.1", port: 0 } });
  const url = target ?? server.resolvedUrls.local[0];
  browser = await webkit.launch({ headless: true });
  if (!args.includes("--game-only")) {
    await material(browser, url);
    await smoke(browser, url);
  }
  if (!args.includes("--layout-only")) await playthrough(browser, url);
} finally {
  await browser?.close();
  await server?.close();
}
