import assert from "node:assert/strict";
import { devices } from "playwright-core";
import { runnerImport } from "vite";

const turn = async page => Number(await page.locator(".turnchip-num").textContent());
const saved = page => page.evaluate(() => JSON.parse(localStorage.getItem("dirilend.save")));

async function solve(page, level, solveLevel) {
  const directions = ["up", "right", "down", "left"];
  for (const action of solveLevel(level).actions) {
    if (action.trayId) {
      const selected = page.locator(`.tray-slot.is-selected[data-tray-id="${action.trayId}"]`);
      for (let i = 0; i < level.trays.length && !await selected.count(); i++) await page.keyboard.press("e");
      assert.equal(await selected.count(), 1, `${level.name}: cannot select ${action.trayId}`);
    }
    const dir = directions.indexOf(action.dir);
    const key = action.type === "move" ? "wdsa"[dir] : action.type === "lend" ? String(dir + 1)
      : action.type === "recover" ? "0" : "Space";
    await page.keyboard.press(key);
  }
}

async function campaign(page) {
  const { module: { LEVELS } } = await runnerImport("./src/levels/index.ts");
  const { module: { solveLevel } } = await runnerImport("./src/engine/solver.ts");
  let total = 0;
  for (const level of LEVELS) {
    assert.ok((await page.locator(".level-name").textContent()).includes(level.name));
    await solve(page, level, solveLevel);
    assert.equal(await turn(page), level.par, level.name);
    const chapterEnd = LEVELS[LEVELS.indexOf(level) + 1]?.chapter !== level.chapter;
    assert.equal(await page.locator(".chapter-clear").count(), Number(chapterEnd), level.name);
    assert.equal(await page.locator(".win .secret-link").count(), Number(chapterEnd));
    if (chapterEnd) {
      const medal = await page.locator(".win-medal").boundingBox();
      const link = await page.locator(".win .secret-link").boundingBox();
      assert.ok(link.x >= medal.x + medal.width + 8 || link.y >= medal.y + medal.height + 6,
        "unlock action must be separated from the medal");
    }
    await page.locator(".win-actions .btn-primary").click();
    total += level.par;
  }
  await page.locator(".completion").waitFor();
  await page.keyboard.press("Escape");
  await page.getByRole("button", { name: "选关" }).click();
  await page.locator(".levelcard.is-current").waitFor();
  assert.ok(await page.locator(".levelcard.is-current").evaluate(card => {
    const list = card.closest(".modal-body").getBoundingClientRect();
    const rect = card.getBoundingClientRect();
    return rect.top >= list.top && rect.bottom <= list.bottom;
  }), "level picker should open on the current level");
  await page.locator(".campaign-done").click();
  assert.equal((await saved(page)).completed.length, LEVELS.length);
  assert.equal(await page.locator(".completion .win-num").first().textContent(), String(total));
  console.log(`Campaign: ${LEVELS.length} levels, ${total} turns, settlement verified`);
}

// A large board and English labels stress the compact layouts more than level one.
async function compactLayouts(page) {
  const { module: { LEVELS } } = await runnerImport("./src/levels/index.ts");
  const { module: { createInitialState } } = await runnerImport("./src/engine/engine.ts");
  const last = LEVELS.at(-1);
  await page.evaluate(patch => {
    const key = "dirilend.save";
    localStorage.setItem(key, JSON.stringify({ ...JSON.parse(localStorage.getItem(key)), ...patch }));
  }, {
    levelId: last.id, state: createInitialState(last), completed: LEVELS.map(l => l.id),
    best: Object.fromEntries(LEVELS.map(l => [l.id, l.par])), theme: "light", language: "en",
  });
  await page.reload();
  await page.locator(".board").waitFor();
  assert.equal((await saved(page)).levelId, last.id);
  for (const [width, height] of [[320, 568], [568, 320], [540, 720], [600, 932], [650, 678], [912, 680], [981, 700]]) {
    await page.setViewportSize({ width, height });
    if (width === 320) {
      await page.locator(".levels-link").click();
      await page.locator(".campaign-done").click();
      assert.equal(await page.locator(".completion-medals .campaign-medal").count(), 3);
      assert.ok(await page.locator(".completion").evaluate(node => {
        const box = node.getBoundingClientRect();
        return [...node.querySelectorAll(".campaign-medal, .win-stat, .btn")].every(item => {
          const rect = item.getBoundingClientRect();
          return rect.left >= box.left - 1 && rect.right <= box.right + 1 && item.scrollWidth <= item.clientWidth + 1;
        });
      }), "English campaign summary clipped at 320px");
      await page.keyboard.press("Escape");
    }
    const pad = page.locator(".dpad");
    const before = await pad.boundingBox();
    const overflow = await page.evaluate(() => {
      const nodes = document.querySelectorAll(".board, .deck, .controls, .dpad-btn, .level-name");
      return [...nodes].filter(node => {
        const r = node.getBoundingClientRect();
        return r.x < -1 || r.y < -1 || r.right > innerWidth + 1 || r.bottom > innerHeight + 1
          || node.scrollWidth > node.clientWidth + 2;
      }).map(node => node.className);
    });
    assert.deepEqual(overflow, [], `${width}×${height} playfield overflow`);
    await page.locator(".nearby").click();
    await page.locator(".traypanel").waitFor();
    assert.deepEqual(await pad.boundingBox(), before, `${width}×${height} tray moved the D-pad`);
    assert.ok(await page.locator(".traypanel").evaluate(panel => {
      const bounds = panel.getBoundingClientRect();
      return [...panel.querySelectorAll("button")].every(button => {
        const rect = button.getBoundingClientRect();
        return rect.left >= bounds.left && rect.right <= bounds.right
          && rect.top >= bounds.top && rect.bottom <= bounds.bottom;
      });
    }), `${width}×${height} action escaped the tray panel`);
    await page.keyboard.press("Escape");
    await page.getByRole("button", { name: /^Daily challenge/ }).click();
    const start = page.locator(".daily .btn-primary");
    const initial = await start.boundingBox();
    for (const index of [0, 2, 1]) {
      await page.locator(".daily-gear").nth(index).click();
      const aligned = await start.evaluate(button => {
        const r = button.getBoundingClientRect();
        const gears = document.querySelector(".daily-gears").getBoundingClientRect();
        const modal = button.closest(".modal").getBoundingClientRect();
        return Math.abs(modal.left + modal.right - innerWidth) <= 2
          && Math.abs(modal.top + modal.bottom - innerHeight) <= 2
          && Math.abs(r.left - gears.left) < 1 && Math.abs(r.right - gears.right) < 1
          && r.top - gears.bottom >= 6 && r.top - gears.bottom <= 16;
      });
      assert.ok(aligned, `${width}×${height} misaligned daily dialog or action`);
      assert.deepEqual(await start.boundingBox(), initial, `${width}×${height} gear moved action`);
    }
    assert.ok(await start.evaluate(button => {
      const body = button.closest(".modal-body");
      const r = button.getBoundingClientRect();
      return body.scrollWidth <= body.clientWidth && r.top >= body.getBoundingClientRect().top
        && r.bottom <= Math.min(innerHeight, body.getBoundingClientRect().bottom) + 1;
    }), `${width}×${height} daily action must be visible before scrolling`);
    await page.keyboard.press("Escape");
  }
  console.log("Compact layouts: final board, stable D-pad and visible daily action verified");
}

async function touch(page) {
  const tap = selector => page.locator(selector).tap();
  await page.getByRole("button", { name: "设置" }).tap();
  await page.getByRole("switch", { name: "深色模式" }).tap();
  await page.keyboard.press("Escape");
  await page.locator(".modal-backdrop").waitFor({ state: "detached" });
  assert.equal(await page.locator("html").getAttribute("data-theme"), "light");
  await tap(".dpad-right");
  await tap(".dpad-right");
  const pad = page.locator(".dpad-right");
  const beforeSelect = await pad.boundingBox();
  await page.locator('.cockpit[data-lesson="tray"]').waitFor();
  await tap(".nearby");
  await page.locator(".traypanel").waitFor();
  assert.deepEqual(await pad.boundingBox(), beforeSelect, "selection must not move the controls");
  for (const [selector, before] of [[".opt-lend:first-child", 2], [".opt-recover", 4]]) {
    await tap(selector);
    assert.equal(await turn(page), before);
    const armed = page.locator(".opt.is-armed");
    await armed.waitFor();
    // An old light-theme gradient used to paint over the solid confirmation fill.
    assert.ok(await armed.evaluate(button => {
      const style = getComputedStyle(button);
      const luminance = rgb => rgb.match(/\d+/g).slice(0, 3).reduce((sum, n, i) => {
        const v = Number(n) / 255;
        return sum + [0.2126, 0.7152, 0.0722][i] * (v <= 0.04045 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4);
      }, 0);
      const fg = luminance(style.color), bg = luminance(style.backgroundColor);
      return style.backgroundImage === "none" && style.backgroundColor.startsWith("rgb(")
        && (Math.max(fg, bg) + 0.05) / (Math.min(fg, bg) + 0.05) >= 4.5;
    }), "touch confirmation must have a readable solid fill");
    await tap(selector);
    assert.equal(await turn(page), before + 1);
    if (before === 2) {
      await page.locator('.cockpit[data-lesson="wait"]').waitFor();
      await tap(".dpad-wait");
      await page.locator('.cockpit[data-lesson="recover"]').waitFor();
    }
  }
  await tap(".dpad-right");
  await page.getByRole("dialog", { name: "通关" }).waitFor();
  assert.equal(await turn(page), 6);
  const before = await saved(page);
  await page.getByRole("button", { name: "复盘路线" }).tap();
  await page.getByRole("button", { name: "下一步", exact: true }).tap();
  const slider = page.locator(".replay input");
  assert.equal(await slider.inputValue(), "1");
  await slider.fill("6");
  await page.locator(".replay .board.is-won").waitFor();
  await page.getByRole("button", { name: "返回结果" }).tap();
  assert.deepEqual(await saved(page), before);
  await page.getByRole("button", { name: "复盘路线" }).tap();
  await slider.fill("5");
  await page.locator(".replay-retry").tap();
  assert.equal(await turn(page), 5);
  assert.deepEqual((await saved(page)).best, before.best);
  assert.equal((await saved(page)).history.length, 5);
  await tap(".dpad-right");
  assert.equal(await turn(page), 6);
  await page.locator(".win-actions .btn-primary").tap();
  await tap(".dpad-wait");
  await page.getByRole("button", { name: "选关" }).tap();
  await tap(".levelcard:first-of-type.is-current");
  assert.equal(await turn(page), 1);
  await page.getByRole("button", { name: "选关" }).tap();
  await page.locator(".levelcard").first().tap();
  await page.getByRole("button", { name: "取消" }).tap();
  await page.keyboard.press("Escape");
  assert.equal((await saved(page)).history.length, 1);
  assert.deepEqual((await saved(page)).best, before.best);
  console.log("Touch: stable controls, two-tap lend/recover, winning replay and switch cancellation verified");
}

async function returningPlayer(page) {
  const progress = await saved(page);
  progress.completed = [progress.levelId];
  progress.best = { [progress.levelId]: 10 };
  await page.evaluate(save => localStorage.setItem("dirilend.save", JSON.stringify(save)), progress);
  await page.reload();
  await page.locator(".personal-best").waitFor();

  for (const [width, height] of [[1411, 779], [390, 844], [320, 568]]) {
    await page.setViewportSize({ width, height });
    const bounds = selector => page.locator(selector).boundingBox();
    const score = await bounds(".benchmark");
    const hint = await bounds(".ask-hint");
    const board = await bounds(".board");
    const pad = await bounds(".dpad");
    assert.ok(await page.locator(".personal-best").isVisible());
    assert.ok(score.height < 20, "score must stay on one line");
    const header = await bounds(".topbar");
    assert.ok(Math.abs(score.x - board.x) <= 2 && Math.abs(hint.x + hint.width - board.x - board.width) <= 2,
      "score and lamp should align with board edges");
    assert.ok(hint.y >= header.y + header.height && hint.y + hint.height < board.y && hint.width >= 40);
    assert.ok(header.height <= (width < 640 ? 58 : 64), "single navigation row");
    await page.keyboard.press("ArrowRight");
    const tray = await bounds(".nearby");
    const deck = await bounds(".deck");
    assert.ok(tray.x >= deck.x && tray.y >= deck.y && tray.x + tray.width <= deck.x + deck.width);
    await page.locator(".ask-hint").click();
    await page.locator('.cockpit[data-cue="right"]').waitFor();
    assert.equal(await page.locator(".hintbar").count(), 0, "no duplicate move copy");
    assert.match(await page.locator(".hint-zone [role=status]").textContent(), /移动 →/);
    await page.locator(".ask-hint").click();
    assert.equal(await page.locator(".ask-hint").getAttribute("aria-pressed"), "false");
    await page.keyboard.press("ArrowRight");
    await page.locator(".ask-hint").click();
    await page.locator(".hintbar.is-hint").waitFor();
    const bar = await bounds(".hintbar");
    assert.ok(bar.y >= header.y + header.height && bar.y + bar.height < board.y);
    assert.ok(bar.x + bar.width < hint.x);
    assert.deepEqual(await bounds(".board"), board);
    await page.locator(".nearby").click();
    await page.locator('.opt[data-direction="right"][data-suggested]').waitFor();
    assert.deepEqual(await bounds(".ask-hint"), hint);
    await page.keyboard.press("Escape");
    assert.deepEqual(await bounds(".benchmark"), score);
    assert.deepEqual(await bounds(".dpad"), pad);
    await page.keyboard.press("r");
    await page.locator(".hintbar").waitFor({ state: "hidden" });
  }
  console.log("Returning player: score, tray and Hint alignment verified");
}

async function linkedTrays(page) {
  const { module: { LEVELS } } = await runnerImport("./src/levels/index.ts");
  const { module: { createInitialState } } = await runnerImport("./src/engine/engine.ts");
  const board = LEVELS.find(l => l.id === "l30");
  const completed = LEVELS.slice(0, LEVELS.indexOf(board)).map(l => l.id);
  const save = { ...await saved(page), levelId: board.id, state: createInitialState(board), completed };
  await page.evaluate(data => localStorage.setItem("dirilend.save", JSON.stringify(data)), save);
  await page.reload();
  const tap = selector => page.locator(selector).tap();
  const options = page.locator(".opt-lend");
  const lend = async dir => {
    const button = options.and(page.locator(`[data-direction="${dir}"]`));
    await button.tap();
    assert.ok(await button.evaluate(el => el.classList.contains("is-armed")));
    await button.tap();
  };
  const before = await page.locator(".dpad").boundingBox();
  await tap(".deck .nearby");
  await tap(".cycle-tray");
  assert.ok(await page.locator('[data-tray-id="B"].is-selected').isVisible());
  await tap(".cycle-tray");
  assert.ok(await page.locator('[data-tray-id="A"].is-selected').isVisible());
  assert.equal(await turn(page), 0);
  assert.deepEqual(await page.locator(".dpad").boundingBox(), before);
  await lend("up");
  assert.equal(await turn(page), 1);
  assert.equal(await page.locator('[data-tray-id="B"][data-link="waiting"]').count(), 1);
  const paused = await saved(page);
  await page.reload();
  await tap(".dpad-right");
  await tap('[data-tray-id="B"]');
  await lend("down");
  assert.equal(await page.locator('[data-link="on"]').count(), 2);
  assert.deepEqual((await saved(page)).state.trays.map(t => t.y), [1, 2]);
  await tap(".opt-recover");
  await tap(".opt-recover");
  const stopped = await saved(page);
  assert.deepEqual(stopped.state.trays.map(t => t.y), [1, 2]);
  assert.equal(paused.state.trays[0].y, 2);
  await page.keyboard.press("z");
  assert.equal(await page.locator('[data-link="on"]').count(), 2);
  console.log("Linked pair: touch, pause, reload, synchronized move, braking and undo verified");
}

async function guidance(page) {
  assert.equal(await page.locator(".hintbar").count(), 0);
  const hintPosition = await page.locator(".ask-hint").boundingBox();
  await page.locator(".dpad-right").hover();
  await page.locator(".ghost-player").waitFor();
  assert.equal(await turn(page), 0, "hover must only preview one step");
  await page.locator(".dpad-right").click();
  assert.equal(await page.locator(".hintbar").count(), 0);
  await page.locator(".dpad-right").click();
  await page.locator(".player-slot.is-riding").waitFor();
  assert.deepEqual(await page.locator(".ask-hint").boundingBox(), hintPosition, "nearby tray moved Hint");
  assert.equal(await turn(page), 2);
  await page.keyboard.press("r");
  await page.keyboard.press("h");
  await page.locator('.cockpit[data-cue="right"]').waitFor();
  assert.equal(await turn(page), 0);
  await page.keyboard.press("ArrowRight");
  assert.equal(await page.locator(".cockpit").getAttribute("data-cue"), null);
  await page.keyboard.press("e");
  await page.keyboard.press("2");
  await page.keyboard.press("Space");
  await page.keyboard.press("Space");
  const stuck = await saved(page);
  await page.locator(".ask-hint").click();
  await page.getByText(/撤销 3 步/).waitFor();
  assert.deepEqual(await saved(page), stuck);
  await page.locator(".hint-undo").click();
  assert.equal(await turn(page), 1);
  await page.keyboard.press("ArrowRight");
  await page.keyboard.press("h");
  await page.locator('.cockpit[data-cue="lend"] .tray-slot.is-flash').waitFor();
  await page.keyboard.press("Escape");
  assert.equal(await turn(page), 2);
  console.log("Hints: worker, recovery depth, tray cue and cancellation verified");
}

async function loss(page) {
  await page.locator(".modeswitch button").nth(1).click();
  assert.equal(await page.locator(".ask-hint").count(), 0);
  for (let i = 0; i < 8; i++) await page.keyboard.press("Space");
  await page.locator(".lose").waitFor();
  await page.reload();
  await page.locator(".lose").waitFor();
  const before = await saved(page);
  await page.getByRole("button", { name: "复盘路线" }).click();
  const slider = page.locator(".replay input");
  await slider.press("End");
  assert.equal(await slider.inputValue(), "8");
  await slider.press("ArrowLeft");
  assert.equal(await slider.inputValue(), "7");
  await page.keyboard.press("Escape");
  await page.locator(".lose").waitFor();
  await page.keyboard.press("Escape");
  await page.getByRole("button", { name: "查看结果" }).click();
  await page.locator(".lose").waitFor();
  assert.deepEqual(await saved(page), before);
  console.log("Challenge: saved loss replay, keyboard navigation and unchanged attempt verified");
}

async function tabs(a, open) {
  await a.keyboard.press("ArrowRight");
  const b = await open(a.context());
  assert.equal(await turn(b), 1);
  for (const tab of [a, b]) await tab.evaluate(() => {
    window.eventsSeen = 0;
    window.addEventListener("storage", e => { if (e.key === "dirilend.save") window.eventsSeen++; });
  });
  await b.keyboard.press("ArrowRight");
  await a.waitForFunction(() => window.eventsSeen > 0);
  await a.waitForTimeout(350);
  assert.equal(await a.evaluate(() => window.eventsSeen), 1);
  assert.equal(await b.evaluate(() => window.eventsSeen), 0);
  assert.equal(await turn(a), 1);
  await a.locator('[aria-label="切换到亮色模式"]').click();
  await b.waitForFunction(() => document.documentElement.dataset.theme === "light");
  assert.equal((await saved(a)).state.turn, 2);
  await b.close();
  await a.reload();
  assert.equal(await turn(a), 2);
  console.log("Two tabs: one storage event, no echo, latest board survives settings and reload");
}

async function daily(page) {
  await page.keyboard.press("ArrowRight");
  const enter = async () => {
    await page.locator('[aria-label^="每日挑战，"]').click();
    await page.locator(".daily .btn-primary").click();
    await page.locator(".daily-exit").waitFor();
  };
  await enter();
  assert.equal(await page.locator(".ask-hint").count(), 0);
  await page.keyboard.press("Space");
  await page.keyboard.press("Space");
  await page.getByText("选关", { exact: true }).click();
  await page.locator(".levelcard").first().click();
  assert.equal(await turn(page), 1);
  await page.reload();
  assert.equal(await turn(page), 1);
  await enter();
  assert.equal(await turn(page), 2);
  await page.locator(".daily-exit").click();
  await page.reload();
  await page.locator(".board").waitFor();
  await page.keyboard.press("z");
  assert.equal(await turn(page), 0);
  await enter();
  await page.locator(".control-side .btn").last().click();
  assert.equal(await turn(page), 0);
  const { module: { dailyLevelFor } } = await runnerImport("./src/levels/dailyDesigns.ts");
  const { module: { solveLevel } } = await runnerImport("./src/engine/solver.ts");
  const { daily: run } = await saved(page);
  const design = dailyLevelFor(run.levelId, run.gear);
  await solve(page, design, solveLevel);
  await page.getByRole("button", { name: "复盘路线" }).click();
  const won = await saved(page);
  assert.ok(won.dailyDone.includes(run.date));
  assert.equal(await page.locator(".replay-retry").count(), 0);
  await page.locator(".replay input").fill(String(design.par));
  await page.locator(".replay .board.is-won").waitFor();
  await page.keyboard.press("Escape");
  assert.deepEqual(await saved(page), won);
  await page.locator(".win-actions .btn-primary").click();
  await page.reload();
  assert.equal(await turn(page), 0);
  console.log("Daily: both exits, reload, campaign undo, daily win and replay verified");
}

async function secrets(page) {
  const { module: { LEVELS } } = await runnerImport("./src/levels/index.ts");
  const { module: { SECRETS, NO_WAIT } } = await runnerImport("./src/levels/secrets.ts");
  const { module: { solveLevel } } = await runnerImport("./src/engine/solver.ts");
  await page.setViewportSize({ width: 375, height: 667 });
  await page.keyboard.press("d");
  await page.locator(".levels-link").click();
  assert.equal(await page.locator(".secret-link").count(), 0);
  await page.keyboard.press("Escape");
  await page.evaluate(completed => {
    const key = "dirilend.save";
    localStorage.setItem(key, JSON.stringify({ ...JSON.parse(localStorage.getItem(key)), completed }));
  }, LEVELS.map(l => l.id));
  await page.reload();
  for (const [i, room] of SECRETS.entries()) {
    await page.locator(".levels-link").click();
    await page.locator(".chapter .secret-link").nth(i).click();
    assert.equal(await page.locator(".key-gate").count(), room.gates.length);
    const before = await page.locator(".board").boundingBox();
    await page.locator(".ask-hint").click();
    await page.locator(".hint-step").waitFor();
    assert.equal(await page.locator(".hintbar").textContent(), room.tagline);
    assert.equal(await page.locator(".cockpit[data-cue], .ghost-layer").count(), 0);
    await page.locator(".ask-hint").click();
    await page.locator(".cockpit[data-cue]").waitFor();
    assert.deepEqual(await page.locator(".board").boundingBox(), before);
    await page.keyboard.press("Escape");
    if (i === 0) {
      await page.keyboard.press("d");
      await page.keyboard.press("e");
      await page.keyboard.press("2");
      await page.locator('.key-gate[data-open="true"]').waitFor();
      await page.reload();
      await page.locator('.key-gate[data-open="true"]').waitFor();
      await page.locator(".modeswitch button").last().click();
      assert.equal(await turn(page), 0);
      await page.locator(".modeswitch button").first().click();
      assert.equal(await turn(page), 2);
      await page.keyboard.press("r");
    }
    await page.locator(".board").focus();
    await solve(page, room, solveLevel);
    await page.locator(".win .secret-link").click();
    assert.ok(await page.locator(".dpad-wait").isDisabled());
    if (i === 0) {
      await page.locator(".rules-link").click();
      assert.doesNotMatch(await page.locator(".rules-keys").textContent(), /空格/);
      const next = page.locator(".playback button").last();
      for (let n = 0; n < 8; n++) await next.click();
      await page.locator(".lesson-board .is-won").waitFor();
      await page.keyboard.press("Escape");
      assert.equal(await turn(page), 0);
    }
    await page.locator(".board").focus();
    await page.keyboard.press("Space");
    assert.equal(await turn(page), 0);
    await solve(page, NO_WAIT[i], solveLevel);
    await page.locator(".win-actions .btn-primary").click();
    const data = await saved(page);
    assert.equal(data.best[room.id], room.par);
    assert.equal(data.best[NO_WAIT[i].id], NO_WAIT[i].par);
    assert.equal(data.completed.length, LEVELS.length);
    assert.equal(await turn(page), 1);
  }
  await page.keyboard.press("z");
  assert.equal(await turn(page), 0);
  console.log("Secrets: gates, staged hints, reload, five rooms and five no-wait solutions, campaign undo verified");
}

export async function playthrough(browser, url) {
  const errors = [];
  async function open(context) {
    const page = await context.newPage();
    page.setDefaultTimeout(5000);
    page.on("pageerror", e => errors.push(e.message));
    await page.goto(url);
    await page.locator(".board").waitFor();
    return page;
  }
  for (const test of [guidance, returningPlayer, touch, linkedTrays, compactLayouts, loss, tabs, daily, secrets, campaign]) {
    const options = test === touch || test === linkedTrays ? devices["iPhone 13"] : { viewport: { width: 1440, height: 900 } };
    const context = await browser.newContext({ ...options, reducedMotion: "reduce" });
    try {
      await test(await open(context), open);
    } finally {
      await context.close();
    }
  }
  assert.deepEqual(errors, []);
}
