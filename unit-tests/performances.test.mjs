import test from 'node:test'
import assert from 'node:assert/strict'
import {readFile} from 'node:fs/promises'
import {splitPerformances, renderPerformances, londonDate, ordinalDateLabel} from '../scripts/lib/performances.mjs'
const events = JSON.parse(await readFile(new URL('../content/performances.json', import.meta.url)))
test('supplied performances are ordered upcoming soonest first and past newest first', () => {
  const result = splitPerformances(events, '2026-10-27')
  assert.deepEqual(result.upcoming.map(x => x.id), ['formations-liverpool-2027', 'fretwork-skipton-2027', 'marian-consort-2027'])
  assert.deepEqual(result.past.slice(0, 2).map(x => x.id), ['balconies-singapore-2026', 'kinesphere-bloomsbury-2026'])
  assert.equal(result.past.length, 11)
})
test('date ranges stay upcoming through their final month, without inventing a performance date', () => {
  assert.equal(splitPerformances(events, '2027-05-31').upcoming.length, 1)
  assert.equal(splitPerformances(events, '2027-06-01').upcoming.length, 0)
  const html = renderPerformances(events, '2027-06-01')
  assert.equal(html, '')
  assert.match(renderPerformances(events, '2027-05-31'), /May 2027/)
  assert.doesNotMatch(html, /1 May|30 June|datetime=/)
})
test('only verified event links are rendered and the chosen singer is preserved', () => {
  const html = renderPerformances(events, '2026-10-27')
  assert.equal((html.match(/class="performance-link"/g) || []).length, 4)
  assert.match(html, /Ruby Hughes/)
  assert.doesNotMatch(html, /Helen Charlston|TBC|to be confirmed/i)
  assert.equal(events.find(x => x.id === 'marian-consort-2027').url, undefined)
})
test('event copy is HTML escaped', () => {
  const html = renderPerformances([{title:'<unsafe>',description:'A & B',dateLabel:'2027',startDate:'2027-01-01'}], '2026-10-27')
  assert.match(html, /&lt;unsafe&gt;/)
  assert.match(html, /A &amp; B/)
})

test('London day boundaries drive production date classification', () => {
  assert.equal(londonDate(new Date('2027-05-31T22:59:59Z')), '2027-05-31')
  assert.equal(londonDate(new Date('2027-05-31T23:00:00Z')), '2027-06-01')
})
test('complete generated homepage omits all performances after the last range ends', async () => {
  const {renderPages} = await import('../scripts/lib/pages.mjs')
  const source = await readFile(new URL('../index.html', import.meta.url), 'utf8')
  const renderHome = today => renderPages(source.replace(/<!-- performances:start -->[\s\S]*?<!-- performances:end -->/, () => renderPerformances(events, today))).get('index.html')
  assert.match(renderHome('2026-10-27'), /id="performances"/)
  assert.match(renderHome('2027-05-31'), /May 2027/)
  assert.doesNotMatch(renderHome('2027-06-01'), /id="performances"|id="past-performances"|Ruby Hughes/)
})

test('published performance snapshot is independent of fallback and intentionally empty lists stay empty', async () => {
  const {buildPerformances} = await import('../scripts/lib/performances.mjs')
  assert.deepEqual(await buildPerformances(events, async()=>[], '2026-10-27'), {html:'',usedFallback:false})
  const result = await buildPerformances(events, async()=>[{title:'incomplete'}], '2026-10-27')
  assert.equal(result.usedFallback,true)
  assert.match(result.html,/Ruby Hughes/)
})
test('invalid dates and unsafe event URLs reject the entire snapshot', async () => {
  const {validatePerformances} = await import('../scripts/lib/performances.mjs')
  for (const patch of [{startDate:'2027-02-30'},{endDate:'2020-01-01'},{url:'javascript:alert(1)'},{url:'https://user:secret@example.com'}]) {
    assert.throws(()=>validatePerformances([{...events[0],...patch}]))
  }
})
test('initial import leaves existing published documents and drafts unchanged', async () => {
  const {seedPerformances} = await import('../scripts/lib/performances.mjs')
  const created=[]
  const result=await seedPerformances({fetch:async()=>[{_id:'drafts.existing',sourceKey:events[0].id}],create:async doc=>created.push(doc)}, events.slice(0,2))
  assert.equal(result.created,1)
  assert.equal(created[0].sourceKey,events[1].id)
})

test('invalid description types reject the complete snapshot while absent text stays optional', async () => {
  const {buildPerformances, validatePerformances} = await import('../scripts/lib/performances.mjs')
  for (const description of [{text:'Wrong type'}, ['Wrong type'], 42, false]) {
    assert.throws(()=>validatePerformances([{...events[0],description}]), /description must be text/)
    const result = await buildPerformances(events, async()=>[{...events[0],description}], '2026-10-27')
    assert.equal(result.usedFallback,true)
    assert.equal(result.html,renderPerformances(events,'2026-10-27'))
  }
  for (const description of [undefined,null,'']) assert.equal(validatePerformances([{...events[0],description}])[0].description,'')
})

test('Wintering shares one past card without dropping any supplied dates or venues', () => {
  const html = renderPerformances(events,'2026-10-27')
  assert.equal((html.match(/<h3>Wintering tour<\/h3>/g)||[]).length,1)
  for(const event of events.filter(event=>event.title.startsWith('Wintering'))) {
    assert.ok(html.includes(ordinalDateLabel(event.dateLabel)))
    assert.ok(html.includes(event.description.replace(/(?<!\.)\.$/,'').replace(/&/g,'&amp;')))
  }
  assert.match(html,/22nd November 2025.*World premiere/)
})

test('optional locations are escaped, invalid types fall back and grouped dates run most recent first', async()=>{
  const {validatePerformances,buildPerformances}=await import('../scripts/lib/performances.mjs')
  assert.throws(()=>validatePerformances([{...events[0],location:{venue:'Bad'}}]), /location must be text/)
  assert.equal((await buildPerformances(events,async()=>[{...events[0],location:42}],'2026-10-27')).usedFallback,true)
  assert.match(renderPerformances([{...events[0],location:'<Hall> & City'}],'2026-10-27'), /&lt;Hall&gt; &amp; City/)
  const html=renderPerformances(events,'2026-10-27')
  assert.ok(html.indexOf('5th December 2025')<html.indexOf('22nd November 2025'))
  assert.ok(html.indexOf('13th March 2026')<html.indexOf('6th-7th September 2025'))
})


test('performance listing copy omits a final sentence stop but keeps internal punctuation and ellipses', () => {
  const event = {title:'New work',dateLabel:'May 2027',startDate:'2027-05-01',description:'St. John’s ensemble. More details soon.', location:'St. George’s, London'}
  const html = renderPerformances([event], '2026-10-27')
  assert.match(html, /St\. John’s ensemble\. More details soon<\/p>/)
  assert.match(html, /St\. George’s, London/)
  assert.match(renderPerformances([{...event, description:'More details...'}], '2026-10-27'), /More details\.\.\.<\/p>/)
  const tour = {...event,title:'Wintering',startDate:'2025-11-22',description:'Manchester Collective. More details soon.'}
  assert.match(renderPerformances([event,tour], '2026-10-27'), /Manchester Collective\. More details soon<\/p>/)
})
test('recent past preview keeps two newest cards outside disclosure and no redundant control for short history',()=>{
 const html=renderPerformances(events,'2026-10-27');const recent=html.split('class="performance-list recent-past-performances">')[1].split('</ul>')[0];assert.match(recent,/Balconies/);assert.match(recent,/Kinesphere/);assert.doesNotMatch(recent,/Wintering|Exoplanets/);assert.match(html,/Show more/);assert.match(html,/Show less/);
 for(const count of[0,1,2]){const list=[events.find(e=>e.startDate.startsWith('2027')), ...splitPerformances(events,'2026-10-27').past.slice(0,count)];assert.doesNotMatch(renderPerformances(list,'2026-10-27'),/<details|Show more/)}
});

test('date ordinals are added when the page renders, whatever wording the source uses', () => {
  const cases = [
    ['20 February 2027', '20th February 2027'],
    ['23 February 2027', '23rd February 2027'],
    ['22 February 2027', '22nd February 2027'],
    ['21 February 2027', '21st February 2027'],
    ['11 February 2027', '11th February 2027'],
    ['12 February 2027', '12th February 2027'],
    ['13 February 2027', '13th February 2027'],
    ['1 May 2027', '1st May 2027'],
    ['6-7 September 2025', '6th-7th September 2025'],
    ['6th-7th September 2025', '6th-7th September 2025'],
    ['6 - 7 September 2025', '6th-7th September 2025'],
    ['6\u20137 September 2025', '6th-7th September 2025'],
    ['February 20, 2027', '20th February 2027'],
    ['30 May - 2 June 2027', '30th May - 2nd June 2027'],
    ['May 2027', 'May 2027'],
    ['May/June 2027', 'May/June 2027'],
  ]
  for (const [label, expected] of cases) assert.equal(ordinalDateLabel(label), expected, label)
})
test('the built homepage adds ordinals to CMS wording and never changes the dates themselves', async () => {
  const {renderPages} = await import('../scripts/lib/pages.mjs')
  const {buildPerformances} = await import('../scripts/lib/performances.mjs')
  const source = await readFile(new URL('../index.html', import.meta.url), 'utf8')
  // The wording Sam types into Sanity: no ordinals, and a month-only announcement kept month-only.
  const asEnteredInTheCms = events.map(event => ({...event, dateLabel: event.dateLabel.replace(/(?:st|nd|rd|th)\b/g, '')}))
  const {html: performances, usedFallback} = await buildPerformances(events, async () => asEnteredInTheCms, '2026-10-27')
  assert.equal(usedFallback, false)
  const page = renderPages(source.replace(/<!-- performances:start -->[\s\S]*?<!-- performances:end -->/, () => performances)).get('index.html')
  assert.match(page, /20th February 2027/)
  assert.match(page, /6th-7th September 2025/)
  assert.match(page, /May 2027/)
  const plainDates = [...page.matchAll(/\b(\d{1,2})(?:st|nd|rd|th)?\s+(January|February|March|April|May|June|July|August|September|October|November|December)\b/g)]
    .filter(match => !/^\d{1,2}(?:st|nd|rd|th)$/.test(match[0].split(/\s+/)[0]))
  assert.deepEqual(plainDates.map(match => match[0]), [])
  for (const event of events) assert.ok(page.includes(ordinalDateLabel(event.dateLabel)), event.id)
  assert.doesNotMatch(page, /datetime=/)
})

test('event links open in a new tab for single events and tour stops alike', () => {
  const html = renderPerformances([
    {title:'Formations', dateLabel:'20 February 2027', startDate:'2027-02-20', url:'https://example.com/single'},
    {title:'Wintering', dateLabel:'5 December 2025', startDate:'2025-12-05', url:'https://example.com/tour'},
  ], '2026-10-27')
  const links = [...html.matchAll(/<a class="performance-link"[^>]*>/g)].map(match => match[0])
  assert.equal(links.length, 2)
  for (const link of links) {
    assert.match(link, /target="_blank"/)
    assert.match(link, /rel="noopener noreferrer"/)
  }
})
