const {test,expect} = require('@playwright/test');
const fs = require('node:fs/promises');
const path = require('node:path');

for (const theme of ['light','dark']) for (const width of [390,1440]) for (const route of ['/','/works/','/listen/','/watch/']) {
 test(`late fonts keep painted content stable ${route} ${width} ${theme}`,async({page,browserName},testInfo)=>{
  test.skip(browserName!=='chromium','Layout Instability API is Chromium-only; other engines keep the general layout suite.');
  await page.setViewportSize({width,height:900});
  await page.addInitScript(t=>{
   localStorage.setItem('theme',t); localStorage.setItem('analyticsConsent','rejected');
   window.loadShifts=[];
   const rect = ({x,y,width,height}) => ({x,y,width,height});
   new PerformanceObserver(list=>{
    for (const entry of list.getEntries()) {
     if (entry.hadRecentInput) continue;
     window.loadShifts.push({
      value:entry.value, startTime:entry.startTime,
      sources:entry.sources.map(({node,previousRect,currentRect})=>{
       const element = node instanceof Element ? node : node?.parentElement;
       return {
        node:node?.nodeName ?? null,
        element:element?.localName ?? null,
        id:element?.id || null,
        classes:element?.getAttribute('class') || null,
        previous:rect(previousRect), current:rect(currentRect),
       };
      }),
     });
    }
   }).observe({type:'layout-shift',buffered:true});
  },theme);
  // A real font with different metrics from the fallback is released only after
  // first paint. The production URL selects optional vs swap: no source-text
  // assertion or fabricated LayoutShift entries can make this test pass.
  await page.route('https://fonts.googleapis.com/**',async request=>{
   const policy=new URL(request.request().url()).searchParams.get('display');
   await request.fulfill({contentType:'text/css',body:`@font-face {font-family: Inter; font-style: normal; font-weight: 100 900; font-display: ${policy}; src: url(https://fonts.gstatic.com/test-inter.ttf) format('truetype');}`});
  });
  let releaseFont; const fontGate=new Promise(resolve=>releaseFont=resolve);
  let requestedFont; const fontRequested=new Promise(resolve=>requestedFont=resolve);
  await page.route('https://fonts.gstatic.com/test-inter.ttf',async request=>{
   requestedFont(); await fontGate;
   await request.fulfill({path:path.join(__dirname,'fixtures/inter/Inter-Regular.ttf'),contentType:'font/ttf',headers:{'Access-Control-Allow-Origin':'*'}});
  });
  try {
   await page.goto(route,{waitUntil:'domcontentloaded'});
   await fontRequested;
   await page.waitForFunction(()=>{
    const paint=performance.getEntriesByName('first-contentful-paint')[0];
    return paint && performance.now()-paint.startTime>250;
   });
   expect(await page.locator('main').isVisible()).toBe(true);
   const fontRelease = await page.evaluate(()=>{
    const fixture = [...document.fonts].find(face=>face.family === 'Inter');
    fixture?.loaded.then(()=>{window.fixtureLoadedAt=performance.now();},()=>{});
    return performance.now();
   });
   releaseFont();
   await page.evaluate(()=>document.fonts.ready);
   expect(await page.evaluate(()=>document.fonts.check('16px Inter'))).toBe(true);
   // Give the buffered observer two rendering opportunities to deliver entries.
   await page.evaluate(()=>new Promise(resolve=>requestAnimationFrame(()=>requestAnimationFrame(resolve))));
   const totalShift = await page.evaluate(()=>window.loadShifts.reduce((sum,{value})=>sum+value,0));
   const limit = 0.00001;
   let message;
   if (!(totalShift < limit)) {
    // Keep the whole load in scope. Report when and where it moved rather
    // than attributing every shift to Inter or dropping pre-release entries.
    const evidence = await page.evaluate(fontRelease=>({
     firstContentfulPaint:performance.getEntriesByName('first-contentful-paint')[0]?.startTime,
     domContentLoaded:performance.getEntriesByType('navigation')[0]?.domContentLoadedEventEnd,
     fontRelease,
     fixtureLoadedAt:window.fixtureLoadedAt,
     shifts:window.loadShifts,
    }), fontRelease);
    await fs.writeFile(testInfo.outputPath('load-shift-attribution.json'),
     JSON.stringify({route,width,theme,totalShift,...evidence},null,2));
    const {shifts,...timings} = evidence;
    message = `Load shift timings (ms) and first entries: ${JSON.stringify({...timings, shifts:shifts.slice(0,3)})}`;
   }
   expect(totalShift,message).toBeLessThan(limit);
  } finally {releaseFont();}
 });
}
