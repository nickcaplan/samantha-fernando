const { test, expect } = require('@playwright/test');

const title = 'The Exoplanets: Samantha Fernando introduces TRAPPIST-1e';

async function openWatch(page, theme, viewport, playerBackground = '#fff') {
  await page.setViewportSize(viewport);
  await page.addInitScript(theme => localStorage.setItem('theme', theme), theme);
  await page.route('https://www.youtube.com/embed/**', route => route.fulfill({
    contentType: 'text/html',
    body: `<!doctype html><html style="background:${playerBackground}"></html>`,
  }));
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

for (const theme of ['light', 'dark']) {
  for (const playerBackground of ['#fff', '#000']) {
    test(`Watch Close stays legible over ${playerBackground} video at partial and full scroll in ${theme}`, async ({ page }) => {
      const { trigger, dialog, close } = await openWatch(page, theme, { width: 640, height: 320 }, playerBackground);
      await page.evaluate(() => { document.documentElement.style.fontSize = '200%'; });
      const iframe = dialog.getByTitle('Embedded YouTube video');
      const mockFrame = iframe.contentFrame().locator('html');
      await expect(mockFrame).toHaveCSS('background-color', playerBackground === '#fff' ? 'rgb(255, 255, 255)' : 'rgb(0, 0, 0)');
      // Scroll to the point where the video crosses the Close control, then
      // to the bottom. The fake iframe supplies a stable video pixel extreme.
      const overlap = await dialog.evaluate(el => {
        const button = el.querySelector('button').getBoundingClientRect();
        const player = el.querySelector('iframe').getBoundingClientRect();
        return { partial: Math.ceil(player.top - button.top + button.height / 2), full: el.scrollHeight - el.clientHeight };
      });
      expect(overlap.partial).toBeGreaterThan(0);
      expect(overlap.full).toBeGreaterThan(overlap.partial);
      for (const [stage, position] of Object.entries(overlap)) {
        await dialog.evaluate((el, top) => el.scrollTo({ top, behavior: 'instant' }), position);
        await expect(dialog).toHaveJSProperty('scrollTop', position);
        await expect(close).toBeInViewport({ ratio: 1 });
        await expect(close).toBeFocused();
        const buttonBox = await close.boundingBox();
        const playerBox = await iframe.boundingBox();
        expect(playerBox.y).toBeLessThan(buttonBox.y + buttonBox.height);
        expect(playerBox.y + playerBox.height).toBeGreaterThan(buttonBox.y);
        expect(playerBox.x).toBeLessThan(buttonBox.x + buttonBox.width / 2);
        expect(playerBox.x + playerBox.width).toBeGreaterThan(buttonBox.x + buttonBox.width / 2);
        const pair = await close.evaluate(button => {
          const channels = value => value.match(/[\d.]+/g).map(Number);
          const luminance = rgb => rgb.slice(0, 3).map(channel => {
            const s = channel / 255;
            return s <= 0.04045 ? s / 12.92 : ((s + 0.055) / 1.055) ** 2.4;
          }).reduce((sum, channel, index) => sum + channel * [0.2126, 0.7152, 0.0722][index], 0);
          const style = getComputedStyle(button);
          const background = channels(style.backgroundColor);
          const contrast = value => {
            const values = [luminance(channels(value)), luminance(background)].sort((a, b) => a - b);
            return (values[1] + 0.05) / (values[0] + 0.05);
          };
          return {
            opacity: (background[3] ?? 1) * Number(style.opacity),
            glyph: contrast(getComputedStyle(button.querySelector('i'), '::before').color),
            focus: contrast(style.outlineColor),
            outlineStyle: style.outlineStyle,
            // Negative offset larger than the outline width keeps the whole
            // outline against the opaque surface instead of the moving frame.
            focusInset: -parseFloat(style.outlineOffset) - parseFloat(style.outlineWidth),
          };
        });
        expect.soft(pair.opacity, `${stage} scroll: opaque Close surface`).toBe(1);
        expect.soft(pair.glyph, `${stage} scroll: icon contrast`).toBeGreaterThanOrEqual(3);
        expect.soft(pair.outlineStyle, `${stage} scroll: visible focus indicator`).not.toBe('none');
        expect.soft(pair.focusInset, `${stage} scroll: focus on the opaque surface`).toBeGreaterThan(0);
        expect.soft(pair.focus, `${stage} scroll: focus contrast`).toBeGreaterThanOrEqual(3);
      }
      await page.keyboard.press('Escape');
      await expect(dialog).toBeHidden();
      await expect(trigger).toBeFocused();
    });
  }
}
