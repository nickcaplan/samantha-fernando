const { test, expect } = require('@playwright/test');

// A preview build is for review, not measurement: on a preview host the consent
// prompt never appears, nothing is stored and Google Analytics is never loaded.
// The live site keeps its prompt. The preview hostname is proxied onto the local
// server so the real host check runs in the page.
const previewHost = 'preview-test.samantha-fernando.pages.dev';

const proxyPreview = async page => {
  await page.route(`https://${previewHost}/**`, async route => {
    const url = new URL(route.request().url());
    try {
      const response = await route.fetch({ url: `http://127.0.0.1:8010${url.pathname}${url.search}` });
      await route.fulfill({ response });
    } catch {
      // The page moved on or cancelled the request while it was being proxied,
      // so there is no response left to hand back.
      await route.abort().catch(() => {});
    }
  });
};

const analyticsRequests = async page => {
  const requests = [];
  await page.route(/(googletagmanager|google-analytics|analytics\.google)\.com/, route => {
    requests.push(route.request().url());
    return route.fulfill({ contentType: 'application/javascript', body: '' });
  });
  return requests;
};

test('a preview host never asks for consent and never loads analytics', async ({ page }) => {
  const requests = await analyticsRequests(page);
  await proxyPreview(page);
  await page.goto(`https://${previewHost}/`);
  expect(await page.evaluate(() => document.documentElement.dataset.previewHost)).toBe('true');
  await expect(page.locator('#cookieConsentBanner')).toBeHidden();
  expect(await page.evaluate(() => localStorage.getItem('analyticsConsent'))).toBeNull();
  expect(await page.evaluate(() => 'gtag' in window)).toBe(false);
  expect(requests).toEqual([]);
});

test('a saved Accept on a preview host still loads nothing, and the Cookie preferences control is hidden', async ({ page }) => {
  const requests = await analyticsRequests(page);
  await page.addInitScript(() => localStorage.setItem('analyticsConsent', 'accepted'));
  await proxyPreview(page);
  await page.goto(`https://${previewHost}/privacy/`);
  await expect(page.locator('#cookieConsentBanner')).toBeHidden();
  await expect(page.locator('#manageAnalyticsCookies')).toBeHidden();
  // The whole Cookie settings block goes: heading, instructions, control and fallback.
  await expect(page.locator('#cookie-settings')).toBeHidden();
  // The privacy copy that points at the control goes with it: innerText, so
  // hidden copy is measured by what a reader can see.
  expect(await page.locator('#tab-privacy').innerText()).not.toContain('Cookie preferences');
  expect(await page.evaluate(() => 'gtag' in window)).toBe(false);
  expect(requests).toEqual([]);
});

test('the live site still asks, and keeps the copy that points at the control', async ({ page }) => {
  const requests = await analyticsRequests(page);
  await page.goto('/privacy/');
  expect(await page.evaluate(() => document.documentElement.dataset.previewHost)).toBeUndefined();
  await expect(page.locator('#cookieConsentBanner')).toBeVisible();
  await expect(page.getByRole('button', { name: 'Accept', exact: true })).toBeVisible();
  await expect(page.locator('#manageAnalyticsCookies')).toBeVisible();
  await expect(page.locator('#cookie-settings')).toBeVisible();
  expect(await page.locator('#tab-privacy').innerText()).toContain('Cookie preferences');
  expect(requests).toEqual([]);
});
