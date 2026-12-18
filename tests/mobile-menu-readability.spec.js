const { test, expect } = require('@playwright/test');

for (const width of [320, 390]) for (const theme of ['light', 'dark']) {
  test(`drawer text is legible and reachable at ${width}px in ${theme} mode @mobile`, async ({ page }) => {
    await page.setViewportSize({ width, height: 740 });
    await page.addInitScript(value => localStorage.setItem('theme', value), theme);
    await page.goto('/');
    await page.getByRole('button', { name: 'Reject', exact: true }).click();

    const toggle = page.getByRole('button', { name: 'Open navigation menu' });
    await toggle.click();
    const menu = page.locator('#mobileMenu');
    const close = page.getByRole('button', { name: 'Close navigation menu' });
    const lastFollow = menu.getByRole('link', { name: /on SoundCloud/ });
    await expect(menu).toBeVisible();
    await expect(page.locator('body')).toHaveClass(theme === 'light' ? /\blight-mode\b/ : /^(?!.*\blight-mode\b)/);

    for (const scale of [1, 2]) {
      if (scale === 2) await page.evaluate(() => { document.documentElement.style.fontSize = '200%'; });
      // Check the agreed type scale and actual text rectangles, so a clipped
      // label cannot pass merely because its link's outer box fits.
      const result = await menu.evaluate(drawer => {
        const bounds = drawer.getBoundingClientRect();
        return {
          root: parseFloat(getComputedStyle(document.documentElement).fontSize),
          fits: drawer.scrollWidth <= drawer.clientWidth && document.documentElement.scrollWidth <= window.innerWidth,
          links: [...drawer.querySelectorAll('a')].map(link => {
            const label = link.querySelector('span')?.firstChild ?? link.firstChild;
            const range = document.createRange();
            range.selectNodeContents(label);
            const text = range.getBoundingClientRect();
            const row = link.getBoundingClientRect();
            return {
              font: parseFloat(getComputedStyle(link).fontSize),
              height: row.height,
              centred: Math.abs((row.top + row.bottom - text.top - text.bottom) / 2) <= 2,
              fits: text.left >= bounds.left && text.right <= bounds.right,
            };
          }),
        };
      });
      expect(result.root).toBe(16 * scale);
      expect(result.fits).toBe(true);
      expect(result.links).toHaveLength(11);
      for (const [i, link] of result.links.entries()) {
        expect(link.font).toBe((i < 7 ? 18 : 16) * scale);
        expect(link.height).toBeGreaterThanOrEqual(44);
        expect(link.centred).toBe(true);
        expect(link.fits).toBe(true);
      }
    }

    // Include the last visible label in keyboard order and ensure scrolling to
    // focus does not hide the header's close button.
    await menu.getByRole('link', { name: /on Linktree/ }).focus();
    await page.keyboard.press('Tab');
    await expect(lastFollow).toBeFocused();
    await expect(lastFollow).toBeInViewport({ ratio: 1 });
    await expect(close).toBeInViewport({ ratio: 1 });
    await close.click();
    await expect(menu).toBeHidden();
  });
}
