const { test, expect } = require('@playwright/test');
const path = require('node:path');

async function openListen(page, width, height, { theme = 'light', interSizeAdjust } = {}) {
  // Do not depend on live third-party fonts or media for an automated check.
  await page.route(/^https?:\/\/(?!127\.0\.0\.1:)/, route => route.abort());
  if (interSizeAdjust !== undefined) {
    await page.route('https://fonts.googleapis.com/**', route => route.fulfill({
      contentType: 'text/css',
      body: `@font-face {font-family: Inter; font-weight: 100 900; size-adjust: ${interSizeAdjust}%; src: url(https://fonts.gstatic.com/test-inter.ttf) format("truetype");}`,
    }));
    await page.route('https://fonts.gstatic.com/test-inter.ttf', route => route.fulfill({
      path: path.join(__dirname, 'fixtures/inter/Inter-Regular.ttf'),
      contentType: 'font/ttf',
      headers: { 'Access-Control-Allow-Origin': '*' },
    }));
  }
  await page.addInitScript(t => localStorage.setItem('theme', t), theme);
  await page.setViewportSize({ width, height });
  await page.goto('/listen/');
  await page.getByRole('button', { name: 'Reject', exact: true }).click();
  if (interSizeAdjust !== undefined) {
    expect(await page.evaluate(async () => (await document.fonts.load('600 12px Inter')).length)).toBe(1);
  }
  await page.evaluate(() => document.fonts.ready.then(() => {}));
}

for (const [width, height] of [[320, 568], [390, 744]]) {
  test(`Listen shows two complete recordings without scrolling at ${width}×${height} @mobile`, async ({ page }) => {
    await openListen(page, width, height);
    const rows = page.locator('#worksContainer > div');
    await expect(rows.nth(0).locator('h3')).toHaveText('Balconies');
    await expect(rows.nth(1).locator('h3')).toHaveText('Everything Passes, Everything is Connected');
    const firstPair = [rows.nth(0), rows.nth(1)];
    for (const row of firstPair) await expect(row).toBeInViewport({ ratio: 1 });
    for (const row of firstPair) {
      const action = row.getByRole('button', { name: /Preview/ });
      await expect(action).toBeInViewport({ ratio: 1 });
      // A sticky bar can cover an element without changing its viewport ratio.
      expect(await action.evaluate(el => {
        const rect = el.getBoundingClientRect();
        return el.contains(document.elementFromPoint(rect.x + rect.width / 2, rect.y + rect.height / 2));
      })).toBe(true);
      const size = await action.boundingBox();
      expect(size.height).toBeGreaterThanOrEqual(44);
      expect(size.width).toBeGreaterThanOrEqual(44);
    }
    for (const control of [page.locator('#worksSearchInput'), page.locator('#worksInstrumentationToggle')]) {
      await expect(control).toBeInViewport({ ratio: 1 });
      expect((await control.boundingBox()).height).toBeGreaterThanOrEqual(44);
    }
    expect(await page.evaluate(() => window.scrollY)).toBe(0);
  });
}

test('Listen fits both opening rows at 320×568 with the normal-metric Inter fixture @mobile', async ({ page }) => {
  await openListen(page, 320, 568, { interSizeAdjust: 100 });
  const rows = page.locator('#worksContainer > div');
  for (const row of [rows.nth(0), rows.nth(1)]) {
    await expect(row).toBeInViewport({ ratio: 1 });
    await expect(row.getByRole('button', { name: /Preview/ })).toBeInViewport({ ratio: 1 });
  }
});

test('Listen stacks recording actions and keeps filters usable at 200% text @mobile', async ({ page }) => {
  await openListen(page, 320, 568);
  const titleSize = await page.locator('#worksContainer h3').nth(1).evaluate(el => parseFloat(getComputedStyle(el).fontSize));
  await page.addStyleTag({ content: ':root { font-size: 200%; }' });
  const row = page.locator('#worksContainer > div').nth(1);
  const title = row.locator('h3');
  const action = row.getByRole('button', { name: /Preview/ });
  await expect.poll(() => title.evaluate(el => parseFloat(getComputedStyle(el).fontSize))).toBeCloseTo(2 * titleSize);
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBe(320);
  expect((await action.boundingBox()).y).toBeGreaterThan((await title.boundingBox()).y + (await title.boundingBox()).height);
  expect((await action.boundingBox()).height).toBeGreaterThanOrEqual(44);
  await action.click({ trial: true });

  await page.locator('#worksInstrumentationToggle').click();
  const list = page.getByRole('listbox', { name: 'Instrumentation' });
  await expect(list).toBeVisible();
  const listBox = await list.boundingBox();
  expect(listBox.x).toBeGreaterThanOrEqual(0);
  expect(listBox.x + listBox.width).toBeLessThanOrEqual(320);
  await list.getByRole('option', { name: 'Vocal & Choral' }).click();
  await expect(page.locator('#worksContainer')).toContainText('Everything Passes, Everything is Connected');
  await expect(page.locator('#worksContainer')).not.toContainText('Balconies');
  await page.locator('#worksSearchInput').fill('no such recording');
  await expect(page.locator('#worksContainer')).not.toContainText('Everything Passes, Everything is Connected');
});

for (const [width, theme] of [[320, 'light'], [390, 'dark']]) {
  test(`Listen action labels stay on one line with Inter at ${width}px ${theme} @mobile`, async ({ page }) => {
    // Exaggerate the font width to catch label splitting without coupling
    // this stress case to the default-font two-rows-per-screen expectation.
    await openListen(page, width, 1000, { theme, interSizeAdjust: 112 });
    for (const label of ['Preview', 'Listen']) {
      const action = page.locator('#worksContainer').getByRole('button', { name: label, exact: true }).first();
      await expect(action).toBeVisible();
      expect(await action.evaluate(button => {
        const text = [...button.childNodes].find(node => node.nodeType === Node.TEXT_NODE && node.textContent.trim());
        const range = document.createRange();
        range.selectNodeContents(text);
        const rects = [...range.getClientRects()].filter(rect => rect.width > 0);
        const bounds = button.getBoundingClientRect();
        return {
          lines: new Set(rects.map(rect => rect.top)).size,
          contained: rects.every(rect => rect.left >= bounds.left && rect.right <= bounds.right),
        };
      })).toEqual({ lines: 1, contained: true });
    }
  });
}
