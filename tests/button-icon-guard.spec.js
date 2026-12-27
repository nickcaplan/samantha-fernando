// Guards Nick's button-icon rules (27 Dec 2026, "B across the board"):
//  1. no icon sits to the left of its label;
//  2. on a button/CTA the icon sits immediately after the words with a normal
//     small gap, and label + icon are centred together as one group;
//  3. the icon stays on the label's line and carries the label's visual weight.
// Plain text links, list rows/cards with a far-edge arrow and cookie banners are
// out of scope; brand links and icon-only controls are skipped.
const { test, expect } = require('@playwright/test');

const PAGES = (process.env.SITE_URLS || '/,/listen/,/works/,/biography/,/contact/').split(',').filter(Boolean);
const WIDTHS = (process.env.SITE_WIDTHS || '390,1440').split(',').map(Number);
// The hero pills are full-width rows whose arrow sits at the far edge, which
// Nick's rule exempts, as are the filter-menu options.
const ALLOW = (process.env.SITE_ALLOW || 'Listen,Explore works,Get in touch,Instrumentation: All,Solo & Chamber,Large Ensemble,Vocal & Choral,Opera & Stage,Orchestral').split(',').filter(Boolean);
const GLYPHS = '→←↑↓↗↘›‹»«✓✔⌄⌃';
const MAX_GAP = Number(process.env.SITE_MAX_ICON_GAP || 16);   // px, "normal small gap"
const MAX_OFFSET = Number(process.env.SITE_MAX_GROUP_OFFSET || 2); // px, group vs button centre

const scan = ({ glyphs, maxGap, maxOffset }) => {
  const findings = [];
  for (const el of document.querySelectorAll('a, button, [role=button], summary')) {
    const box = el.getBoundingClientRect();
    if (box.width < 30 || box.height < 16) continue;
    const cs = getComputedStyle(el);
    if (cs.visibility === 'hidden' || cs.display === 'none' || parseFloat(cs.opacity) === 0) continue;
    const cls = String(el.className || '') + ' ' + String(el.parentElement?.className || '');
    if (/brand|wordmark|logo|cookie|consent/i.test(cls)) continue;
    const label = [], glyphParts = [];
    const walk = document.createTreeWalker(el, NodeFilter.SHOW_TEXT);
    let node;
    while ((node = walk.nextNode())) {
      const text = node.textContent.trim();
      if (!text) continue;
      if (node.parentElement?.closest('.visually-hidden,.sr-only,[hidden]')) continue;
      const range = document.createRange();
      range.selectNodeContents(node);
      const rect = range.getBoundingClientRect();
      if (!rect.width && !rect.height) continue;
      const isGlyph = text.length <= 2 && [...text].every(ch => glyphs.includes(ch));
      (isGlyph ? glyphParts : label).push({ l: rect.left, r: rect.right, t: rect.top, b: rect.bottom });
    }
    if (!label.length) continue;
    const svgs = [...el.querySelectorAll('svg, img')].map(i => i.getBoundingClientRect()).filter(r => r.width > 3);
    const iconFonts = [...el.querySelectorAll('i, span, em, [class*="icon"], [class*="arrow"]')]
      .filter(i => /(^|\s)(fa|fas|far|fab|material-icons|glyphicon|icon-)/i.test(String(i.className || ''))
        || /awesome|Material Icons|icomoon|Glyphicons/i.test(getComputedStyle(i).fontFamily))
      .map(i => i.getBoundingClientRect()).filter(r => r.width > 2 && r.height > 2);
    const pseudoIcon = (which) => {
      const c = getComputedStyle(el, which);
      const content = c.content;
      const has = content && content !== 'none' && content !== 'normal' && content !== '""' && content !== "''";
      if (!has) return null;
      const w = parseFloat(c.width) || 0, h = parseFloat(c.height) || 0;
      const bg = c.backgroundImage && c.backgroundImage !== 'none';
      const iconFont = /awesome|material icons|icomoon|glyphicons|lucide|feather/i.test(c.fontFamily || '');
      const glyph = [...String(content).replace(/^["']|["']$/g, '')].length <= 2;
      return (w > 2 || h > 2 || bg || iconFont || glyph) ? { content, w, h, bg, iconFont, glyph } : null;
    };
    const pseudoBefore = pseudoIcon('::before');
    const pseudoAfter = pseudoIcon('::after');
    const iconRects = svgs.concat(iconFonts).sort((a, b) => a.left - b.left);
    const labelBox = { l: Math.min(...label.map(x => x.l)), r: Math.max(...label.map(x => x.r)), t: Math.min(...label.map(x => x.t)), b: Math.max(...label.map(x => x.b)) };
    const text = (el.innerText || el.getAttribute('aria-label') || '').replace(/\s+/g, ' ').trim().slice(0, 50);
    const push = (rule, detail) => findings.push({ text, cls: String(el.className || '').slice(0, 40), rule, detail });

    if (iconRects.length) {
      const first = iconRects[0], last = iconRects[iconRects.length - 1];
      if (first.right <= labelBox.l + 2) { push('left icon', 'icon sits left of the label'); continue; }
      if (last.left >= labelBox.r - 2) {
        const gap = last.left - labelBox.r;
        if (gap > maxGap) push('icon detached', `gap ${gap.toFixed(1)}px exceeds ${maxGap}px`);
        const groupCentre = (labelBox.l + last.right) / 2, buttonCentre = box.left + box.width / 2;
        if (Math.abs(groupCentre - buttonCentre) > maxOffset) push('group not centred', `label+icon centre ${(groupCentre - buttonCentre).toFixed(1)}px off button centre`);
        if (last.top > labelBox.b - 2) push('icon wrapped', 'icon is not on the label line');
        if (parseFloat(getComputedStyle(el).opacity) >= 0.95) {
          const iconEl = [...el.querySelectorAll('svg, img, i, span, em')].find(i => { const r = i.getBoundingClientRect(); return Math.abs(r.left - first.left) < 2 && r.width > 3; });
          if (iconEl) { let o = 1, n = iconEl; for (let i = 0; i < 5 && n; i++, n = n.parentElement) o *= parseFloat(getComputedStyle(n).opacity) || 1; if (o < 0.9) push('faint icon', `icon opacity ${o.toFixed(2)}`); }
        }
      }
    } else if (glyphParts.length) {
      const g = glyphParts[0];
      if (g.r <= labelBox.l + 2) push('left icon', 'glyph sits left of the label');
      else if (g.l >= labelBox.r - 2) {
        const gap = g.l - labelBox.r;
        if (gap > maxGap) push('icon detached', `gap ${gap.toFixed(1)}px exceeds ${maxGap}px`);
      }
    } else if (pseudoBefore) {
      const pad = parseFloat(cs.paddingLeft) || 0;
      if (labelBox.l > box.left + pad + 4) push('left icon', 'pseudo-element ::before icon sits left of the label');
    } else if (pseudoAfter) {
      // A ::after icon is drawn at the far end of the control, past the label.
      const pad = parseFloat(cs.paddingRight) || 0;
      const iconRight = box.right - pad;
      const gap = iconRight - labelBox.r;
      if (gap > maxGap) push('icon detached', `::after icon gap ${gap.toFixed(1)}px exceeds ${maxGap}px`);
    }
  }
  return findings;
};

test('buttons keep their icon after the words, tight and centred with the label', async ({ page }) => {
  expect(PAGES.length, 'Set SITE_URLS to the pages this site must guard').toBeGreaterThan(0);
  for (const width of WIDTHS) {
    await page.setViewportSize({ width, height: 900 });
    for (const url of PAGES) {
      await page.goto(url, { waitUntil: 'load' });
      await page.evaluate(() => document.fonts?.ready);
      const found = (await page.evaluate(scan, { glyphs: GLYPHS, maxGap: MAX_GAP, maxOffset: MAX_OFFSET }))
        .filter(item => !ALLOW.some(allowed => item.text.startsWith(allowed)));
      expect(found, `${url} at ${width}px breaks the button icon rule`).toEqual([]);
    }
  }
});
