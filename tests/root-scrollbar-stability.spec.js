const { test, expect } = require('@playwright/test');
const http = require('node:http');
const { once } = require('node:events');

// A classic scrollbar takes its width out of the media-query width, and it
// only appears once the page is tall enough to scroll. Without a reserved
// gutter a page that starts at 768px paints the desktop header, then restyles
// it when the streamed content makes the document scroll. The root reserves
// the scrollbar from the first paint instead, so the header box never changes
// during a load.

const headerBox = async (page, path) => {
  await page.goto(path);
  await page.evaluate(() => Promise.race([document.fonts.ready, new Promise(resolve => setTimeout(resolve, 2000))]));
  return page.locator('header').boundingBox();
};

test('the root always reserves a classic scrollbar', async ({ page }) => {
  await page.goto('/watch/');
  expect(await page.evaluate(() => getComputedStyle(document.documentElement).overflowY)).toBe('scroll');
});

test('a short page and a long page agree on the header at the breakpoint', async ({ page }) => {
  await page.setViewportSize({ width: 768, height: 900 });
  await page.addInitScript(() => {
    localStorage.setItem('theme', 'dark');
    localStorage.setItem('analyticsConsent', 'rejected');
  });
  const shortPage = await headerBox(page, '/privacy/');
  const longPage = await headerBox(page, '/watch/');
  expect(shortPage).toEqual(longPage);
});

for (const width of [768, 1024]) {
  test(`a streamed page keeps the header box as it grows at ${width}px`, async ({ page, request, baseURL }) => {
    await page.setViewportSize({ width, height: 900 });
    await page.addInitScript(() => {
      localStorage.setItem('theme', 'dark');
      localStorage.setItem('analyticsConsent', 'rejected');
    });
    await page.route('https://fonts.googleapis.com/**', route => route.abort());
    await page.route('https://cdnjs.cloudflare.com/**', route => route.abort());

    const built = await request.get('/watch/');
    expect(built.ok()).toBe(true);
    const html = await built.text();
    const cut = html.indexOf('<button id="mobileMenuToggle"');
    expect(cut, 'The split point must be present in the built HTML.').toBeGreaterThan(0);
    const body = Buffer.from(html);
    const cutBytes = Buffer.byteLength(html.slice(0, cut));

    let finish;
    const rest = new Promise(resolve => { finish = resolve; });
    const server = http.createServer((_request, response) => {
      response.writeHead(200, { 'Content-Type': 'text/html; charset=utf-8', 'Content-Length': body.length });
      response.write(body.subarray(0, cutBytes));
      void rest.then(() => response.end(body.subarray(cutBytes)));
    });
    server.listen(0, '127.0.0.1');
    await once(server, 'listening');
    const origin = `http://127.0.0.1:${server.address().port}`;
    try {
      await page.route(`${origin}/**`, async intercepted => {
        const { pathname, search } = new URL(intercepted.request().url());
        if (pathname === '/watch/' && intercepted.request().isNavigationRequest()) return intercepted.continue();
        return intercepted.fulfill({ response: await intercepted.fetch({ url: new URL(pathname + search, baseURL).href }) });
      });
      await page.goto(origin + '/watch/', { waitUntil: 'commit' });
      const header = page.locator('header');
      await expect(page.locator('#ambientSoundBtn')).toBeVisible();
      // Prove the measurement is taken while the document is still streaming.
      // Layout is already complete for the received markup; WebKit holds paint
      // and animation frames until the main resource finishes, so measure the
      // header box directly instead of waiting for a frame.
      expect(await page.evaluate(() => document.readyState)).toBe('loading');
      const before = await header.boundingBox();
      expect(before).not.toBeNull();
      finish();
      await page.waitForLoadState('domcontentloaded');
      await expect(page.locator('footer')).toBeVisible();
      await page.evaluate(() => Promise.race([document.fonts.ready, new Promise(resolve => setTimeout(resolve, 2000))]));
      const after = await header.boundingBox();
      expect(after).toEqual(before);
    } finally {
      finish();
      await new Promise(resolve => {
        server.close(resolve);
        server.closeAllConnections();
      });
    }
  });
}
