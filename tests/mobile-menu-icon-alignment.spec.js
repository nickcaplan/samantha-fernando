const {test,expect}=require('@playwright/test');

// Nick, 27 Dec 2026: "Icons are not aligned on mobile menu" - Spotify and
// SoundCloud started at different x positions and the marks were different
// widths, so neither the icons nor the labels lined up in the two columns.
// The follow list is a two-column grid with a fixed mark lane; this test holds
// that shape at phone widths and with enlarged text.

const COLUMNS=2;

async function measure(page){
  return page.locator('#mobileMenu .mobile-menu-follow a').evaluateAll(links=>links.filter(a=>a.offsetParent!==null).map(a=>{
    const mark=a.querySelector('svg,i');
    const label=a.querySelector('span')||a;
    const m=mark.getBoundingClientRect();
    const l=label.getBoundingClientRect();
    const r=a.getBoundingClientRect();
    return {name:a.textContent.trim(),iconLeft:m.left,iconRight:m.right,iconWidth:m.width,labelLeft:l.left,rowLeft:r.left,rowRight:r.right,rowTop:r.top};
  }));
}

const near=(a,b)=>Math.abs(a-b)<=1;

function expectAligned(rows){
  expect(rows.length).toBe(4);
  // Every mark occupies the same lane, whatever the glyph inside it.
  const widths=new Set(rows.map(r=>Math.round(r.iconWidth)));
  expect(widths.size,`mark widths differ: ${[...widths].join(', ')}`).toBe(1);
  // Rows that hold two items must start their second item at the same x, so
  // the right-hand column reads as a column and not as a ragged stack.
  const byRow=new Map();
  for(const r of rows){const k=Math.round(r.rowTop);if(!byRow.has(k))byRow.set(k,[]);byRow.get(k).push(r);}
  const twoItemRows=[...byRow.values()].filter(r=>r.length===2);
  if(twoItemRows.length>1){
    const secondLefts=twoItemRows.map(r=>Math.round(r[1].rowLeft));
    expect(new Set(secondLefts).size,`second column starts at ${secondLefts.join(', ')}`).toBe(1);
  }
  // Items that share a column start at the same x for mark and for label.
  const byColumn=new Map();
  for(const r of rows){const k=Math.round(r.rowLeft);if(!byColumn.has(k))byColumn.set(k,[]);byColumn.get(k).push(r);}
  for(const [left,column] of byColumn){
    const iconLeft=column[0].iconLeft, labelLeft=column[0].labelLeft;
    for(const r of column){
      expect(near(r.iconLeft,iconLeft),`${r.name}: icon starts at ${r.iconLeft}, ${column[0].name} at ${iconLeft}`).toBe(true);
      expect(near(r.labelLeft,labelLeft),`${r.name}: label starts at ${r.labelLeft}, ${column[0].name} at ${labelLeft}`).toBe(true);
      expect(r.iconRight<=r.labelLeft+1,`${r.name}: mark overlaps its label`).toBe(true);
    }
  }
}

for(const width of [320,360,390,430])test(`mobile menu marks and labels line up in both columns at ${width} @mobile`,async({page})=>{
  await page.setViewportSize({width,height:844});
  await page.goto('/');
  const reject=page.getByRole('button',{name:'Reject',exact:true});
  if(await reject.count())await reject.click();
  await page.locator('#mobileMenuToggle').click();
  await expect(page.locator('#mobileMenu')).toBeVisible();
  expectAligned(await measure(page));
});

test('mobile menu marks and labels line up with enlarged text @mobile',async({page})=>{
  await page.setViewportSize({width:390,height:844});
  await page.goto('/');
  const reject=page.getByRole('button',{name:'Reject',exact:true});
  if(await reject.count())await reject.click();
  await page.evaluate(()=>{document.documentElement.style.fontSize='32px'});
  await page.locator('#mobileMenuToggle').click();
  await expect(page.locator('#mobileMenu')).toBeVisible();
  expectAligned(await measure(page));
});
