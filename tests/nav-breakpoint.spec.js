const { test, expect } = require('@playwright/test');

// The shared header swaps between the desktop bar and the compact menu at the
// 1024px CSS-width boundary. Which mode renders follows the measured CSS width,
// so a vertical scrollbar can carry a 1024px layout viewport across the boundary.
// These checks pin the boundary behaviour without masking it: the rendered mode
// must match the measured CSS width, a single key press must reach the destination,
// and navigation must still complete after a resize across the boundary. The swap
// hides the focused link; focus must move to the equivalent control in the new
// mode (the matching desktop link, or the menu toggle when the drawer links are
// not visible), never drop to the document body.

function measuredMode(page) {
  return page.evaluate(() => (document.documentElement.clientWidth >= 1024 ? 'desktop' : 'compact'));
}

async function expectMode(page, mode) {
  const desktopLink = page.locator('#nav-watch');
  const toggle = page.locator('#mobileMenuToggle');
  if (mode === 'desktop') {
    await expect(desktopLink).toBeVisible();
    await expect(toggle).toBeHidden();
  } else {
    await expect(toggle).toBeVisible();
    await expect(desktopLink).toBeHidden();
  }
}

async function openCompactMenu(page) {
  const toggle = page.locator('#mobileMenuToggle');
  if (await toggle.getAttribute('aria-expanded') === 'false') {
    await toggle.click();
  }
  await expect(toggle).toHaveAttribute('aria-expanded', 'true');
}

async function keyboardNavigateToWatch(page, mode) {
  if (mode === 'compact') {
    await openCompactMenu(page);
  }
  const link = page.locator(mode === 'compact' ? '[data-mobile-nav="watch"]' : '#nav-watch');
  await expect(link).toBeVisible();
  // One activation must reach the destination; no retrying a failed press.
  await link.press('Enter');
  await expect(page).toHaveURL(/\/watch\/$/);
  await expect(page.locator('#mobileMenu')).toBeHidden();
}

// After a breakpoint swap the test must drive from the focus the page
// recovered, not re-establish it: locator.press() focuses its target first
// and a toggle click would replace the recovered focus, so both would hide a
// broken recovery. Only page.keyboard input from the recovered control proves
// a single keyboard journey still reaches the destination.
async function keyboardActivateFromRecoveredFocus(page, mode) {
  if (mode === 'compact') {
    // Recovered focus sits on the menu toggle: open the drawer, then tab
    // forward until the Watch link itself holds focus.
    await page.keyboard.press('Enter');
    await expect(page.locator('#mobileMenuToggle')).toHaveAttribute('aria-expanded', 'true');
    const watch = page.locator('[data-mobile-nav="watch"]');
    await expect(watch).toBeVisible();
    for (let i = 0; i < 12; i++) {
      if (await watch.evaluate(el => el === document.activeElement)) break;
      await page.keyboard.press('Tab');
    }
    await expect(watch).toBeFocused();
  } else {
    // Recovered focus sits on the desktop Watch link itself.
    await expect(page.locator('#nav-watch')).toBeFocused();
  }
  await page.keyboard.press('Enter');
  await expect(page).toHaveURL(/\/watch\/$/);
  await expect(page.locator('#mobileMenu')).toBeHidden();
}

for (const width of [1023, 1025]) {
  test(`keyboard navigation works ${width === 1023 ? 'just below' : 'just above'} the desktop breakpoint (${width}px)`, async ({ page }) => {
    await page.setViewportSize({ width, height: 1000 });
    await page.goto('/');
    await page.evaluate(() => document.fonts.ready);
    await page.getByRole('button', { name: 'Reject', exact: true }).click();
    const mode = await measuredMode(page);
    await expectMode(page, mode);
    await keyboardNavigateToWatch(page, mode);
  });
}

test('opening the compact drawer keeps the breakpoint and a scrolled page in place', async ({ page }) => {
  await page.setViewportSize({ width: 1023, height: 768 });
  await page.goto('/');
  await page.evaluate(() => document.fonts.ready);
  await page.getByRole('button', { name: 'Reject', exact: true }).click();
  await page.evaluate(() => window.scrollTo({ top: 360, behavior: 'instant' }));
  const layout = () => page.evaluate(() => ({
    width: document.documentElement.clientWidth,
    pageTop: document.querySelector('main').getBoundingClientRect().top,
    headerTop: document.querySelector('header').getBoundingClientRect().top,
    scroll: window.scrollY,
  }));
  const before = await layout();
  expect(before.scroll).toBe(360);
  await openCompactMenu(page);
  await expectMode(page, 'compact');
  await expect(page.locator('#mobileMenu')).toBeVisible();
  await page.keyboard.press('PageDown');
  await page.mouse.wheel(0, 500);
  await page.evaluate(() => new Promise(resolve => requestAnimationFrame(() => requestAnimationFrame(resolve))));
  await expect.poll(async () => {
    const { scroll, ...geometry } = await layout();
    return geometry;
  }).toEqual({ width: before.width, pageTop: before.pageTop, headerTop: before.headerTop });
  await page.keyboard.press('Escape');
  await expect(page.locator('#mobileMenu')).toBeHidden();
  await expect.poll(layout).toEqual(before);
});

test('drawer navigation keeps focus on the new page heading @mobile', async ({ page }) => {
  // Activating a drawer link moves focus to the incoming page's main heading.
  // The link's own blur as the drawer hides must not steal that focus back to
  // a navigation control (Chromium can cancel the original focus otherwise).
  await page.setViewportSize({ width: 900, height: 1000 });
  await page.goto('/');
  await page.evaluate(() => document.fonts.ready);
  await page.getByRole('button', { name: 'Reject', exact: true }).click();
  await openCompactMenu(page);
  await page.locator('[data-mobile-nav="watch"]').press('Enter');
  await expect(page).toHaveURL(/\/watch\/$/);
  await expect(page.locator('#mobileMenu')).toBeHidden();
  await expect(page.locator('main h1')).toBeFocused();
  await expect(page.locator('#mobileMenuToggle')).not.toBeFocused();
});

test('swap to desktop recovers focus from the menu toggle and drawer follow links', async ({ page }) => {
  await page.setViewportSize({ width: 900, height: 1000 });
  await page.goto('/');
  await page.evaluate(() => document.fonts.ready);
  await page.getByRole('button', { name: 'Reject', exact: true }).click();
  for (const target of ['#mobileMenuToggle', '#mobileMenu .mobile-menu-follow a']) {
    await openCompactMenu(page);
    const control = page.locator(target).first();
    await expect(control).toBeVisible();
    await control.focus();
    await expect(control).toBeFocused();
    await page.setViewportSize({ width: 1280, height: 1000 });
    // Neither control exists on desktop: focus lands on a visible nav link.
    await expect(page.locator('.nav-btn').first()).toBeFocused();
    await expect(page.locator('html')).not.toHaveClass(/mobile-menu-open/);
    await page.setViewportSize({ width: 900, height: 1000 });
    await expect(page.locator('#mobileMenu')).toBeHidden();
    await expect(page.locator('#mobileMenuToggle')).toBeFocused();
  }
});

for (const { startWidth, targetWidth, startMode, endMode } of [
  { startWidth: 900, targetWidth: 1280, startMode: 'compact', endMode: 'desktop' },
  { startWidth: 1280, targetWidth: 900, startMode: 'desktop', endMode: 'compact' },
]) {
  test(`resizing from ${startMode} to ${endMode} swaps the navigation mode and keyboard navigation still completes`, async ({ page }) => {
    // Both endpoints are deterministic even when a vertical scrollbar is present.
    await page.setViewportSize({ width: startWidth, height: 1000 });
    await page.goto('/');
    await page.evaluate(() => document.fonts.ready);
    await page.getByRole('button', { name: 'Reject', exact: true }).click();

    expect(await measuredMode(page)).toBe(startMode);
    await expectMode(page, startMode);

    // Focus Watch in the starting mode so the swap's effect on focus is observable.
    const startLink = page.locator(startMode === 'compact' ? '[data-mobile-nav="watch"]' : '#nav-watch');
    if (startMode === 'compact') {
      await openCompactMenu(page);
    }
    await startLink.focus();
    await expect(startLink).toBeFocused();

    await page.setViewportSize({ width: targetWidth, height: 1000 });
    expect(await measuredMode(page)).toBe(endMode);
    await expectMode(page, endMode);

    // The swap hides the previously focused link; focus must land on the
    // equivalent control in the new mode.
    await expect(startLink).toBeHidden();
    if (endMode === 'desktop') {
      await expect(page.locator('#nav-watch')).toBeFocused();
    } else {
      await expect(page.locator('#mobileMenuToggle')).toBeFocused();
    }

    // A single keyboard activation from the recovered focus reaches the destination.
    await keyboardActivateFromRecoveredFocus(page, endMode);
  });
}

test('swap to desktop recovers focus from both drawer pager buttons', async ({ page }) => {
  for (const step of ['1', '-1']) {
    await page.setViewportSize({ width: 320, height: 480 });
    await page.goto('/');
    await page.evaluate(async () => {
      await document.fonts.ready;
      document.documentElement.style.fontSize = '200%';
    });
    const reject = page.getByRole('button', { name: 'Reject', exact: true });
    if (await reject.isVisible()) await reject.click();
    await openCompactMenu(page);
    if (step === '-1') await page.locator('[data-menu-step="1"]').click();
    const pager = page.locator(`[data-menu-step="${step}"]`);
    await expect(pager).toBeVisible();
    await expect(pager).not.toHaveAttribute('aria-disabled', 'true');
    await pager.focus();
    await expect(pager).toBeFocused();

    await page.setViewportSize({ width: 1280, height: 1000 });
    await expectMode(page, 'desktop');
    await expect(page.locator('#mobileMenu')).toBeHidden();
    await expect(page.locator('.nav-btn').first()).toBeFocused();
  }
});
