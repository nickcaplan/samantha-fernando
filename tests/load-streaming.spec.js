const {test,expect} = require('@playwright/test');
const http = require('node:http');
const {once} = require('node:events');

const cases = [
 {
  route:'/listen/', theme:'dark', widths:[{width:390},{width:1440}],
  // Finish the section heading, but stop before the filter toolbar and the
  // catalogue cards that follow it.
  boundary:/<div class="works-filter-groups">/,
  splitAfter:false,
  target:'#worksHeading',
  pending:async page=>expect(page.locator('#worksContainer .glass-panel')).toHaveCount(0),
  complete:async page=>expect(page.locator('#worksContainer .glass-panel').first()).toBeVisible(),
  earlierControls:['header','.site-header-controls'],
 },
 {
  route:'/', theme:'light', widths:[{width:390},{width:1440}],
  // Finish the hero, but stop before the performances sections that follow it.
  boundary:/<section id="performances"/,
  splitAfter:false,
  target:'#tab-home h1',
  pending:async page=>expect(page.locator('#performances-title')).toHaveCount(0),
  complete:async page=>expect(page.locator('#performances-title')).toBeVisible(),
  earlierControls:['header','.site-header-controls'],
 },
 {
  route:'/works/', theme:'dark', widths:[{width:390},{width:1440}],
  // Finish the opening tag, but stop before the first category label.
  boundary:/<span class="[^"\n]*rounded-full bg-neutral-800 text-neutral-300 text-\[10px\] font-mono"(?: data-category-label="[^"]*")?>(?=[^<]+<\/span>|<span>)/,
  splitAfter:true,
  target:'#worksContainer .glass-panel:first-child span.rounded-full',
  pending:async (page, target)=>expect(target).toHaveText(''),
  complete:async (page, target)=>expect(target).toHaveText(/\S/),
 },
 {
  route:'/watch/', theme:'light', widths:[
   {width:320}, {width:390}, {width:541}, {width:541,scale:2},
   {width:640}, {width:768}, {width:768,scale:2},
   {width:900,height:280}, {width:1023}, {width:1023,scale:2}, {width:1024},
  ],
  // The last control has yet to arrive, but the first two have painted.
  boundary:/<button id="mobileMenuToggle"/,
  splitAfter:false,
  target:'.site-header-controls',
  pending:async page=>expect(page.locator('#mobileMenuToggle')).toHaveCount(0),
  complete:async (page, _target, width)=>{
   const button = page.locator('#mobileMenuToggle');
   if (width < 1024) await expect(button).toBeVisible();
   else await expect(button).toBeHidden();
  },
  earlierControls:['#themeToggleBtn','#ambientSoundBtn'],
 },
];

for (const {route,theme,boundary,splitAfter,target,pending,complete,widths,earlierControls=[]} of cases) {
 for (const {width,height=900,scale=1} of widths) {
 test(`streamed ${route} keeps early content in place at ${width}x${height} ${scale*100}%`,async ({page,request,baseURL,browserName})=>{
  test.skip(browserName !== 'chromium','Tests a Chromium incremental paint before the document ends.');
  await page.setViewportSize({width,height});
  await page.addInitScript(({theme,scale})=>{
   localStorage.setItem('theme',theme);
   localStorage.setItem('analyticsConsent','rejected');
   if (scale !== 1) {
    const size = ()=>{document.documentElement.style.fontSize = `${scale*100}%`;};
    if (document.documentElement) size();
    else new MutationObserver((_records, observer)=>{
     if (document.documentElement) { size(); observer.disconnect(); }
    }).observe(document,{childList:true});
   }
  },{theme,scale});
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
   const subjects = [target,...earlierControls];
   const bounds = ()=>Promise.all(subjects.map(selector=>page.locator(selector).first().boundingBox()));
   const before = await bounds();
   finish();
   await page.waitForLoadState('domcontentloaded');
   await complete(page,affected,width);
   const after = await bounds();
   for (const [i, selector] of subjects.entries()) {
    expect(before[i],`${selector} must have a painted box before the remainder`).not.toBeNull();
    expect(after[i],`${selector} box must not move or resize`).toEqual(before[i]);
   }
  } finally {
   finish();
   await new Promise(resolve=>{
    server.close(resolve);
    server.closeAllConnections();
   });
  }
 });
 }
}
