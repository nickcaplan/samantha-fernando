const {test,expect} = require('@playwright/test');
const http = require('node:http');
const {once} = require('node:events');

const cases = [
 {
  route:'/works/', theme:'dark',
  // Finish the opening tag, but stop before the first category label.
  boundary:/<span class="[^"\n]*rounded-full bg-neutral-800 text-neutral-300 text-\[10px\] font-mono">(?=[^<]+<\/span>)/,
  splitAfter:true,
  target:'#worksContainer .glass-panel:first-child span.rounded-full',
  pending:async (page, target)=>expect(target).toHaveText(''),
  complete:async (page, target)=>expect(target).toHaveText(/\S/),
  dimensions:['x','y','height'],
 },
 {
  route:'/watch/', theme:'light',
  // The last control has yet to arrive, but the first two have painted.
  boundary:/<button id="mobileMenuToggle"/,
  splitAfter:false,
  target:'.site-header-controls',
  pending:async page=>expect(page.locator('#mobileMenuToggle')).toHaveCount(0),
  complete:async page=>expect(page.locator('#mobileMenuToggle')).toBeVisible(),
  dimensions:['x','y','width','height'],
 },
];

for (const {route,theme,boundary,splitAfter,target,pending,complete,dimensions} of cases) {
 test(`streamed ${route} keeps early mobile content in place`,async ({page,request,baseURL,browserName})=>{
  test.skip(browserName !== 'chromium','Tests a Chromium incremental paint before the document ends.');
  await page.setViewportSize({width:390,height:900});
  await page.addInitScript(theme=>{
   localStorage.setItem('theme',theme);
   localStorage.setItem('analyticsConsent','rejected');
  },theme);
  // These cases isolate parsing from font delivery. The separate late-font
  // suite continues to exercise a real, delayed webfont.
  await page.route('https://fonts.googleapis.com/**',r=>r.abort());
  await page.route('https://cdnjs.cloudflare.com/**',r=>r.abort());

  const built = await request.get(route);
  expect(built.ok()).toBe(true);
  const html = await built.text();
  const match = html.match(boundary);
  expect(match, 'The split point must be present in the built HTML.').not.toBeNull();
  const split = match.index + (splitAfter ? match[0].length : 0);
  let finish;
  const rest = new Promise(resolve=>{finish=resolve;});
  const server = http.createServer((_req,res)=>{
   res.writeHead(200,{'Content-Type':'text/html; charset=utf-8','Content-Length':Buffer.byteLength(html)});
   res.write(html.slice(0,split));
   void rest.then(()=>res.end(html.slice(split)));
  });
  server.listen(0,'127.0.0.1');
  await once(server,'listening');
  const origin = `http://127.0.0.1:${server.address().port}`;
  try {
   // Only the navigation is streamed. Assets still come from the normal
   // built site, with their unmodified contents and paths.
   await page.route(`${origin}/**`,async intercepted=>{
    const {pathname,search} = new URL(intercepted.request().url());
    if (pathname === route && intercepted.request().isNavigationRequest()) return intercepted.continue();
    const response = await intercepted.fetch({url:new URL(pathname + search,baseURL).href});
    await intercepted.fulfill({response});
   });
   await page.goto(origin + route,{waitUntil:'commit'});
   const affected = page.locator(target).first();
   await expect(affected).toBeVisible();
   await pending(page,affected);
   await page.waitForFunction(()=>performance.getEntriesByName('first-contentful-paint').length > 0);
   const before = await affected.boundingBox();
   finish();
   await page.waitForLoadState('domcontentloaded');
   await complete(page,affected);
   const after = await affected.boundingBox();
   for (const dimension of dimensions) expect(after[dimension],`${target} ${dimension} must not move`).toBe(before[dimension]);
  } finally {
   finish();
   await new Promise(resolve=>{
    server.close(resolve);
    server.closeAllConnections();
   });
  }
 });
}
