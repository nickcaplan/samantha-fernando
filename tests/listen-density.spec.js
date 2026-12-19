const { test, expect } = require('@playwright/test');

async function openListen(page, width, height) {
  // Use the actual built route and ignore third-party fonts/media for a
  // deterministic local layout. Keep site fallbacks and icon assets enabled.
  await page.route(/^https?:\/\/(?!127\.0\.0\.1:)/, route => route.abort());
  await page.setViewportSize({ width, height });
  await page.goto('/listen/');
  await page.getByRole('button', { name: 'Reject', exact: true }).click();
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
