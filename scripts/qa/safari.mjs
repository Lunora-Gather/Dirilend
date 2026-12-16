// Exercise the production build on an isolated GitHub-hosted Mac.
import assert from "node:assert/strict";
import { spawn } from "node:child_process";
import { setTimeout as sleep } from "node:timers/promises";
import { preview, runnerImport } from "vite";

if (process.env.GITHUB_ACTIONS !== "true" || process.platform !== "darwin") {
  throw new Error("Native Safari smoke runs on the macOS Actions runner only.");
}

const site = await preview({ base: "/Dirilend/", preview: { host: "127.0.0.1", port: 0 } });
const driver = spawn("/usr/bin/safaridriver", ["-p", "4444"], { stdio: "inherit" });
let session = "";

async function request(path, body, method = body ? "POST" : "GET") {
  const response = await fetch("http://127.0.0.1:4444" + session + path, {
    method,
    body: JSON.stringify(body),
    headers: { "Content-Type": "application/json" },
    signal: AbortSignal.timeout(45000),
  });
  const { value } = await response.json();
  if (!response.ok) throw new Error(path + ": " + JSON.stringify(value));
  return value;
}

async function waitFor(test, message) {
  for (let i = 0; i < 60; i++) {
    if (await test()) return;
    await sleep(200);
  }
  throw new Error(message);
}

const evaluate = (script, ...args) => request("/execute/sync", { script, args });
async function click(selector) {
  const el = await request("/element", { using: "css selector", value: selector });
  const id = el["element-6066-11e4-a52e-4f735466cecf"];
  await request("/element/" + id + "/click", {});
}

try {
  await waitFor(() => request("/status").catch(() => false), "SafariDriver startup timed out");
  const { sessionId, capabilities } = await request("/session", {
    capabilities: { alwaysMatch: { browserName: "Safari" } },
  });
  session = "/session/" + sessionId;
  console.log("Running", capabilities.browserName, capabilities.browserVersion);
  await request("/timeouts", { implicit: 5000 });
  await request("/url", { url: site.resolvedUrls.local[0] });
  await waitFor(() => evaluate("return !!document.querySelector('.board')"), "No board");
  assert.ok(await evaluate(`
    const board = document.querySelector(".board").getBoundingClientRect();
    const pad = document.querySelector(".dpad").getBoundingClientRect();
    const lamp = document.querySelector(".ask-hint").getBoundingClientRect();
    return lamp.bottom < board.top && Math.abs(lamp.right - board.right) <= 2
      && board.width > 0 && board.top >= 0 && board.bottom <= innerHeight + 1
      && pad.height > 0 && pad.bottom <= innerHeight + 1 && document.documentElement.scrollWidth <= innerWidth;
  `), "Board or pad outside viewport");

  await click(".ask-hint");
  await waitFor(() => evaluate(`return document.querySelector(".cockpit").dataset.cue === "right"`), "Missing direction cue");
  assert.ok(await evaluate(`return !document.querySelector(".hintbar")`), "Duplicate movement hint");
  await click(".dpad-right");
  await click(".dpad-right");
  await click(".ask-hint");
  await waitFor(() => evaluate(`return !!document.querySelector(".hintbar.is-hint")`), "Missing lending cue");
  await click(".deck .nearby");
  await click(".opt-lend[data-suggested]");
  await click(".dpad-wait");
  await click(".ask-hint");
  await click(".opt-recover[data-suggested]");
  await click(".dpad-right");
  await waitFor(() => evaluate("return !!document.querySelector('.win-actions')"), "No settlement");
  assert.equal(await evaluate("return document.querySelector('.turnchip-num').textContent.trim()"), "6");
  await click(".win-actions .btn-primary");
  await waitFor(() => evaluate("return JSON.parse(localStorage.getItem('dirilend.save')).levelId === 'l05'"), "Next level not saved");
  await request("/refresh", {});
  await waitFor(() => evaluate("return document.querySelector('.level-name')?.textContent.includes('02')"), "Level 2 not restored");
  await click(".ask-hint");
  await waitFor(() => evaluate("return !!document.querySelector('.hint-step')"), "Level 2 clue missing");
  assert.ok(await evaluate("return !document.querySelector('.cockpit[data-cue], .ghost-layer')"));
  await click(".ask-hint");
  await waitFor(() => evaluate("return !!document.querySelector('.cockpit[data-cue]')"), "Step missing");
  console.log("Native Safari: layout, lending, riding, recovery, six-turn win, reload and staged hints passed.");

  // Seed only chapter completion in this isolated session. Use native
  // clicks to enter, open a gate, win, switch rules and return.
  const { module: { LEVELS } } = await runnerImport("./src/levels/index.ts");
  await evaluate(`
    const key = "dirilend.save";
    const save = JSON.parse(localStorage.getItem(key));
    save.completed = arguments[0];
    localStorage.setItem(key, JSON.stringify(save));
  `, LEVELS.filter(l => l.chapter === 1).map(l => l.id));
  await request("/refresh", {});
  await click(".levels-link");
  await click(".chapter .secret-link");
  await waitFor(() => evaluate("return document.querySelector('.key-gate')?.dataset.open === 'false'"), "Missing gate");
  await click(".dpad-right");
  await click(".deck .nearby");
  await click('.opt-lend[data-direction="right"]');
  await waitFor(() => evaluate("return document.querySelector('.key-gate')?.dataset.open === 'true'"), "Gate did not open");
  await click(".dpad-wait");
  await click(".opt-recover");
  await click(".dpad-right");
  await click(".win .secret-link");
  await waitFor(() => evaluate("return document.querySelector('.dpad-wait')?.disabled && !document.querySelector('.win')"), "No-wait variant missing");
  await click(".rules-link");
  await click(".playback button:last-child");
  assert.ok(await evaluate(`return document.querySelector(".lesson-step span").textContent.endsWith("/ 8")
    && document.querySelector(".lesson-board .key-gate")
    && !document.querySelector(".rules-keys").textContent.includes("空格")
    && document.querySelector(".play-toggle").getAttribute("aria-label") === "播放"`), "No-wait lesson mismatch");
  await click(".modal-rules .opt-close");
  assert.equal(await evaluate("return document.querySelector('.turnchip-num').textContent.trim()"), "0");
  console.log("Native Safari: rules demonstration, manual step and game isolation passed.");
  await click(".secret-exit");
  await waitFor(() => evaluate("return document.querySelector('.level-name')?.textContent.includes('02')"), "Campaign was lost");
  console.log("Native Safari: chapter unlock, key gate, secret win, no-wait switch and campaign return passed.");
} finally {
  if (session) await request("", undefined, "DELETE").catch(console.warn);
  driver.kill();
  await site.close();
}
