const { test, expect } = require('@playwright/test');

const title = 'The Exoplanets: Samantha Fernando introduces TRAPPIST-1e';

async function openWatch(page, theme, viewport) {
  await page.setViewportSize(viewport);
  await page.addInitScript(theme => localStorage.setItem('theme', theme), theme);
  await page.route('https://www.youtube.com/embed/**', route => route.fulfill({ body: '' }));
  await page.goto('/watch/');
  await page.getByRole('button', { name: 'Reject', exact: true }).click();
  const trigger = page.getByRole('button', { name: `Watch ${title}`, exact: true });
  await trigger.focus();
  await page.keyboard.press('Enter');
  const dialog = page.getByRole('dialog', { name: title });
  const close = dialog.getByRole('button', { name: 'Close video' });
  await expect(close).toBeFocused();
  return { trigger, dialog, close };
}

for (const theme of ['light', 'dark']) {
  for (const width of [1280, 1440]) {
    test(`Watch close stays on screen when ${width}px desktop text is enlarged in ${theme}`, async ({ page }) => {
      const { trigger, dialog, close } = await openWatch(page, theme, { width, height: 900 });
      await expect(close).toBeInViewport({ ratio: 1 });
      await page.evaluate(() => { document.documentElement.style.fontSize = '200%'; });
      // Assert visibility before any action that might scroll the control into view.
      await expect(close).toBeInViewport({ ratio: 1 });
      await expect(dialog.getByText(title, { exact: true })).toBeInViewport({ ratio: 1 });
      const player = await dialog.getByTitle('Embedded YouTube video').boundingBox();
      expect(Math.abs(player.width / player.height - 16 / 9)).toBeLessThan(0.02);
      const box = await close.boundingBox();
      expect(player.y - (box.y + box.height), 'space for the focus ring above the player').toBeGreaterThan(6);
      await page.mouse.click(box.x + box.width / 2, box.y + box.height / 2);
      await expect(dialog).toBeHidden();
      await expect(trigger).toBeFocused();
    });
  }

  test(`Watch close has a usable touch target at 390px in ${theme} @mobile`, async ({ page }) => {
    const { trigger, dialog, close } = await openWatch(page, theme, { width: 390, height: 744 });
    await expect(close).toBeInViewport({ ratio: 1 });
    const box = await close.boundingBox();
    expect(box.width).toBeGreaterThanOrEqual(44);
    expect(box.height).toBeGreaterThanOrEqual(44);
    // Tap the padded target outside the X itself.
    await page.touchscreen.tap(box.x + 3, box.y + box.height / 2);
    await expect(dialog).toBeHidden();
    await expect(trigger).toBeFocused();
  });
}

test('Watch close starts on screen on a short viewport, and the caption can be scrolled into view @mobile', async ({ page }) => {
  const { trigger, dialog, close } = await openWatch(page, 'dark', { width: 640, height: 320 });
  await page.evaluate(() => { document.documentElement.style.fontSize = '200%'; });
  await expect(close).toBeInViewport({ ratio: 1 });
  const caption = dialog.getByText(title, { exact: true });
  await caption.evaluate(el => el.scrollIntoView({ block: 'end', behavior: 'instant' }));
  await expect(caption).toBeInViewport({ ratio: 1 });
  await expect(close).toBeInViewport({ ratio: 1 });
  expect(await close.evaluate(el => {
    const { x, y, width, height } = el.getBoundingClientRect();
    return el.contains(document.elementFromPoint(x + width / 2, y + height / 2));
  })).toBe(true);
  await page.keyboard.press('Escape');
  await expect(dialog).toBeHidden();
  await expect(trigger).toBeFocused();
  await page.keyboard.press('Enter');
  await expect(close).toBeFocused();
  await expect(dialog).toHaveJSProperty('scrollTop', 0);
});
