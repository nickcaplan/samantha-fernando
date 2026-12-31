# Design decisions

## Preview builds never ask for analytics consent

On a preview host (Cloudflare Pages, Netlify and Render previews) the site behaves as if analytics had been declined: the consent banner stays hidden, no Google Analytics tag is loaded even when a saved choice says Accept, and the Cookie preferences control on the Privacy page is hidden. The live site keeps its prompt. `index.html` decides from the hostname, and `tests/preview-consent.spec.js` covers a preview host and the live one, so reviewing a preview is not interrupted by a consent question and preview traffic never reaches the live analytics property.

## An llms.txt index of the public pages

The site publishes `llms.txt`: a plain-text index of the public pages for language models and other automated readers. It is generated from the route registry in `scripts/lib/pages.mjs`, so every route must carry a summary and a new public page cannot ship unlisted. It lists the eight public routes and the composer's own external profiles, and nothing else; the 404 page and the Studio are excluded. `scripts/lib/public-output.mjs` allows it in the published artifact alongside `robots.txt` and `sitemap.xml`. Keep it to public pages: never add a path that is not linked from the site.

## Phone display headings

Proposal for review: use one smaller phone display-heading treatment across Featured, Works, Listen, Watch, Writing, Contact and Privacy. Keep uppercase Cinzel and reduce the size and tracking together so current words fit narrow columns when visitors enlarge text. Text sizing remains relative to the visitor's root size; tablet and desktop are unchanged.

The shared `main :is(h1, h2).font-display` hook intentionally covers future display headings inside main content too. It excludes navigation, footer labels, performance headings and inner card titles. New display headings need the same narrow-column and enlarged-text checks. Do not remove emergency wrapping globally to force words onto one line.

This proposal is separate from the performance-heading proposal. The Writing essay card has a distinct narrow-column word-wrap issue that this rule does not fix.
