const {test, expect} = require('@playwright/test');

// Nick's rule, 27 December 2026: a button's icon always sits to the right of
// its label, and arrows are drawn rather than typed. This guard fails if a
// labelled control shows an icon before its first word, or ends in a text
// arrow glyph instead of an SVG.
const ROUTES = ['/', '/listen/', '/works/', '/biography/', '/contact/'];
const CONTROL = 'button, a[class*="button"], a[class*="cta"], a[class*="action"], .hero-actions a, [class*="pill"]';
const GLYPH = /[→←›‹➜➔»«⇒⇐]/;

test('button icons sit to the right of their label', async ({page}) => {
  for (const route of ROUTES) {
    await page.goto(route);
    const offenders = await page.evaluate(({selector, glyphSource}) => {
      const glyph = new RegExp(glyphSource);
      const found = [];
      for (const el of document.querySelectorAll(selector)) {
        // Menu options are list rows, which Nick's rule already exempts: a
        // leading tick there marks the selected item, not a button icon.
        if (el.getAttribute('role') === 'option') continue;
        const label = (el.textContent || '').replace(/\s+/g, ' ').trim();
        if (!label) continue; // icon-only control: no label for an icon to sit left of
        const walker = document.createTreeWalker(el, NodeFilter.SHOW_ELEMENT | NodeFilter.SHOW_TEXT);
        let seenText = false;
        while (walker.nextNode()) {
          const node = walker.currentNode;
          if (node.nodeType === Node.TEXT_NODE) {
            if (node.textContent.trim()) seenText = true;
          } else if (!seenText && /^(SVG|IMG|I)$/.test(node.tagName)) {
            found.push({label, reason: `icon ${node.tagName.toLowerCase()} before the label`});
          }
        }
        if (glyph.test(label)) found.push({label, reason: 'text arrow glyph instead of a drawn arrow'});
      }
      return found;
    }, {selector: CONTROL, glyphSource: GLYPH.source});
    expect(offenders, `${route} has ${JSON.stringify(offenders)}`).toEqual([]);
  }
});
