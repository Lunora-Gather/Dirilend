export async function smoke(browser, url) {
  const page = await browser.newPage();
  page.setDefaultTimeout(6000);
  try {
    await checkLayout(page, url);
  } finally {
    await page.close();
  }
}

async function checkLayout(page, url) {
  const wait = (ms) => new Promise((r) => setTimeout(r, ms));
  const errors = [];
  page.on("console", (m) => m.type() === "error" && errors.push(m.text()));
  page.on("pageerror", (e) => errors.push(String(e)));

  const failures = [];
  const check = (ok, label) => ok || failures.push(label);

  const metrics = () =>
    page.evaluate(() => {
      const box = (s) => document.querySelector(s)?.getBoundingClientRect();
      const hud = box(".deck");
      const dpad = box(".dpad");
      const controls = box(".controls");
      const board = box(".board");
      const boardZone = box(".board-zone");
      const levelPlate = box(".level-plate");
      const boardMeta = box(".board-meta");
      const cockpit = box(".cockpit");
      const stage = box(".stage");
      const hintZone = box(".hint-zone");
      const panelZone = box(".panel-zone");
      const modeswitch = box(".modeswitch");
      const trayPanelElement = document.querySelector(".traypanel");
      const trayPanel = trayPanelElement?.getBoundingClientRect();
      const panel = document.querySelector(".panel-zone");
      return {
        hud: hud ? +hud.height.toFixed(1) : null,
        dpad: dpad ? +dpad.y.toFixed(1) : null,
        controlsTop: controls ? +controls.top.toFixed(1) : null,
        controlsLeft: controls ? +controls.left.toFixed(1) : null,
        controlsBottom: controls ? +controls.bottom.toFixed(1) : null,
        board: board ? { width: +board.width.toFixed(1), height: +board.height.toFixed(1) } : null,
        boardZone: boardZone ? { x: +boardZone.x.toFixed(1), y: +boardZone.y.toFixed(1), width: +boardZone.width.toFixed(1), height: +boardZone.height.toFixed(1) } : null,
        levelPlate: levelPlate ? { x: +levelPlate.x.toFixed(1), y: +levelPlate.y.toFixed(1), width: +levelPlate.width.toFixed(1), height: +levelPlate.height.toFixed(1) } : null,
        levelPlateDisplay: document.querySelector(".level-plate") ? getComputedStyle(document.querySelector(".level-plate")).display : null,
        boardMeta: boardMeta ? { x: +boardMeta.x.toFixed(1), y: +boardMeta.y.toFixed(1), width: +boardMeta.width.toFixed(1), height: +boardMeta.height.toFixed(1) } : null,
        cockpit: cockpit ? { top: +cockpit.top.toFixed(1), height: +cockpit.height.toFixed(1), bottom: +cockpit.bottom.toFixed(1) } : null,
        stage: stage ? { top: +stage.top.toFixed(1), height: +stage.height.toFixed(1), bottom: +stage.bottom.toFixed(1) } : null,
        hintZone: hintZone ? { top: +hintZone.top.toFixed(1), height: +hintZone.height.toFixed(1) } : null,
        panelZone: panelZone ? { x: +panelZone.x.toFixed(1), y: +panelZone.y.toFixed(1), right: +panelZone.right.toFixed(1), bottom: +panelZone.bottom.toFixed(1), width: +panelZone.width.toFixed(1) } : null,
        modeswitch: modeswitch ? { y: +modeswitch.y.toFixed(1), width: +modeswitch.width.toFixed(1) } : null,
        keyOrder: [...document.querySelectorAll(".dpad-arrow")].map((el) => el.textContent?.trim() ?? ""),
        boardCornerCount: document.querySelectorAll(".board-corner").length,
        trayPanel: trayPanel ? { y: +trayPanel.y.toFixed(1), bottom: +trayPanel.bottom.toFixed(1), width: +trayPanel.width.toFixed(1), height: +trayPanel.height.toFixed(1) } : null,
        trayPanelDisplay: trayPanelElement ? getComputedStyle(trayPanelElement).display : null,
        panelDisplay: panel ? getComputedStyle(panel).display : null,
        scrollX: document.documentElement.scrollWidth,
        scrollY: document.documentElement.scrollHeight,
        bodyHeight: document.body.scrollHeight,
        viewX: innerWidth,
        viewY: innerHeight,
      };
    });

  const sameCockpit = (before, after, label) => {
    for (const key of ["stage", "cockpit", "board", "boardZone", "levelPlate", "boardMeta", "hintZone"]) {
      check(JSON.stringify(before[key]) === JSON.stringify(after[key]), `${label}: ${key} moved`);
    }
    check(before.controlsBottom === after.controlsBottom, `${label}: controls moved`);
    check(before.scrollY === after.scrollY, `${label}: page scroll height changed`);
    check(before.bodyHeight === after.bodyHeight, `${label}: document height changed`);
  };

  const clickFirstTray = async () => {
    await page.keyboard.press("r");
    // Level 1 starts two cells from H; reach it through the real controls first.
    await page.keyboard.press("ArrowRight");
    await page.keyboard.press("ArrowRight");
    return page.evaluate(() => {
      const tray = [...document.querySelectorAll("button")].find((b) =>
        (b.getAttribute("aria-label") ?? "").match(/^[横纵]向托盘/),
      );
      if (!tray) return false;
      tray.click();
      return true;
    });
  };

  // Opening a tray must keep the control strip and D-pad stable.
  await page.setViewportSize({ width: 1440, height: 900 });
  await page.goto(url, { waitUntil: "load" });
  await wait(1200);
  const closed = await metrics();
  check(closed.scrollX === closed.viewX, `desktop horizontal overflow ${closed.scrollX}/${closed.viewX}`);
  check(closed.keyOrder.join("") === "↑←→↓", `desktop key order ${closed.keyOrder.join("")}`);
  check(await page.locator(".dpad").count() === 1 && !await page.locator(".keyring").count(), "duplicate direction controls");
  check(closed.boardCornerCount === 0, `desktop board frame accents ${closed.boardCornerCount}`);
  check(await clickFirstTray(), "desktop tray button missing");
  await wait(500);
  const open = await metrics();
  check(closed.hud !== null && closed.hud === open.hud, `desktop console height ${closed.hud} -> ${open.hud}`);
  check(closed.dpad === open.dpad, `desktop D-pad y ${closed.dpad} -> ${open.dpad}`);
  check(Boolean(await page.$(".traypanel")), "desktop tray panel did not open");

  // Transient feedback must occupy a stable slot instead of recentering the cockpit.
  await page.keyboard.press("Escape");
  await page.waitForFunction(() => !document.querySelector(".traypanel"));
  await page.evaluate(() => document.querySelector(".hintbar-close")?.click());
  await page.waitForFunction(() => !document.querySelector(".hintbar"));
  await wait(200);
  const toastIdle = await metrics();
  await page.evaluate(() => {
    const button = [...document.querySelectorAll(".modeswitch button")].find((b) => b.textContent === "挑战");
    button?.focus();
    button?.click();
  });
  await page.waitForSelector('[role="dialog"][aria-label="切换模式确认"]');
  await page.click('[role="dialog"][aria-label="切换模式确认"] .btn-primary');
  await page.waitForFunction(() => !document.querySelector('[role="dialog"]'));
  check(await page.evaluate(() => document.activeElement?.textContent?.trim() === "挑战"),
    "mode confirmation did not return focus to its trigger");
  await page.evaluate(() => [...document.querySelectorAll(".modeswitch button")].find((b) => b.textContent === "标准")?.click());
  check(!(await page.locator(".hintbar").count()), "mode change should be silent");
  await page.keyboard.press("ArrowUp");
  await page.waitForSelector(".hint-zone .sr-only", { state: "attached" });
  check(!(await page.locator(".hintbar").count()), "edge bump should not show a banner");
  await page.keyboard.press("2");
  await page.waitForSelector(".hintbar.is-flash");
  await wait(100);
  sameCockpit(toastIdle, await metrics(), "desktop invalid move feedback");
  await page.waitForFunction(() => !document.querySelector(".hintbar"), undefined, { timeout: 4000 });
  sameCockpit(toastIdle, await metrics(), "desktop invalid move feedback dismissal");

  // Keyboard: Tab must reach real controls, and Space must keep native button behavior.
  await page.keyboard.press("Escape");
  await page.evaluate(() => (document.activeElement instanceof HTMLElement ? document.activeElement.blur() : null));
  await page.keyboard.press("Tab");
  // macOS WebKit may focus only explicit tab stops until Option+Tab is used.
  // The board is an intentional tab stop. Still require a native button next.
  if (await page.evaluate(() => document.activeElement?.matches(".board"))) {
    await page.keyboard.press(process.platform === "darwin" ? "Alt+Tab" : "Tab");
  }
  const tabTarget = await page.evaluate(() => ({
    tag: document.activeElement?.tagName,
    text: document.activeElement?.textContent?.trim().slice(0, 20),
  }));
  check(tabTarget.tag === "BUTTON", `Tab did not reach a button: ${JSON.stringify(tabTarget)}`);
  await page.evaluate(() => {
    const button = [...document.querySelectorAll("button")].find((b) => b.textContent?.includes("选关"));
    button?.focus();
  });
  await page.keyboard.press("Space");
  await page.waitForSelector('[role="dialog"][aria-label="选择关卡"]', { timeout: 5000 });
  const modalState = await page.evaluate(() => {
    const modal = document.querySelector(".modal");
    const head = document.querySelector(".modal-head");
    const body = document.querySelector(".modal-body");
    const chapter = body?.querySelector(".chapter-head");
    const headRect = head?.getBoundingClientRect();
    const bodyRect = body?.getBoundingClientRect();
    return {
      bodyOverflow: document.body.style.overflow,
      rootOverflow: document.documentElement.style.overflow,
      backgroundInert: [...document.querySelectorAll(".topbar, .stage, .foot")].some((el) => el.inert),
      separateScrollBody: Boolean(head && body && !head.contains(body)),
      headerAboveBody: Boolean(headRect && bodyRect && headRect.bottom <= bodyRect.top + 1),
      bodyOverflowY: body ? getComputedStyle(body).overflowY : null,
      bodyScrollable: Boolean(body && body.scrollHeight > body.clientHeight),
      firstChapterVisible: Boolean(chapter && headRect && chapter.getBoundingClientRect().top >= headRect.bottom - 1),
    };
  });
  check(modalState.bodyOverflow === "hidden" && modalState.rootOverflow === "hidden", "modal did not lock page scroll");
  check(modalState.backgroundInert, "modal background is not inert");
  check(modalState.separateScrollBody, "modal header is not separated from its scroll body");
  check(modalState.headerAboveBody, "modal header overlaps its scroll body");
  check(modalState.bodyOverflowY === "auto" || modalState.bodyOverflowY === "scroll", "modal body is not independently scrollable");
  check(modalState.bodyScrollable, "campaign modal body should scroll");
  check(modalState.firstChapterVisible, "first chapter is hidden behind the modal header");
  const modalScroll = await page.evaluate(() => {
    const modal = document.querySelector(".modal");
    const body = document.querySelector(".modal-body");
    const head = document.querySelector(".modal-head");
    if (!modal || !body || !head) return null;
    const before = head.getBoundingClientRect().top;
    body.scrollTop = 70;
    return {
      bodyTop: body.scrollTop,
      modalTop: modal.scrollTop,
      headerDelta: head.getBoundingClientRect().top - before,
    };
  });
  check(modalScroll?.bodyTop > 0 && modalScroll?.modalTop === 0, "campaign content did not use the independent scroll body");
  check(Math.abs(modalScroll?.headerDelta ?? 999) < 0.1, "modal header moved while campaign content scrolled");
  await page.keyboard.press("Escape");
  await page.waitForFunction(() => !document.querySelector('[role="dialog"]'));
  const focusReturned = await page.evaluate(() => document.activeElement?.textContent?.trim().includes("选关") ?? false);
  check(focusReturned, "modal did not return focus to its trigger");

  // Settings demo playback must stay inside the game instead of relying on a popup.
  const pagesBeforeDemo = (page.context().pages()).length;
  await page.evaluate(() => [...document.querySelectorAll("button")].find((b) => b.getAttribute("aria-label") === "设置")?.click());
  await page.waitForSelector('[role="dialog"][aria-label="设置"]');
  await page.click(".setting-link");
  await page.waitForSelector('[role="dialog"][aria-label="实机演示"]');
  await page.waitForFunction(() => {
    const video = document.querySelector(".demo-video");
    return Boolean(video && video.readyState >= 1 && video.videoWidth > 0);
  }, undefined, { timeout: 5000 });
  const demoState = await page.evaluate(() => {
    const video = document.querySelector(".demo-video");
    return {
      src: video?.currentSrc ?? "",
      width: video?.videoWidth ?? 0,
      height: video?.videoHeight ?? 0,
      controls: video?.controls ?? false,
      autoplay: video?.autoplay ?? false,
      inline: video?.playsInline ?? false,
    };
  });
  check(demoState.src === new URL("demo/dirilend-demo.mp4", url).href, `demo source missing: ${demoState.src}`);
  check(demoState.width === 1600 && demoState.height === 900, `demo dimensions ${demoState.width}×${demoState.height}`);
  check(demoState.controls && demoState.autoplay && demoState.inline, "demo playback controls or attributes missing");
  check((page.context().pages()).length === pagesBeforeDemo, "demo opened an unexpected popup tab");
  await page.click(".modal-demo .opt-close");
  await page.waitForSelector('[role="dialog"][aria-label="设置"]');
  await page.keyboard.press("Escape");
  await page.waitForFunction(() => !document.querySelector('[role="dialog"]'));

  // The daily action follows the three choices directly.
  await page.evaluate(() => [...document.querySelectorAll("button")].find((b) =>
    b.getAttribute("aria-label")?.startsWith("每日挑战"))?.click());
  await page.waitForSelector('[role="dialog"][aria-label="每日挑战"]');
  const dailyIntro = await page.evaluate(() => ({
    copy: document.querySelector(".modal-body")?.textContent?.includes("开始后不能换档或撤销。") ?? false,
    gears: document.querySelectorAll(".daily-gear").length,
    overflow: document.documentElement.scrollWidth > innerWidth,
  }));
  check(!dailyIntro.copy, "unexpected gear-lock reminder");
  check(dailyIntro.gears === 3, `daily gear count ${dailyIntro.gears}`);
  check(!dailyIntro.overflow, "daily modal horizontal overflow");
  await page.keyboard.press("Escape");
  await page.waitForFunction(() => !document.querySelector('[role="dialog"]'));

  // The board exposes a textual terrain/state description to assistive technology.
  const boardDescription = await page.$eval(".board .sr-only", (el) => el.textContent ?? "").catch(() => "");
  check(boardDescription.includes("出口位于") && boardDescription.includes("玩家位于"), "board description missing");

  // Theme changes must recolor the page without moving or resizing any layout box.
  if ((await page.evaluate(() => document.documentElement.dataset.theme)) !== "dark") {
    await page.click('button[aria-label="切换到暗色模式"]');
    await wait(250);
  }
  const darkLayout = await metrics();
  const darkBg = await page.evaluate(() => getComputedStyle(document.body).backgroundColor);
  await page.click('button[aria-label="切换到亮色模式"]');
  await wait(250);
  const lightLayout = await metrics();
  const lightBg = await page.evaluate(() => getComputedStyle(document.body).backgroundColor);
  check(darkBg !== lightBg, `light theme did not change body background (${darkBg})`);
  sameCockpit(darkLayout, lightLayout, "theme switch");
  await page.click('button[aria-label="切换到暗色模式"]');
  await wait(250);

  // Mobile: real tray interaction, no horizontal overflow, and usable target sizes.
  await page.setViewportSize({ width: 390, height: 844 });
  await page.reload({ waitUntil: "load" });
  await wait(1000);
  check(await clickFirstTray(), "mobile tray button missing");
  await wait(500);
  const mobile = await metrics();
  check(mobile.scrollX === mobile.viewX, `mobile horizontal overflow ${mobile.scrollX}/${mobile.viewX}`);
  check(Boolean(await page.$(".traypanel")), "mobile tray panel did not open");
  await page.keyboard.press("Escape");
  await page.waitForFunction(() => !document.querySelector(".traypanel"));
  await wait(200);
  const mobileDarkLayout = await metrics();
  await page.click('button[aria-label="切换到亮色模式"]');
  await wait(250);
  const mobileLightLayout = await metrics();
  sameCockpit(mobileDarkLayout, mobileLightLayout, "mobile theme switch");
  await page.click('button[aria-label="切换到暗色模式"]');
  await wait(250);
  const mobileToastIdle = await metrics();
  await page.evaluate(() => {
    const button = [...document.querySelectorAll(".modeswitch button")].find((b) => b.textContent === "挑战");
    button?.focus();
    button?.click();
  });
  await page.waitForSelector('[role="dialog"][aria-label="切换模式确认"]');
  await page.click('[role="dialog"][aria-label="切换模式确认"] .btn-primary');
  await page.waitForFunction(() => !document.querySelector('[role="dialog"]'));
  check(await page.evaluate(() => document.activeElement?.textContent?.trim() === "挑战"),
    "mobile mode confirmation did not return focus to its trigger");
  await page.evaluate(() => [...document.querySelectorAll(".modeswitch button")].find((b) => b.textContent === "标准")?.click());
  check(!(await page.locator(".hintbar").count()), "mode change should be silent");
  await page.keyboard.press("ArrowUp");
  await page.waitForSelector(".hint-zone .sr-only", { state: "attached" });
  check(!(await page.locator(".hintbar").count()), "edge bump should not show a banner");
  await page.keyboard.press("2");
  await page.waitForSelector(".hintbar.is-flash");
  await wait(100);
  sameCockpit(mobileToastIdle, await metrics(), "mobile invalid move feedback");
  await page.waitForFunction(() => !document.querySelector(".hintbar"), undefined, { timeout: 4000 });
  sameCockpit(mobileToastIdle, await metrics(), "mobile invalid move feedback dismissal");
  const mobileTargets = await page.evaluate(() => ({
    topbar: Math.min(...[...document.querySelectorAll(".topbar-right .btn")].map((el) => el.getBoundingClientRect().height)),
    mode: Math.min(...[...document.querySelectorAll(".modeswitch button")].map((el) => el.getBoundingClientRect().height)),
  }));
  check(mobileTargets.topbar >= 40, `mobile top-bar target too small: ${mobileTargets.topbar}`);
  check(mobileTargets.mode >= 44, `mobile mode target too small: ${mobileTargets.mode}`);

  // Phone portrait: the empty socket is redundant with the hint bar, and the
  // compact control deck must still fit without horizontal scrolling.
  await page.reload({ waitUntil: "load" });
  await wait(700);
  const phonePortrait = await metrics();
  check(phonePortrait.panelDisplay === "none", "phone empty tray socket should be hidden");
  check(phonePortrait.scrollX === phonePortrait.viewX, `phone portrait horizontal overflow ${phonePortrait.scrollX}/${phonePortrait.viewX}`);
  check(phonePortrait.controlsBottom !== null && phonePortrait.controlsBottom <= phonePortrait.viewY + 1,
    `phone portrait controls bottom ${phonePortrait.controlsBottom}`);
  const phoneTopGap = (phonePortrait.cockpit?.top ?? 0) - (phonePortrait.stage?.top ?? 0);
  const phoneBottomGap = (phonePortrait.stage?.bottom ?? 0) - (phonePortrait.cockpit?.bottom ?? 0);
  check(phoneTopGap >= 20 && Math.abs(phoneTopGap - phoneBottomGap) <= 1,
    `phone portrait should be centered: ${phoneTopGap}/${phoneBottomGap}`);
  check(phonePortrait.levelPlateDisplay === null, "phone portrait level plate should be hidden");
  check(phonePortrait.keyOrder.join("") === "↑←→↓", `phone portrait key order ${phonePortrait.keyOrder.join("")}`);
  check(phonePortrait.boardCornerCount === 0, `phone portrait board frame accents ${phonePortrait.boardCornerCount}`);

  // Large phones and compact tablets keep the phone deck, but center it in the
  // tall portrait viewport instead of stranding all controls above an empty bay.
  const tallPortraitResults = [];
  for (const viewport of [
    { width: 600, height: 932 },
    { width: 640, height: 960 },
  ]) {
    await page.setViewportSize(viewport);
    await page.reload({ waitUntil: "load" });
    await wait(500);
    const tall = await metrics();
    const topGap = (tall.cockpit?.top ?? 0) - (tall.stage?.top ?? 0);
    const bottomGap = (tall.stage?.bottom ?? 0) - (tall.cockpit?.bottom ?? 0);
    check(tall.scrollX === tall.viewX,
      `tall portrait ${viewport.width} horizontal overflow ${tall.scrollX}/${tall.viewX}`);
    check(tall.scrollY <= tall.viewY + 1,
      `tall portrait ${viewport.width} vertical overflow ${tall.scrollY}/${tall.viewY}`);
    check(tall.controlsBottom !== null && tall.controlsBottom <= tall.viewY + 1,
      `tall portrait ${viewport.width} controls bottom ${tall.controlsBottom}`);
    check(topGap >= 80 && Math.abs(topGap - bottomGap) <= 1,
      `tall portrait ${viewport.width} is not vertically centered: ${topGap}/${bottomGap}`);
    check(tall.levelPlateDisplay === null,
      `tall portrait ${viewport.width} level plate should be hidden`);
    check(tall.keyOrder.join("") === "↑←→↓",
      `tall portrait ${viewport.width} key order ${tall.keyOrder.join("")}`);
    tallPortraitResults.push({ viewport, topGap: +topGap.toFixed(1), bottomGap: +bottomGap.toFixed(1), metrics: tall });
  }

  // Narrow portrait phones must not lose the live lend/recover panel when the
  // viewport is too short for the roomy phone composition.
  await page.setViewportSize({ width: 320, height: 568 });
  await page.reload({ waitUntil: "load" });
  await wait(500);
  check(await clickFirstTray(), "narrow phone tray button missing");
  await wait(250);
  const narrowPhoneTray = await metrics();
  check(narrowPhoneTray.trayPanelDisplay === "flex" && Boolean(narrowPhoneTray.trayPanel && narrowPhoneTray.trayPanel.height > 0),
    "narrow phone live tray panel is hidden");
  check(narrowPhoneTray.scrollX === narrowPhoneTray.viewX,
    `narrow phone tray horizontal overflow ${narrowPhoneTray.scrollX}/${narrowPhoneTray.viewX}`);
  check(narrowPhoneTray.controlsBottom !== null && narrowPhoneTray.controlsBottom <= narrowPhoneTray.viewY + 1,
    `narrow phone tray controls bottom ${narrowPhoneTray.controlsBottom}`);

  // Even an extended English hint must wrap inside the fixed 44px slot rather
  // than riding up over the controls on a 320×568 phone.
  const narrowEnglishHint = await page.evaluate(async () => {
    const zone = document.querySelector(".hint-zone");
    if (!zone) return null;
    const bar = document.createElement("div");
    bar.className = "hintbar is-hint";
    const copy = document.createElement("span");
    copy.textContent = "Click a tray beside or under you to lend it a direction key. Once lent, you can no longer move that way yourself.";
    const close = document.createElement("button");
    close.type = "button";
    close.className = "hintbar-close";
    close.textContent = "✕";
    bar.append(copy, close);
    zone.append(bar);
    await new Promise((resolve) => setTimeout(resolve, 250));
    const zoneRect = zone.getBoundingClientRect();
    const barRect = bar.getBoundingClientRect();
    const result = {
      zoneHeight: zoneRect.height,
      barHeight: barRect.height,
      topDelta: barRect.top - zoneRect.top,
      bottomDelta: barRect.bottom - zoneRect.bottom,
      scrollHeight: bar.scrollHeight,
      clientHeight: bar.clientHeight,
    };
    bar.remove();
    return result;
  });
  check(Boolean(narrowEnglishHint), "narrow English hint fixture missing");
  check(narrowEnglishHint && narrowEnglishHint.barHeight <= narrowEnglishHint.zoneHeight + 1,
    `narrow English hint exceeds slot: ${JSON.stringify(narrowEnglishHint)}`);
  check(narrowEnglishHint && narrowEnglishHint.topDelta >= -1 && narrowEnglishHint.bottomDelta <= 1,
    `narrow English hint escapes slot: ${JSON.stringify(narrowEnglishHint)}`);
  check(narrowEnglishHint && narrowEnglishHint.scrollHeight <= narrowEnglishHint.clientHeight + 1,
    `narrow English hint needs internal scrolling: ${JSON.stringify(narrowEnglishHint)}`);

  // Portrait tablets keep the tray and D-pad on one row.
  await page.setViewportSize({ width: 820, height: 1180 });
  await page.reload({ waitUntil: "load" });
  await wait(700);
  const tabletIdle = await metrics();
  check(tabletIdle.modeswitch?.width > 0 && tabletIdle.panelDisplay === "none", "tablet mode switch missing");
  check(await clickFirstTray(), "tablet tray button missing");
  await page.waitForSelector(".traypanel");
  const tabletPortrait = await metrics();
  check(tabletIdle.dpad === tabletPortrait.dpad, "tablet tray shifted the D-pad");
  await page.keyboard.press("Escape");
  check(tabletPortrait.scrollX === tabletPortrait.viewX, `tablet portrait horizontal overflow ${tabletPortrait.scrollX}/${tabletPortrait.viewX}`);
  check(Boolean(tabletPortrait.board && tabletPortrait.board.width >= 600), `tablet portrait board too narrow: ${tabletPortrait.board?.width}`);
  check(Boolean(tabletPortrait.panelZone && tabletPortrait.controlsLeft !== null
    && tabletPortrait.panelZone.right <= tabletPortrait.controlsLeft + 1),
    "tablet portrait deck is not tray panel | controls");
  check(Boolean(tabletPortrait.panelZone && tabletPortrait.controlsTop !== null
    && tabletPortrait.panelZone.y < tabletPortrait.controlsBottom && tabletPortrait.controlsTop < tabletPortrait.panelZone.bottom),
    "tablet portrait deck is not a single row");
  check(tabletPortrait.cockpit !== null && tabletPortrait.cockpit.bottom <= tabletPortrait.viewY + 1,
    `tablet portrait cockpit leaves the first viewport: ${tabletPortrait.cockpit?.bottom}/${tabletPortrait.viewY}`);

  // Short viewports: primary controls must remain reachable without a long scroll.
  for (const viewport of [
    { width: 844, height: 390 },
    { width: 667, height: 375 },
    { width: 568, height: 320 },
    { width: 1024, height: 600 },
    { width: 1024, height: 768 },
  ]) {
    await page.setViewportSize(viewport);
    await page.reload({ waitUntil: "load" });
    await wait(700);
    const short = await metrics();
    check(short.scrollX === short.viewX, `short ${viewport.width} horizontal overflow ${short.scrollX}/${short.viewX}`);
    check(short.controlsBottom !== null && short.controlsBottom <= short.viewY + 1,
      `short ${viewport.width}×${viewport.height} controls bottom ${short.controlsBottom}`);
    if (viewport.width === 844) {
      check(Boolean(short.board && short.board.width >= 440), `phone landscape board too narrow: ${short.board?.width}`);
    }
    if (viewport.width === 667) {
      check(Boolean(short.board && short.board.width >= 300), `compact phone landscape board too narrow: ${short.board?.width}`);
    }
    if (viewport.width === 568) {
      check(Boolean(short.board && short.board.width >= 220), `small phone landscape board too narrow: ${short.board?.width}`);
    }
    if (viewport.width <= 980 && viewport.height <= 640) {
      check(await clickFirstTray(), `short ${viewport.width} tray button missing`);
      await wait(250);
      const shortTray = await metrics();
      check(shortTray.trayPanelDisplay === "flex" && Boolean(shortTray.trayPanel && shortTray.trayPanel.height > 0),
        `short ${viewport.width} live tray panel is hidden`);
      check(shortTray.dpad === short.dpad, `landscape tray shifted the D-pad at ${viewport.width}px`);
      check(shortTray.scrollX === shortTray.viewX,
        `short ${viewport.width} tray horizontal overflow ${shortTray.scrollX}/${shortTray.viewX}`);
      check(shortTray.controlsBottom !== null && shortTray.controlsBottom <= shortTray.viewY + 1,
        `short ${viewport.width} tray controls bottom ${shortTray.controlsBottom}`);
    }
    if (viewport.width === 1024 && viewport.height === 768) {
      check(Boolean(short.board && short.board.width >= 500), `tablet landscape board too narrow: ${short.board?.width}`);
      check(short.scrollY <= short.viewY + 1, `tablet landscape vertical overflow ${short.scrollY}/${short.viewY}`);
    }
  }

  // Narrow modal: backdrop wheel input must not scroll the page behind it.
  await page.setViewportSize({ width: 320, height: 480 });
  await page.reload({ waitUntil: "load" });
  await wait(700);
  await page.evaluate(() => {
    const button = [...document.querySelectorAll("button")].find((b) => b.textContent?.includes("选关"));
    button?.click();
  });
  await page.waitForSelector('[role="dialog"][aria-label="选择关卡"]');
  const beforeWheel = await page.evaluate(() => scrollY);
  await page.mouse.move(3, 3);
  await page.mouse.wheel(0, 240);
  await wait(150);
  const afterWheel = await page.evaluate(() => scrollY);
  check(beforeWheel === afterWheel, `modal backdrop scrolled page ${beforeWheel} -> ${afterWheel}`);

  check(errors.length === 0, `console errors: ${errors.join(" | ")}`);

  if (process.env.QA_VERBOSE) {
    console.log(JSON.stringify({ url, failures, desktop: { closed, open, tabTarget, modalState }, mobile, mobileTargets, phonePortrait, tallPortraitResults, narrowPhoneTray, narrowEnglishHint, tabletPortrait }, null, 1));
  }
  if (failures.length) throw new Error(failures.join("\n"));
  console.log("Layout: desktop, tablet, phones, themes, dialogs, keyboard and demo verified");
}
