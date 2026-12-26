const { test, expect } = require('@playwright/test');

const labels = ['Home', 'Works', 'Listen', 'Watch', 'Biography', 'Writing', 'Contact', 'Instagram', 'Spotify', 'Linktree', 'SoundCloud'];

async function checkDrawer(page) {
  const drawer = page.locator('#mobileMenu');
  const overflow = await drawer.evaluate(element => ({
    x: element.scrollWidth - element.clientWidth,
    y: element.scrollHeight - element.clientHeight,
    belowViewport: element.getBoundingClientRect().bottom - innerHeight,
  }));
  expect(overflow.x).toBe(0);
  expect(overflow.y).toBe(0);
  expect(overflow.belowViewport).toBeLessThanOrEqual(0);
  for (const link of await drawer.getByRole('link').all()) {
    await expect(link).toBeInViewport({ ratio: 0.99 });
    const { width, height } = await link.boundingBox();
    expect(width).toBeGreaterThanOrEqual(44);
    expect(height).toBeGreaterThanOrEqual(44);
  }
}

async function openDrawer(page, width, height, scale, theme) {
  await page.setViewportSize({ width, height });
  await page.addInitScript(value => localStorage.setItem('theme', value), theme);
  await page.goto('/');
  await page.getByRole('button', { name: 'Reject', exact: true }).click();
  await page.evaluate(async scale => {
    document.documentElement.style.fontSize = `${100 * scale}%`;
    await document.fonts.ready;
  }, scale);
  const toggle = page.getByRole('button', { name: 'Open navigation menu' });
  const size = await toggle.boundingBox();
  expect(size.width).toBeGreaterThanOrEqual(44);
  expect(size.height).toBeGreaterThanOrEqual(44);
  await toggle.click();
}

for (const [width, height, scale, theme] of [[320, 568, 2, 'dark'], [390, 844, 2, 'light'], [390, 844, 1, 'dark']]) {
  test(`all phone destinations fit at ${width} × ${height}, ${100 * scale}% text, ${theme} @mobile`, async ({ page }) => {
    await openDrawer(page, width, height, scale, theme);
    await expect(page.locator('#mobileMenu').getByRole('link')).toHaveText(labels);
    await expect(page.locator('.mobile-menu-pager')).toBeHidden();
    await checkDrawer(page);
  });
}

test('320px phone keeps all destinations on one page with wider system fonts @mobile', async ({ page }) => {
  await page.addInitScript(() => document.addEventListener('DOMContentLoaded', () => {
    document.getElementById('mobileMenu').style.setProperty('font-family', 'system-ui', 'important');
  }));
  await openDrawer(page, 320, 568, 2, 'dark');
  await expect(page.locator('#mobileMenu').getByRole('link')).toHaveText(labels);
  await expect(page.locator('.mobile-menu-pager')).toBeHidden();
  await checkDrawer(page);
});

test('short phone pages keep every destination and the pager above the bottom safe area @mobile', async ({ page, context }) => {
  // Exercise wider text metrics, which can otherwise wrap one pager button onto another row.
  await page.addInitScript(() => document.addEventListener('DOMContentLoaded', () => {
    document.querySelector('.mobile-menu-pager').style.letterSpacing = '0.06em';
  }));
  const bottomInset = 24;
  const cdp = await context.newCDPSession(page);
  await cdp.send('Emulation.setSafeAreaInsetsOverride', { insets: { bottom: bottomInset } });
  await openDrawer(page, 320, 480, 2, 'light');
  const drawer = page.getByRole('navigation', { name: 'Main' });
  await expect(drawer).toHaveCSS('padding-bottom', `${bottomInset}px`);
  const previous = drawer.getByRole('button', { name: 'Previous' });
  const next = drawer.getByRole('button', { name: 'Next' });
  const seen = [];
  await expect(drawer.getByRole('status')).toHaveText(/^1 of [2-9]$/);
  await expect(previous).toHaveAttribute('aria-disabled', 'true');
  const nextTop = (await next.boundingBox()).y;
  for (let index = 0; index < labels.length; index++) {
    await checkDrawer(page);
    for (const control of [previous, next]) {
      await expect(control).toBeInViewport({ ratio: 1 });
      const { width, height, y } = await control.boundingBox();
      expect(width).toBeGreaterThanOrEqual(44);
      expect(height).toBeGreaterThanOrEqual(44);
      expect(Math.abs(nextTop - y)).toBeLessThan(1);
      expect(y + height).toBeLessThanOrEqual(480 - bottomInset);
    }
    const links = drawer.getByRole('link');
    seen.push(...(await links.allTextContents()).map(text => text.trim()));
    if (await next.getAttribute('aria-disabled') === 'true') break;
    await next.press('Enter');
    await expect(links.first()).toBeFocused();
  }
  expect(seen).toEqual(labels);
  await previous.press('Enter');
  await expect(drawer.getByRole('link').first()).toBeFocused();
  await page.keyboard.press('Escape');
  await expect(page.getByRole('button', { name: 'Open navigation menu' })).toBeFocused();
});

for (const width of [768, 1023]) {
  test(`very short ${width}px landscape drawer keeps every page in view at 200% text`, async ({ page }) => {
    await openDrawer(page, width, 260, 2, 'light');
    const drawer = page.getByRole('navigation', { name: 'Main' });
    const next = drawer.getByRole('button', { name: 'Next' });
    const previous = drawer.getByRole('button', { name: 'Previous' });
    const seen = [];
    for (let index = 0; index < labels.length; index++) {
      await checkDrawer(page);
      seen.push(...(await drawer.getByRole('link').allTextContents()).map(text => text.trim()));
      for (const control of [previous, next]) {
        await expect(control).toBeInViewport({ ratio: 1 });
        const { width, height } = await control.boundingBox();
        expect(width).toBeGreaterThanOrEqual(44);
        expect(height).toBeGreaterThanOrEqual(44);
      }
      if (await next.getAttribute('aria-disabled') === 'true') break;
      await next.click();
    }
    expect(seen).toEqual(labels);
  });
}

test('backdrop swipes do not scroll the page until the drawer closes @mobile', async ({ page, context }) => {
  await openDrawer(page, 390, 844, 1, 'light');
  // Send actual touchscreen drag events, rather than dispatching synthetic DOM events.
  const cdp = await context.newCDPSession(page);
  const swipe = async () => {
    await cdp.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [{ x: 180, y: 790 }] });
    for (const y of [760, 720, 690, 660, 615]) {
      await cdp.send('Input.dispatchTouchEvent', { type: 'touchMove', touchPoints: [{ x: 180, y }] });
    }
    await cdp.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] });
  };
  await expect(page.locator('#mobileMenu')).toBeVisible();
  const y = await page.evaluate(() => window.scrollY);
  await swipe();
  await expect(page.locator('#mobileMenu')).toBeVisible();
  expect(await page.evaluate(() => window.scrollY)).toBe(y);
  await page.keyboard.press('Escape');
  await swipe();
  await expect.poll(() => page.evaluate(() => window.scrollY)).toBeGreaterThan(y);
});
