const { test, expect } = require('@playwright/test');

for (const [width, height, scale] of [[320, 568, 200], [640, 900, 200], [1440, 900, 100]]) {
  for (const theme of ['light', 'dark']) {
    test(`both analytics choices fit the first view at ${width}x${height}/${scale}% ${theme}`, async ({ page }) => {
      await page.setViewportSize({ width, height });
      await page.addInitScript(value => localStorage.setItem('theme', value), theme);
      await page.goto('/');
      await page.evaluate(async size => {
        document.documentElement.style.fontSize = `${size}%`;
        await document.fonts.ready;
      }, scale);

      const panel = page.getByRole('region', { name: 'Analytics cookie choice' });
      await expect(panel.getByRole('button', { name: 'Accept', exact: true })).toBeVisible();
      await expect(panel.getByRole('button', { name: 'Reject', exact: true })).toBeVisible();
      await expect.poll(() => panel.evaluate(element => {
        const bounds = element.getBoundingClientRect();
        const choices = ['acceptAnalyticsCookies', 'rejectAnalyticsCookies'].map(id =>
          element.querySelector(`#${id}`).getBoundingClientRect());
        const firstView = choices.every(choice =>
          choice.top >= Math.max(0, bounds.top) - 1 && choice.bottom <= Math.min(innerHeight, bounds.bottom) + 1 &&
          choice.left >= Math.max(0, bounds.left) - 1 && choice.right <= Math.min(innerWidth, bounds.right) + 1);
        return {
          firstView,
          hasNotScrolled: element.scrollTop === 0,
          noHorizontalScroll: element.scrollWidth <= element.clientWidth,
          matchingTargets: Math.abs(choices[0].width - choices[1].width) < 1 && Math.abs(choices[0].height - choices[1].height) < 1,
        };
      })).toEqual({ firstView: true, hasNotScrolled: true, noHorizontalScroll: true, matchingTargets: true });
    });
  }
}
