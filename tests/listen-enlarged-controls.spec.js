const {test,expect}=require('@playwright/test');
for(const width of [320,390,768,1440]) for(const theme of ['light','dark']) {
 test(`Listen view tabs and search hint hold at enlarged text ${width}px ${theme}${width<768?' @mobile':''}`,async({page})=>{
  await page.setViewportSize({width,height:1000});
  await page.addInitScript(t=>localStorage.setItem('theme',t),theme);
  await page.goto('/listen/');
  await page.getByRole('button',{name:'Reject',exact:true}).click();
  await page.evaluate(()=>document.fonts.ready);
  for(const scale of [1,2]) {
   await page.evaluate(scale=>document.documentElement.style.fontSize=16*scale+'px',scale);
   const tabs=page.locator('.works-view-btn');
   await expect(tabs).toHaveCount(3);
   const boxes=await tabs.evaluateAll(es=>es.map(e=>{const r=e.getBoundingClientRect();return {top:Math.round(r.top),w:Math.round(r.width)}}));
   const rows=[...new Set(boxes.map(b=>b.top))].length;
   // Either one row or one tab per row. Never a 2+1 split.
   expect([1,3]).toContain(rows);
   if(scale===2) expect(new Set(boxes.map(b=>b.w)).size).toBe(1);
   const hint=await page.locator('#worksSearchInput').evaluate(i=>{
    const s=getComputedStyle(i),c=document.createElement('canvas').getContext('2d');
    c.font=`${s.fontStyle} ${s.fontWeight} ${s.fontSize} ${s.fontFamily}`;
    return {need:c.measureText(i.placeholder).width,room:i.clientWidth-parseFloat(s.paddingLeft)-parseFloat(s.paddingRight)};
   });
   expect(hint.need).toBeLessThanOrEqual(hint.room);
   await expect(page.locator('#worksSearchInput')).toHaveAccessibleName('Search works by title or instrumentation');
   if(scale===1) await expect(page.locator('#worksSearchInput')).toHaveAttribute('placeholder','Search title or instrumentation');
   expect(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth)).toBe(true);
  }
 });
}
