import assert from "node:assert/strict";

// Compare the rendered lens with the selected button, including after a resize.
// A stale transform can leave the old choice lit even when aria-pressed is correct.
async function selected(page, selector, index, reduced = false) {
  await page.waitForFunction(({ selector, index, reduced }) => {
    const group = document.querySelector(selector);
    const buttons = group?.querySelectorAll("button");
    if (!buttons?.[index] || group.querySelectorAll('[aria-pressed="true"]').length !== 1
        || buttons[index].getAttribute("aria-pressed") !== "true") return false;
    const lens = getComputedStyle(group, "::before");
    if (lens.content === "none" || (reduced && parseFloat(lens.transitionDuration))) return false;
    const offset = new DOMMatrixReadOnly(lens.transform).m41;
    const x = button => button.getBoundingClientRect().left;
    return Math.abs(x(buttons[0]) + offset - x(buttons[index])) < 1;
  }, { selector, index, reduced }, { timeout: 3000 });
}

export async function material(browser, url) {
  const page = await browser.newPage({ viewport: { width: 1411, height: 779 }, reducedMotion: "no-preference" });
  page.setDefaultTimeout(4000);
  const mode = ".deck .modeswitch";
  const choices = page.locator(mode + " button");
  try {
    await page.goto(url);
    await selected(page, mode, 0);
    assert.equal(await page.title(), "DIRILEND · 借向而行");
    const icons = await page.evaluate(async () => {
      const links = document.querySelectorAll('link[rel="icon"], link[rel="apple-touch-icon"]');
      return Promise.all(Array.from(links, async link => {
        const image = new Image();
        image.src = link.href;
        await image.decode();
        return [new URL(link.href).pathname, image.naturalWidth, image.naturalHeight];
      }));
    });
    assert.ok(icons.some(([path, w, h]) => path === new URL("favicon.ico", url).pathname && w === h && w >= 16));
    assert.ok(icons.some(([path, w, h]) => path === new URL("dirilend-32.png", url).pathname && w === 32 && h === 32));
    assert.ok(icons.some(([path, w, h]) => path === new URL("apple-touch-icon.png", url).pathname && w === 180 && h === 180));
    await choices.last().click();
    await selected(page, mode, 1);
    await choices.first().click();
    await choices.last().click();
    await selected(page, mode, 1);
    await choices.first().click();
    await selected(page, mode, 0);

    await page.keyboard.press("ArrowRight");
    await choices.last().focus();
    await page.keyboard.press("Enter");
    await page.getByRole("dialog").waitFor();
    await selected(page, mode, 0);
    await page.keyboard.press("Escape");
    await page.locator(".modal-backdrop").waitFor({ state: "detached" });
    assert.ok(await choices.last().evaluate(button => button === document.activeElement
      && button.matches(":focus-visible") && getComputedStyle(button).outlineStyle !== "none"));
    await selected(page, mode, 0);

    await page.emulateMedia({ reducedMotion: "reduce" });
    await page.setViewportSize({ width: 320, height: 568 });
    await page.getByRole("button", { name: "设置" }).click();
    const languages = page.locator(".langswitch button");
    for (const index of [2, 1, 0]) {
      await languages.nth(index).click();
      await selected(page, ".langswitch", index, true);
      assert.equal(await page.title(), index === 2 ? "DIRILEND · Lend Your Way" : "DIRILEND · 借向而行");
    }
    await page.keyboard.press("Escape");
    await selected(page, mode, 0, true);
    await page.locator(".levels-link").click();
    for (const [width, height] of [[390, 844], [820, 1180], [1411, 779]]) {
      await page.setViewportSize({ width, height });
      // A tall list can show the last two chapters at the same scroll offset.
      for (const index of [4, 3, 1, 0]) {
        const jump = page.locator(".chapter-nav button").nth(index);
        await jump.click();
        await page.evaluate(() => new Promise(resolve => requestAnimationFrame(() => requestAnimationFrame(resolve))));
        assert.equal(await jump.getAttribute("aria-current"), "location");
        assert.ok(await page.locator(".chapter-head").nth(index).evaluate(head => {
          const list = head.closest(".modal-body").getBoundingClientRect();
          const r = head.getBoundingClientRect();
          return r.top >= list.top && r.bottom <= list.bottom;
        }), `chapter ${index + 1} is outside the picker at ${width}px`);
      }
    }
    await page.keyboard.press("Escape");
    await page.getByRole("button", { name: "规则手册" }).click();
    for (const width of [1411, 390]) {
      await page.setViewportSize({ width, height: 779 });
      assert.ok(await page.locator(".rule-card:not(.rule-card-wide)").evaluateAll(cards =>
        cards.every(card => {
          const right = card.querySelector(".rule-diagram").getBoundingClientRect().right;
          return [...card.querySelectorAll("p")].every(p => p.getBoundingClientRect().left > right);
        })), `rules text under the diagram at ${width}px`);
    }
    await page.setViewportSize({ width: 320, height: 568 });
    const body = page.locator(".modal-rules .modal-body");
    const saved = () => page.evaluate(() => localStorage.getItem("dirilend.save"));
    const before = await saved();
    assert.equal(await page.locator(".play-toggle").getAttribute("aria-label"), "播放");
    await page.keyboard.press("PageDown");
    assert.ok(await body.evaluate(node => node.scrollTop > 0), "PageDown did not scroll the manual");
    await page.keyboard.press("Home");
    assert.equal(await body.evaluate(node => node.scrollTop), 0);
    const next = page.getByRole("button", { name: "下一步", exact: true });
    for (let step = 1; step <= 6; step++) {
      await next.click();
      assert.equal(await page.locator(".lesson-step span").textContent(), step + " / 6");
    }
    await page.locator(".lesson-board .is-won").waitFor();
    await page.locator(".rule-shortcuts summary").click();
    await page.waitForFunction(() => document.querySelector(".rules-keys").getBoundingClientRect().bottom
      <= document.querySelector(".modal-body").getBoundingClientRect().bottom + 1);
    assert.ok(await body.evaluate(node => node.scrollWidth <= node.clientWidth));
    await page.keyboard.press("Escape");
    assert.equal(await saved(), before, "demonstration changed the saved game");
    console.log("Menus: chapter jumps, rules layout, keyboard scrolling, isolated demo and shortcuts verified");
    console.log("Material: mode reversal, cancelled switch, focus and reduced-motion language selection verified");
  } finally {
    await page.close();
  }
}
