const { test, expect } = require('@playwright/test');

const inquiryName = 'Inquiry Type';
const score = 'Score Hire / Purchase Request';
const commission = 'Composition Commission';
const performance = 'Performance Notification';
const general = 'General / Academic Inquiry';

async function openContact(page, theme = 'light') {
  await page.addInitScript(theme => {
    localStorage.setItem('theme', theme);
    localStorage.setItem('analyticsConsent', 'rejected');
  }, theme);
  await page.goto('/contact/');
  return page.getByRole('combobox', { name: inquiryName });
}

test('styles the inquiry popup and sends the selected category only in the existing form field', async ({ page }) => {
  const trigger = await openContact(page);
  await expect(trigger).toHaveAttribute('aria-expanded', 'false');
  await expect(trigger).toHaveText(score);
  const requests = [];
  const form = page.locator('#contactForm');
  await page.route(await form.getAttribute('action'), async route => {
    requests.push(route.request().postData());
    await route.fulfill({ status: requests.length === 1 ? 422 : 200, json: {} });
  });

  await page.getByText(inquiryName, { exact: true }).click();
  const list = page.getByRole('listbox', { name: inquiryName });
  await expect(list.getByRole('option')).toHaveText([score, commission, performance, general]);
  await expect(list.getByRole('option', { selected: true })).toHaveText(score);
  await list.getByRole('option', { name: commission }).click();
  await expect(trigger).toHaveText(commission);
  await expect(list).toBeHidden();
  expect(await form.evaluate(form => new FormData(form).getAll('inquiry_type'))).toEqual(['commission']);

  await page.getByLabel('Your Name').fill('Test Visitor');
  await page.getByLabel('Email Address').fill('test@example.com');
  await page.getByLabel('Message *').fill('Test inquiry');
  const submit = page.getByRole('button', { name: 'Send Inquiry Message' });
  await submit.click();
  await expect(page.locator('#contactError')).toBeVisible();
  await expect(trigger).toHaveText(commission);
  await submit.click();
  await expect(page.locator('#contactToast')).toBeVisible();
  await expect(trigger).toHaveText(score);
  expect(requests).toHaveLength(2);
  for (const request of requests) expect(request).toMatch(/name="inquiry_type"\r\n\r\ncommission\r\n/);
});

test('supports keyboard selection, Escape, Tab and outside dismissal after enhanced navigation', async ({ page }) => {
  await page.addInitScript(() => { localStorage.setItem('analyticsConsent', 'rejected'); });
  await page.goto('/');
  await page.locator('#nav-contact').click();
  await expect(page).toHaveURL(/\/contact\/$/);
  const trigger = page.getByRole('combobox', { name: inquiryName });
  const list = page.getByRole('listbox', { name: inquiryName });
  await page.getByLabel('Email Address').focus();
  await page.keyboard.press('Tab');
  await expect(trigger).toBeFocused();
  await page.keyboard.press('Space');
  await expect(list).toBeVisible();
  await page.keyboard.press('End');
  await expect(trigger).toHaveAttribute('aria-activedescendant', await list.getByRole('option', { name: general }).getAttribute('id'));
  await page.keyboard.press('Escape');
  await expect(trigger).toBeFocused();
  await expect(list).toBeHidden();
  await expect(trigger).toHaveText(score);
  await page.keyboard.press('ArrowDown');
  await page.keyboard.press('p');
  await page.keyboard.press('Enter');
  await expect(trigger).toHaveText(performance);
  await expect(list).toBeHidden();
  await expect(trigger).toBeFocused();
  await page.keyboard.press('ArrowDown');
  await page.keyboard.press('ArrowUp');
  await page.keyboard.press('Tab');
  await expect(page.getByLabel('Message *')).toBeFocused();
  await expect(trigger).toHaveText(commission);
  await trigger.click();
  await page.getByRole('heading', { name: 'Send a Message' }).click();
  await expect(list).toBeHidden();
  await expect(trigger).toHaveText(commission);
});

for (const theme of ['light', 'dark']) {
  test(`inquiry menu fits a narrow phone at 200% text in ${theme} mode @mobile`, async ({ page }) => {
    await page.setViewportSize({ width: 320, height: 740 });
    const trigger = await openContact(page, theme);
    await page.evaluate(() => { document.documentElement.style.fontSize = '200%'; });
    await trigger.tap();
    const list = page.getByRole('listbox', { name: inquiryName });
    await expect(list).toBeVisible();
    const geometry = await list.evaluate(menu => {
      const bounds = menu.getBoundingClientRect();
      const triggerBounds = document.getElementById('contactInquiryToggle').getBoundingClientRect();
      const splitWords = [document.getElementById('contactInquiryToggle'), ...menu.children].flatMap(item => {
        const wordPattern = /[a-z]+/gi;
        const text = item.firstChild;
        const range = document.createRange();
        return Array.from(text.textContent.matchAll(wordPattern)).filter(word => {
          range.setStart(text, word.index);
          range.setEnd(text, word.index + word[0].length);
          return range.getClientRects().length > 1;
        }).map(word => word[0]);
      });
      return {
        splitWords,
        aligned: Math.abs(bounds.left - triggerBounds.left) <= 1 && Math.abs(bounds.right - triggerBounds.right) <= 1,
        fits: bounds.left >= 0 && bounds.right <= document.documentElement.clientWidth,
        scrollsHorizontally: menu.scrollWidth > menu.clientWidth,
        fontsize: parseFloat(getComputedStyle(menu).fontSize),
        light: document.body.classList.contains('light-mode'),
      };
    });
    expect(geometry).toEqual({ aligned: true, fits: true, scrollsHorizontally: false, fontsize: 24, light: theme === 'light', splitWords: [] });
    await list.getByRole('option', { name: general }).tap();
    await expect(list).toBeHidden();
    await expect(trigger).toHaveText(general);
  });
}

test.describe('unavailable JavaScript', () => {
  test.use({ javaScriptEnabled: false });
  test('keeps a labelled native inquiry control with the same form value', async ({ page }) => {
    await page.goto('/contact/');
    const select = page.getByRole('combobox', { name: inquiryName });
    await expect(select).toHaveValue('score');
    await select.selectOption({ label: general });
    const form = page.locator('#contactForm');
    expect(await form.evaluate(form => new FormData(form).getAll('inquiry_type'))).toEqual(['general']);
  });
});

for (const height of [480, 540]) {
  test(`can touch-scroll to the full last option at 320x${height} and 200% text @mobile`, async ({ page, context }) => {
    await page.setViewportSize({ width: 320, height });
    const trigger = await openContact(page, 'dark');
    await page.evaluate(() => { document.documentElement.style.fontSize = '200%'; });
    await trigger.evaluate(button => {
      const headerBottom = document.querySelector('header').getBoundingClientRect().bottom;
      window.scrollBy({ top: button.getBoundingClientRect().top - headerBottom - 24, behavior: 'instant' });
    });
    await trigger.tap();
    const menu = page.getByRole('listbox', { name: inquiryName });
    const last = menu.getByRole('option', { name: general });
    await expect(menu).toBeVisible();
    const cdp = await context.newCDPSession(page);
    const swipeMenu = async () => {
      const { x, start, end } = await menu.evaluate(list => {
        const bounds = list.getBoundingClientRect();
        return {
          x: bounds.left + bounds.width / 2,
          start: Math.min(bounds.bottom, window.innerHeight) - 12,
          end: bounds.top + 12,
        };
      });
      await cdp.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [{ x, y: start }] });
      for (let step = 1; step <= 8; step++) {
        const y = start + (end - start) * step / 8;
        await cdp.send('Input.dispatchTouchEvent', { type: 'touchMove', touchPoints: [{ x, y }] });
      }
      await cdp.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] });
    };
    for (let swipe = 0; swipe < 3; swipe++) await swipeMenu();
    await expect.poll(() => last.evaluate(option => {
      const row = option.getBoundingClientRect();
      const menu = option.parentElement.getBoundingClientRect();
      const visibleTop = Math.max(menu.top, document.querySelector('header').getBoundingClientRect().bottom);
      const visibleBottom = Math.min(menu.bottom, window.innerHeight);
      const hit = document.elementFromPoint(row.left + row.width / 2, row.top + row.height / 2);
      return row.top >= visibleTop - 1 && row.bottom <= visibleBottom + 1 && option.contains(hit);
    }), { timeout: 2500 }).toBe(true);
    // The full row is already onscreen; tapping must not depend on auto-scroll.
    const bounds = await last.boundingBox();
    await page.touchscreen.tap(bounds.x + bounds.width / 2, bounds.y + bounds.height / 2);
    await expect(menu).toBeHidden();
    await expect(trigger).toHaveText(general);
  });
}

// The trigger retains DOM focus while the keyboard moves the active option.
// Use real pointer and keyboard input, then inspect the authored outline.
const outlineStyle = control => control.evaluate(node => getComputedStyle(node).outlineStyle);
for (const input of ['mouse', 'touch']) {
  test(`keeps inquiry selection visible without ${input} outlines${input === 'touch' ? ' @mobile' : ''}`, async ({ page }) => {
    await page.setViewportSize({ width: input === 'touch' ? 390 : 1440, height: 900 });
    const trigger = await openContact(page, 'dark');
    const settledBorder = () => trigger.evaluate(async button => {
      await new Promise(requestAnimationFrame);
      await Promise.all(button.getAnimations().map(animation => animation.finished));
      return getComputedStyle(button).borderTopColor;
    });
    const restBorder = await settledBorder();
    const list = page.getByRole('listbox', { name: inquiryName });
    const selected = list.getByRole('option', { name: score, selected: true });
    const next = list.getByRole('option', { name: commission });
    const point = target => input === 'touch' ? target.tap() : target.click();

    await point(trigger);
    await expect(trigger).toHaveAttribute('aria-expanded', 'true');
    await expect(selected).toBeVisible();
    expect(await Promise.all([trigger, selected].map(outlineStyle))).toEqual(['none', 'none']);

    // Starting keyboard navigation in a pointer-opened menu reveals the active row.
    await page.keyboard.press('ArrowDown');
    await expect(trigger).toHaveAttribute('aria-activedescendant', await next.getAttribute('id'));
    expect(await outlineStyle(next)).toBe('solid');
    expect(await outlineStyle(selected)).toBe('none');

    await point(next);
    await expect(trigger).toHaveText(commission);
    await expect(trigger).toHaveAttribute('aria-expanded', 'false');
    expect(await outlineStyle(trigger)).toBe('none');
    expect(await settledBorder()).toBe(restBorder);
    await point(page.getByText(inquiryName, { exact: true }));
    await expect(trigger).toHaveAttribute('aria-expanded', 'true');
    expect(await outlineStyle(trigger)).toBe('none');
    expect(await outlineStyle(list.getByRole('option', { name: commission, selected: true }))).toBe('none');
  });
}

test('shows real Tab focus and distinguishes the active inquiry from the checked row', async ({ page }) => {
  const trigger = await openContact(page, 'dark');
  const email = page.getByLabel('Email Address');
  const message = page.getByLabel('Message *');
  const list = page.getByRole('listbox', { name: inquiryName });
  await email.click();
  await expect(email).toBeFocused();
  await page.keyboard.type('qa@example.test');
  await expect(email).toHaveValue('qa@example.test');
  await page.keyboard.press('Tab');
  await expect(trigger).toBeFocused();
  expect(await outlineStyle(trigger)).toBe('solid');
  await page.keyboard.press('Space');
  await page.keyboard.press('ArrowDown');
  const active = list.getByRole('option', { name: commission, selected: false });
  const selected = list.getByRole('option', { name: score, selected: true });
  await expect(trigger).toHaveAttribute('aria-activedescendant', await active.getAttribute('id'));
  expect(await outlineStyle(trigger)).toBe('solid');
  expect(await outlineStyle(active)).toBe('solid');
  expect(await outlineStyle(selected)).toBe('none');
  await page.keyboard.press('Escape');
  await expect(trigger).toBeFocused();
  await expect(list).toBeHidden();
  expect(await outlineStyle(trigger)).toBe('solid');
  await page.keyboard.press('Tab');
  await expect(message).toBeFocused();
  await page.keyboard.type('Test only');
  await expect(message).toHaveValue('Test only');
});

test('keeps Tab focus after clicking the blank gap under the inquiry label', async ({ page }) => {
  await page.setViewportSize({ width: 1280, height: 900 });
  const trigger = await openContact(page);
  const label = page.getByText(inquiryName, { exact: true });
  await expect(trigger).not.toBeFocused();
  const gap = await trigger.evaluate((button, labelId) => {
    const label = document.getElementById(labelId).getBoundingClientRect();
    const bounds = button.getBoundingClientRect();
    const point = { x: bounds.left + bounds.width / 2, y: (label.bottom + bounds.top) / 2 };
    if (label.bottom >= bounds.top || document.elementFromPoint(point.x, point.y) !== button.parentElement) {
      throw new Error('Expected to hit the blank gap inside the inquiry wrapper');
    }
    return point;
  }, await label.getAttribute('id'));
  await page.mouse.click(gap.x, gap.y);
  await expect(trigger).not.toBeFocused();
  // The browser keeps the sequential focus starting point near the click. Engines
  // can choose different starting points, so Tab normally rather than calling focus().
  for (let step = 0; step < 24 && !(await trigger.evaluate(button => button === document.activeElement)); step++) {
    await page.keyboard.press('Tab');
  }
  await expect(trigger).toBeFocused();
  await expect(trigger).toHaveAttribute('aria-expanded', 'false');
  expect(await outlineStyle(trigger)).toBe('solid');
});
