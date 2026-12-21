const { test, expect } = require('@playwright/test');

const title = 'The Exoplanets: Samantha Fernando introduces TRAPPIST-1e';

// Compare against the brightest possible backdrop under the black scrim: white.
function contrastOnScrim(element, pseudo = null) {
  const channels = value => value.match(/[\d.]+/g).map(Number);
  const luminance = rgb => rgb.slice(0, 3).map(channel => {
    const s = channel / 255;
    return s <= 0.04045 ? s / 12.92 : ((s + 0.055) / 1.055) ** 2.4;
  }).reduce((sum, channel, index) => sum + channel * [0.2126, 0.7152, 0.0722][index], 0);
  const dialog = element.closest('[role="dialog"]');
  const scrim = channels(getComputedStyle(dialog).backgroundColor);
  const alpha = scrim[3] ?? 1;
  const background = luminance(scrim.slice(0, 3).map(channel => channel * alpha + 255 * (1 - alpha)));
  const styles = getComputedStyle(element, pseudo);
  const ratio = value => (luminance(channels(value)) + 0.05) / (background + 0.05);
  return { text: ratio(styles.color), outline: ratio(styles.outlineColor), outlineStyle: styles.outlineStyle };
}

for (const theme of ['light', 'dark']) {
  for (const { width, height, scale, tag } of [
    { width: 390, height: 744, scale: 1, tag: ' @mobile' },
    { width: 320, height: 568, scale: 2, tag: ' @mobile' },
    { width: 1440, height: 900, scale: 1, tag: '' },
  ]) {
    test(`Watch dialog contrast in ${theme} at ${width}px and ${scale * 100}% text${tag}`, async ({ page }) => {
      await page.setViewportSize({ width, height });
      await page.addInitScript(theme => localStorage.setItem('theme', theme), theme);
      await page.route('https://www.youtube.com/embed/**', route => route.fulfill({ body: '' }));
      await page.goto('/watch/');
      await page.getByRole('button', { name: 'Reject', exact: true }).click();
      await page.evaluate(scale => { document.documentElement.style.fontSize = `${16 * scale}px`; }, scale);
      const trigger = page.getByRole('button', { name: `Watch ${title}`, exact: true });
      await trigger.focus();
      await page.keyboard.press('Enter');
      const dialog = page.getByRole('dialog', { name: title });
      const caption = dialog.getByText(title, { exact: true });
      const close = dialog.getByRole('button', { name: 'Close video' });
      await expect(caption).toBeInViewport({ ratio: 1 });
      await expect(close).toBeInViewport({ ratio: 1 });
      await expect(close).toBeFocused();
      expect.soft((await caption.evaluate(contrastOnScrim)).text, 'caption text').toBeGreaterThanOrEqual(4.5);
      expect.soft((await close.locator('i').evaluate(contrastOnScrim, '::before')).text, 'close icon').toBeGreaterThanOrEqual(3);
      const focus = await close.evaluate(contrastOnScrim);
      expect.soft(focus.outlineStyle, 'keyboard focus outline').not.toBe('none');
      expect.soft(focus.outline, 'focus outline').toBeGreaterThanOrEqual(3);

      await page.keyboard.press('Escape');
      await expect(dialog).toBeHidden();
      await expect(trigger).toBeFocused();
    });
  }
}
