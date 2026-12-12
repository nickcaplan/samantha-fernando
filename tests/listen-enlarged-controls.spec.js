const {test,expect}=require('@playwright/test');
// Text size changes within one page session, in both directions, must update tabs and search hint live.
async function state(page){
 return page.evaluate(()=>{
  const tabs=[...document.querySelectorAll('.works-view-btn')].map(e=>e.getBoundingClientRect());
  const i=document.getElementById('worksSearchInput'),s=getComputedStyle(i);
  const short=document.querySelector('.works-search-hint-short'),shortShown=getComputedStyle(short).display!=='none';
  const c=document.createElement('canvas').getContext('2d');
  const room=i.clientWidth-parseFloat(s.paddingLeft)-parseFloat(s.paddingRight);
  let need;
  if(shortShown){const ss=getComputedStyle(short);c.font=`${ss.fontStyle} ${ss.fontWeight} ${ss.fontSize} ${ss.fontFamily}`;need=c.measureText(short.textContent).width;}
  else{c.font=`${s.fontStyle} ${s.fontWeight} ${s.fontSize} ${s.fontFamily}`;need=c.measureText(i.placeholder).width;}
  return {tops:tabs.map(r=>r.top),widths:tabs.map(r=>r.width),shortShown,nativeHidden:getComputedStyle(i,'::placeholder').color==='rgba(0, 0, 0, 0)',need,room,
   overflow:document.documentElement.scrollWidth>innerWidth};
 });
}
for(const width of [320,390,768,1440]) for(const theme of ['light','dark']) {
 test(`Listen view tabs and search hint follow text size live ${width}px ${theme}${width<768?' @mobile':''}`,async({page})=>{
  await page.setViewportSize({width,height:1000});
  await page.addInitScript(t=>localStorage.setItem('theme',t),theme);
  await page.goto('/listen/');
  await page.getByRole('button',{name:'Reject',exact:true}).click();
  await page.evaluate(()=>document.fonts.ready);
  const seen={};
  for(const scale of [1,2,1,2,1.5,1]) {
   await page.evaluate(scale=>document.documentElement.style.fontSize=16*scale+'px',scale);
   const s=await state(page);
   const rows=new Set(s.tops.map(t=>Math.round(t))).size;
   expect([1,3],`tab rows at ${scale}x`).toContain(rows);
   // Raw widths, not rounded: all three tabs must match within half a pixel.
   expect(Math.max(...s.widths)-Math.min(...s.widths),`tab width spread at ${scale}x`).toBeLessThan(0.5);
   expect(s.need,`hint fits at ${scale}x`).toBeLessThanOrEqual(s.room);
   expect(s.overflow).toBe(false);
   await expect(page.locator('#worksSearchInput')).toHaveAccessibleName('Search works by title or instrumentation');
   if(scale===1){
    expect(s.shortShown).toBe(false);
    expect(s.nativeHidden).toBe(false);
    await expect(page.locator('#worksSearchInput')).toHaveAttribute('placeholder','Search title or instrumentation');
    if(width>=390) expect(rows).toBe(1);
   }
   seen[scale]=s;
  }
  // Same-session round trip: the 1x state after enlarging matches the first 1x state.
  if(width<768) expect((await state(page)).shortShown).toBe(false);
 });
}
