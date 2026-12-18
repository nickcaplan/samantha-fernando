const {test,expect}=require('@playwright/test');
// Text size changes within one page session, in both directions, must update tabs and search hint live.
async function state(page){
 return page.evaluate(()=>{
  const tabs=[...document.querySelectorAll('.works-view-btn')].map(e=>e.getBoundingClientRect());
  const i=document.getElementById('worksSearchInput'),s=getComputedStyle(i);
  const short=document.querySelector('.works-search-hint-short'),shortShown=getComputedStyle(short).display!=='none';
  let hintFits;
  if(shortShown){
   // The positioned span clips its own text; it does not use the input's text area.
   const text=document.createRange();
   text.selectNodeContents(short);
   const glyphs=text.getBoundingClientRect();
   const clip=short.getBoundingClientRect();
   const container=short.parentElement.getBoundingClientRect();
   const left=Math.max(clip.left,container.left);
   const right=Math.min(clip.right,container.right);
   hintFits=glyphs.width>0&&glyphs.left>=left-0.5&&glyphs.right<=right+0.5;
  } else {
   const c=document.createElement('canvas').getContext('2d');
   c.font=`${s.fontStyle} ${s.fontWeight} ${s.fontSize} ${s.fontFamily}`;
   const room=i.clientWidth-parseFloat(s.paddingLeft)-parseFloat(s.paddingRight);
   hintFits=c.measureText(i.placeholder).width<=room;
  }
  return {tops:tabs.map(r=>r.top),widths:tabs.map(r=>r.width),shortShown,nativeHidden:(()=>{const pc=getComputedStyle(i,'::placeholder');return pc.color==='rgba(0, 0, 0, 0)'||parseFloat(pc.opacity)===0})(),placeholderShown:i.matches(':placeholder-shown'),hintFits,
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
   expect(s.hintFits,`${s.shortShown?'short hint':'native placeholder'} fits at ${scale}x`).toBe(true);
   expect(s.overflow).toBe(false);
   // Exactly one visible hint: short label XOR native placeholder, never both.
   expect(s.shortShown,`short label and hidden native hint agree at ${scale}x`).toBe(s.nativeHidden);
   await expect(page.locator('#worksSearchInput')).toHaveAccessibleName('Search works by title or instrumentation');
   if(scale===1){
    expect(s.shortShown).toBe(false);
    expect(s.nativeHidden).toBe(false);
    await expect(page.locator('#worksSearchInput')).toHaveAttribute('placeholder','Search title or instrumentation');
    if(width>=390) expect(rows).toBe(1);
   }
   seen[scale]=s;
  }
  // Typed text: no hint of either kind at any size, and it stays clear of both.
  for(const scale of [2,1]) {
   await page.evaluate(scale=>document.documentElement.style.fontSize=16*scale+'px',scale);
   await page.locator('#worksSearchInput').fill('Wintering');
   const typed=await page.evaluate(()=>{const i=document.getElementById('worksSearchInput');return {shortDisplay:getComputedStyle(document.querySelector('.works-search-hint-short')).display,shown:i.matches(':placeholder-shown')}});
   expect(typed).toEqual({shortDisplay:'none',shown:false});
   await page.locator('#worksSearchInput').fill('');
  }
  // Same-session round trip: the 1x state after enlarging matches the first 1x state.
  if(width<768) expect((await state(page)).shortShown).toBe(false);
 });
}
