const { test, expect } = require('@playwright/test');

for (const { width, enlarged, theme, path } of [
  { width: 320, enlarged: true, theme: 'light', path: '/' },
  { width: 320, enlarged: true, theme: 'dark', path: '/contact/' },
  { width: 320, enlarged: false, theme: 'light', path: '/' },
  { width: 390, enlarged: true, theme: 'dark', path: '/' },
]) {
  test(`phone header shows the full name at ${width}px in ${theme} mode (${enlarged ? 200 : 100}% text) @mobile`, async ({ page }) => {
    await page.setViewportSize({ width, height: 640 });
    await page.addInitScript(value => localStorage.setItem('theme', value), theme);
    await page.goto(path);
    await page.getByRole('button', { name: 'Reject', exact: true }).click();
    const brand = page.getByRole('banner').getByRole('link', { name: 'Samantha Fernando Composer', exact: true });
    const title = brand.getByText('Samantha Fernando', { exact: true });
    const subtitle = brand.getByText('Composer', { exact: true });
    await expect(brand).toHaveAttribute('href', '/');
    await expect(subtitle).toBeInViewport({ ratio: 1 });
    const baseFontSize = await title.evaluate(el => parseFloat(getComputedStyle(el).fontSize));
    // Root-font scaling exercises text reflow without increasing the viewport width.
    if (enlarged) await page.evaluate(() => { document.documentElement.style.fontSize = '200%'; });
    await page.evaluate(() => document.fonts.ready);
    const geometry = await title.evaluate(el => {
      const box = el.getBoundingClientRect();
      const titleNode = el.firstChild;
      const lineTops = new Set();
      const words = [...titleNode.textContent.matchAll(/\S+/g)].map(word => {
        const range = new Range();
        range.setStart(titleNode, word.index);
        range.setEnd(titleNode, word.index + word[0].length);
        const rects = [...range.getClientRects()];
        rects.forEach(rect => lineTops.add(rect.top));
        // Measuring the word's ink range catches ellipsis even when the title box
        // itself appears to fit and the accessible name still has the full text.
        return { text: word[0], lines: new Set(rects.map(rect => rect.top)).size,
          inside: rects.every(rect => rect.left >= Math.max(box.left, 0) - 1 &&
            rect.right <= Math.min(box.right, document.documentElement.clientWidth) + 1) };
      });
      return { words, lines: lineTops.size, fontSize: parseFloat(getComputedStyle(el).fontSize) };
    });
    expect(geometry.words).toEqual([
      { text: 'Samantha', lines: 1, inside: true },
      { text: 'Fernando', lines: 1, inside: true },
    ]);
    expect(geometry.fontSize).toBeCloseTo(baseFontSize * (enlarged ? 2 : 1));
    if (!enlarged) expect(geometry.lines).toBe(1);
    await expect(subtitle).toBeInViewport({ ratio: 1 });
    const menu = page.getByRole('button', { name: 'Open navigation menu' });
    await menu.click();
    await expect(page.locator('#mobileMenu')).toBeInViewport();
    await page.getByRole('button', { name: 'Close navigation menu' }).click();
    await expect(page.locator('#mobileMenu')).toBeHidden();
  });
}
