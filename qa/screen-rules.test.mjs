import { test } from 'node:test';
import assert from 'node:assert/strict';
import http from 'node:http';
import { existsSync } from 'node:fs';
import { audit, CHECKS } from './screen-rules.mjs';

// Two pages served by the test: one with every fault the checks exist for, and
// the same page with all of them fixed. The checks must find all of them on the
// first and none on the second.
const FAULTS = `<!doctype html>
<html lang="en-GB">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>Screen rules fixture: faults</title>
<style>
  body { font: 16px/1.5 system-ui, sans-serif; margin: 0; padding: 1rem; }
  header { padding: .5rem 0 1rem; }
  .card { border: 1px solid #ccc; border-radius: 8px; padding: 1rem; margin: 1rem 0; }
  #empty { min-height: 90px; }
  .button { display: inline-block; padding: .5rem 1rem; border: 1px solid #333; border-radius: 6px; text-decoration: none; color: inherit; }
  .menu { position: absolute; background: #fff; border: 1px solid #999; padding: .5rem; }
  a.focusable { display: inline-block; padding: .25rem; text-decoration: underline; }
  button:focus, a:focus { outline: 2px solid red; }
</style>
</head>
<body>
<header>
  <span>Friends of Ashley</span>
  <p>Sunday 27 December 2026</p>
</header>
<main>
  <h1>Coming up</h1>
  <p>21 to 27 December</p>

  <div class="filters">
    <button type="button" aria-expanded="false" id="filter">All events</button>
  </div>

  <div class="row">
    <button type="button" id="close">Close</button>
    <button type="button" id="filters-label">Filters</button>
    <button type="button" id="wide" aria-haspopup="menu">Actions</button>
  </div>

  <p>Last checked 12:00</p>

  <h2>Week highlights</h2>
  <p>Christmas Holidays starts on Monday and runs all week for every class.</p>
  <h2>Week highlights</h2>
  <p>Christmas Holidays starts on Monday and runs all week for every class.</p>

  <div class="card" id="empty"></div>

  <div class="card project">
    <h2>Sam's site</h2>
    <div class="phone"><img src="data:image/svg+xml,%3Csvg%20xmlns%3D%27http%3A%2F%2Fwww.w3.org%2F2000%2Fsvg%27%20width%3D%27390%27%20height%3D%27844%27%3E%3Crect%20width%3D%27390%27%20height%3D%27844%27%20fill%3D%27%230b3920%27%2F%3E%3Crect%20x%3D%2740%27%20y%3D%27120%27%20width%3D%27310%27%20height%3D%2740%27%20fill%3D%27%23f6efdd%27%2F%3E%3Crect%20x%3D%2740%27%20y%3D%27200%27%20width%3D%27240%27%20height%3D%2720%27%20fill%3D%27%23f6efdd%27%2F%3E%3C%2Fsvg%3E" alt="Sam's site on a phone" width="120" height="120"></div>
  </div>

  <p><img src="data:image/gif;base64,R0lGODlhAQABAAAAACw=" alt="WhatsApp" width="16" height="16"> WhatsApp</p>

  <div><a class="focusable" href="https://example.com/other">Other site</a></div>
  <p><a href="/about">About the group</a></p>
  <p><a class="button" href="/open">Open event</a></p>

  <p>This is demo data for the review.</p>
</main>
<footer>
  <p>Last updated: time unavailable</p>
</footer>
<script>
  document.getElementById('filter').addEventListener('click', (event) => {
    const menu = document.createElement('div');
    menu.textContent = 'All events, Grotto, Christmas Fayre';
    menu.style.cssText = 'border:1px solid #999;padding:.5rem;margin:.5rem 0';
    document.querySelector('main').insertBefore(menu, document.querySelector('.filters'));
    event.currentTarget.setAttribute('aria-expanded', 'true');
  });
  document.getElementById('wide').addEventListener('click', (event) => {
    const panel = document.createElement('div');
    panel.setAttribute('role', 'menu');
    panel.textContent = 'Wide actions';
    panel.style.cssText = 'width:1200px;height:40px;background:#fff;border:1px solid #999';
    document.body.appendChild(panel);
    event.currentTarget.setAttribute('aria-expanded', 'true');
  });
</script>
</body>
</html>
`;

const CLEAN = `<!doctype html>
<html lang="en-GB">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>Screen rules fixture: clean</title>
<link rel="icon" href="data:image/gif;base64,R0lGODlhAQABAAAAACw=">
<style>
  body { font: 16px/1.5 system-ui, sans-serif; margin: 0; padding: 1rem; }
  a { text-decoration: none; }
  header { padding: .5rem 0 1rem; }
  .card { border: 1px solid #ccc; border-radius: 8px; padding: 1rem; margin: 1rem 0; }
  .button { display: inline-block; padding: .5rem 1rem; border: 1px solid #333; border-radius: 6px; text-decoration: none; color: inherit; }
  .menu { position: absolute; background: #fff; border: 1px solid #999; padding: .5rem; }
  button:focus-visible, a:focus-visible { outline: 2px solid blue; }
</style>
</head>
<body>
<header>
  <span>Friends of Ashley</span>
  <p>Sunday 27th December 2026</p>
</header>
<main>
  <h1>Coming up</h1>

  <div class="toolbar">
    <button type="button" aria-expanded="false" id="filter">All events</button>
    <button type="button" id="search">Search</button>
    <button type="button" id="apps">Apps</button>
  </div>

  <div class="card">
    <h2>Christmas Fayre</h2>
    <p>Saturday 10th January, 10am to 2pm in the school hall.</p>
    <p><a class="button" href="/open">Open</a></p>
  </div>

  <div class="card">
    <h2>Quiz Night</h2>
    <p>Friday 23rd January, 7pm at the Beaver's Lodge.</p>
    <p><img src="data:image/gif;base64,R0lGODlhAQABAAAAACw=" alt="WhatsApp" width="16" height="16"></p>
    <p><a href="https://example.com/other" target="_blank" rel="noopener">Other site</a></p>
  </div>

  <div class="card project">
    <h2>Sam's site</h2>
    <div class="phone"><img src="data:image/svg+xml,%3Csvg%20xmlns%3D%27http%3A%2F%2Fwww.w3.org%2F2000%2Fsvg%27%20width%3D%27390%27%20height%3D%27844%27%3E%3Crect%20width%3D%27390%27%20height%3D%27844%27%20fill%3D%27%230b3920%27%2F%3E%3Crect%20x%3D%2740%27%20y%3D%27120%27%20width%3D%27310%27%20height%3D%2740%27%20fill%3D%27%23f6efdd%27%2F%3E%3Crect%20x%3D%2740%27%20y%3D%27200%27%20width%3D%27240%27%20height%3D%2720%27%20fill%3D%27%23f6efdd%27%2F%3E%3C%2Fsvg%3E" alt="Sam's site on a phone" width="120" height="260"></div>
  </div>

  <p><a href="/about">About the group</a></p>
</main>
<footer>
  <button type="button" aria-label="Close photo" id="close">×</button>
  <p>Last updated 27th December, 12:00</p>
</footer>
<script>
  document.getElementById('filter').addEventListener('click', (event) => {
    const menu = document.createElement('div');
    menu.className = 'menu';
    menu.textContent = 'All events, Grotto, Christmas Fayre';
    document.body.appendChild(menu);
    event.currentTarget.setAttribute('aria-expanded', 'true');
  });
</script>
</body>
</html>
`;

// Phone width uses a 25% minimum and desktop 15%, so each needs a fixture that
// sits exactly on its boundary and one just under it. The card is a fixed width
// and the image keeps its own aspect, so the share is exact.
const PHONE_THRESHOLDS = `<!doctype html>
<html lang='en-GB'>
<head>
<meta charset='utf-8'>
<meta name='viewport' content='width=device-width, initial-scale=1'>
<title>Screen rules fixture: phone inset thresholds</title>
<style>
  body { font: 16px/1.5 system-ui, sans-serif; margin: 0; padding: 1rem; }
  .card { box-sizing: border-box; width: 200px; border: 1px solid #ccc; border-radius: 8px; padding: 1rem; margin: 1rem 0; }
</style>
</head>
<body>
<main>
  <h1>Thresholds</h1>
  <div class='card project'>
    <h2>At the minimum</h2>
    <div class='phone'><img id='phone-at' src='data:image/svg+xml,%3Csvg%20xmlns%3D%27http%3A%2F%2Fwww.w3.org%2F2000%2Fsvg%27%20width%3D%27390%27%20height%3D%27844%27%3E%3Crect%20width%3D%27390%27%20height%3D%27844%27%20fill%3D%27%230b3920%27%2F%3E%3C%2Fsvg%3E' alt='At the minimum' style='width:50px;height:auto' width='50'></div>
  </div>
  <div class='card project'>
    <h2>Under the minimum</h2>
    <div class='phone'><img id='phone-under' src='data:image/svg+xml,%3Csvg%20xmlns%3D%27http%3A%2F%2Fwww.w3.org%2F2000%2Fsvg%27%20width%3D%27390%27%20height%3D%27844%27%3E%3Crect%20width%3D%27390%27%20height%3D%27844%27%20fill%3D%27%230b3920%27%2F%3E%3C%2Fsvg%3E' alt='Under the minimum' style='width:49px;height:auto' width='49'></div>
  </div>
</main>
</body>
</html>
`;
const DESKTOP_THRESHOLDS = `<!doctype html>
<html lang='en-GB'>
<head>
<meta charset='utf-8'>
<meta name='viewport' content='width=device-width, initial-scale=1'>
<title>Screen rules fixture: phone inset thresholds</title>
<style>
  body { font: 16px/1.5 system-ui, sans-serif; margin: 0; padding: 1rem; }
  .card { box-sizing: border-box; width: 800px; border: 1px solid #ccc; border-radius: 8px; padding: 1rem; margin: 1rem 0; }
</style>
</head>
<body>
<main>
  <h1>Thresholds</h1>
  <div class='card project'>
    <h2>At the minimum</h2>
    <div class='phone'><img id='desk-at' src='data:image/svg+xml,%3Csvg%20xmlns%3D%27http%3A%2F%2Fwww.w3.org%2F2000%2Fsvg%27%20width%3D%27390%27%20height%3D%27844%27%3E%3Crect%20width%3D%27390%27%20height%3D%27844%27%20fill%3D%27%230b3920%27%2F%3E%3C%2Fsvg%3E' alt='At the minimum' style='width:120px;height:auto' width='120'></div>
  </div>
  <div class='card project'>
    <h2>Under the minimum</h2>
    <div class='phone'><img id='desk-under' src='data:image/svg+xml,%3Csvg%20xmlns%3D%27http%3A%2F%2Fwww.w3.org%2F2000%2Fsvg%27%20width%3D%27390%27%20height%3D%27844%27%3E%3Crect%20width%3D%27390%27%20height%3D%27844%27%20fill%3D%27%230b3920%27%2F%3E%3C%2Fsvg%3E' alt='Under the minimum' style='width:119px;height:auto' width='119'></div>
  </div>
</main>
</body>
</html>
`;

const PHONE_FRAMED = `<!doctype html>
<html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1">
<title>Screen rules fixture: a framed phone</title>
<style>
  body { margin: 0; font-family: system-ui, sans-serif; }
  main { width: 320px; }
  .card { width: 320px; }
  .card .phone img { display: block; border: 2px solid #22312a; border-radius: 8px; }
  #framed-true { height: 200px; width: auto; }
  #framed-stretched { width: 80px; height: 200px; }
</style></head>
<body><main>
  <section class="card"><div class="phone"><img id="framed-true" src="data:image/svg+xml,%3Csvg%20xmlns%3D%27http%3A%2F%2Fwww.w3.org%2F2000%2Fsvg%27%20width%3D%27390%27%20height%3D%27844%27%3E%3Crect%20width%3D%27390%27%20height%3D%27844%27%20fill%3D%27%230b3920%27%2F%3E%3C%2Fsvg%3E" alt="A framed phone in its own proportions" width="390" height="844"></div></section>
  <section class="card"><div class="phone"><img id="framed-stretched" src="data:image/svg+xml,%3Csvg%20xmlns%3D%27http%3A%2F%2Fwww.w3.org%2F2000%2Fsvg%27%20width%3D%27390%27%20height%3D%27844%27%3E%3Crect%20width%3D%27390%27%20height%3D%27844%27%20fill%3D%27%230b3920%27%2F%3E%3C%2Fsvg%3E" alt="A framed phone squashed inside its frame" width="390" height="844"></div></section>
</main></body></html>`;

const TEST_WORDING = `<!doctype html>
<html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1">
<title>Screen rules fixture: the word test</title>
<style>body { margin: 0; font-family: system-ui, sans-serif; } main { width: 640px; }</style></head>
<body><main>
  <h1>Donations</h1>
  <p id="verb">We collect furniture and electricals that the town no longer needs, test them and refurbish them where needed, then pass them on.</p>
  <p id="label">Test mode is on for this page.</p>
  <p id="bare">This is a test.</p>
</main></body></html>`;

// A visible control with a fixed overlay over it: it can never be clicked, so
// its open state can never be captured or reviewed.
const BLOCKED_OPENER = `<!doctype html>
<html lang="en-GB">
<head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1">
<title>Screen rules fixture: blocked opener</title>
<style>
  body { font: 16px/1.5 system-ui, sans-serif; margin: 0; padding: 1rem; }
  #cover { position: fixed; inset: 0; z-index: 99; background: rgba(0, 0, 0, .02); }
</style>
</head>
<body>
<main>
  <h1>Coming up</h1>
  <button type="button" aria-expanded="false" id="blocked">All events</button>
</main>
<div id="cover"></div>
</body>
</html>
`;

const pages = { '/blocked-opener': BLOCKED_OPENER, '/test-wording': TEST_WORDING, '/phone-framed': PHONE_FRAMED, '/faults': FAULTS, '/clean': CLEAN, '/phone-thresholds': PHONE_THRESHOLDS, '/desktop-thresholds': DESKTOP_THRESHOLDS };
let server;
let base;

test.before(async () => {
  server = http.createServer((req, res) => {
    const body = pages[req.url];
    if (!body) { res.statusCode = 404; res.end('not found'); return; }
    res.setHeader('content-type', 'text/html; charset=utf-8');
    res.end(body);
  });
  await new Promise((resolve) => server.listen(0, '127.0.0.1', resolve));
  base = `http://127.0.0.1:${server.address().port}`;
});

test.after(async () => {
  await new Promise((resolve) => server.close(resolve));
});

const options = (route) => ({
  base,
  routes: [route],
  widths: [390],
  browser: process.env.SCREEN_RULES_BROWSER || 'chromium',
  executable: process.env.SCREEN_RULES_BROWSER_PATH || undefined,
});

test('the faulty page trips every check', async () => {
  const { findings } = await audit(options('/faults'));
  const hit = new Set(findings.map((f) => f.check));
  const missing = Object.keys(CHECKS).filter((name) => !hit.has(name));
  assert.deepEqual(missing, [], `checks that did not fire: ${missing.join(', ')}`);
});

test('the clean page has no findings', async () => {
  const { findings } = await audit(options('/clean'));
  assert.deepEqual(findings.map((f) => `${f.check}: ${f.message}`), []);
});

test('every open state is captured for review at each width', async () => {
  const shots = '/tmp/screen-rules-test-shots';
  const { findings, captures } = await audit({ ...options('/clean'), shots });
  assert.deepEqual(findings.map((f) => `${f.check}: ${f.message}`), []);
  assert.ok(captures.length >= 1, 'no open-state capture was made');
  for (const capture of captures) {
    assert.ok(existsSync(capture.path), `capture missing: ${capture.path}`);
    assert.match(capture.path, /-\d+\.png$/);
  }
});

test('the verb "test" is prose, while placeholder test wording is still a finding', async () => {
  const { findings } = await audit({ ...options('/test-wording'), widths: [390], checks: ['demo-wording'] });
  const flagged = findings.map((f) => f.elements.join(' '));
  assert.ok(!flagged.some((f) => /verb/.test(f)), 'an ordinary verb must not be flagged');
  assert.ok(flagged.some((f) => /label/.test(f)), '"test mode" must be flagged');
  assert.ok(flagged.some((f) => /bare/.test(f)), 'a bare "test" must be flagged');
});

test('a phone framed by a border is judged on the screen inside it', async () => {
  const { findings } = await audit({ ...options('/phone-framed'), widths: [390], checks: ['phone-inset'] });
  const flagged = findings.map((f) => f.elements.join(' '));
  assert.ok(flagged.some((f) => /framed-stretched/.test(f)), 'a screen squashed inside its frame must be flagged');
  assert.ok(!flagged.some((f) => /framed-true/.test(f)), 'a frame border must not be read as distortion');
});

test('the phone minimum is 25% of the card, inclusive', async () => {
  const { findings } = await audit({ ...options('/phone-thresholds'), widths: [390], checks: ['phone-inset'] });
  const flagged = findings.map((f) => f.elements.join(' '));
  assert.equal(findings.length, 1, `expected one finding, got: ${JSON.stringify(findings.map((f) => f.message))}`);
  assert.match(flagged[0], /phone-under/, 'the phone just under 25% must be the one flagged');
  assert.doesNotMatch(flagged[0], /phone-at/, 'a phone exactly at 25% must pass');
});

test('the desktop minimum is 15% of the card, inclusive', async () => {
  const { findings } = await audit({ ...options('/desktop-thresholds'), widths: [1440], checks: ['phone-inset'] });
  const flagged = findings.map((f) => f.elements.join(' '));
  assert.equal(findings.length, 1, `expected one finding, got: ${JSON.stringify(findings.map((f) => f.message))}`);
  assert.match(flagged[0], /desk-under/, 'the phone just under 15% must be the one flagged');
  assert.doesNotMatch(flagged[0], /desk-at/, 'a phone exactly at 15% must pass');
});

// A visible control that cannot be clicked leaves its open state unreviewed.
// The rule must fail on it: skipping it would let a release pass unopened.
test('an opener that cannot be clicked is a finding, not a silent skip', async () => {
  const { findings } = await audit({ ...options('/blocked-opener'), checks: ['interactive-state'] });
  assert.equal(findings.length, 1, `expected one finding, got ${JSON.stringify(findings.map((f) => f.message))}`);
  assert.match(findings[0].message, /could not click "All events"/);
  assert.equal(findings[0].check, 'interactive-state');
  assert.equal(findings[0].severity, 'error');
});

// The first control on the page cannot be clicked, so its pointer focus state is
// never measured. The rule must fail on it rather than pass it unmeasured.
test('a control that cannot be clicked is a finding in the focus check too', async () => {
  const { findings } = await audit({ ...options('/blocked-opener'), checks: ['focus-pointer'] });
  assert.equal(findings.length, 1, `expected one finding, got ${JSON.stringify(findings.map((f) => f.message))}`);
  assert.match(findings[0].message, /could not click "All events"/);
  assert.equal(findings[0].check, 'focus-pointer');
  assert.equal(findings[0].severity, 'error');
});
