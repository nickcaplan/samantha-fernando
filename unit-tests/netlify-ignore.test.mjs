import assert from 'node:assert/strict'
import {test} from 'node:test'
import {shouldBuild} from '../scripts/netlify-ignore.mjs'

const env = {CONTEXT: 'deploy-preview', PULL_REQUEST: 'true', REVIEW_ID: '97'}
const authorizedPr = {
  state: 'open',
  number: 97,
  base: {ref: 'main', repo: {full_name: 'nickcaplan/samantha-fernando'}},
  head: {repo: {full_name: 'nickcaplan/samantha-fernando'}},
  labels: [{name: 'preview'}, {name: 'netlify'}, {name: 'preview-asked-by-nick'}],
}
const respond = (body, {ok = true, status = 200, jsonError} = {}) => async () => ({
  ok,
  status,
  json: async () => {
    if (jsonError) throw jsonError
    return body
  },
})

test('builds only for a verified open same-repository main PR with Netlify opt-in labels', async () => {
  assert.equal(await shouldBuild(env, respond(authorizedPr)), true)
})

test('skips when the preview labels are absent or incomplete', async (t) => {
  for (const [name, labels] of [
    ['no labels', []],
    ['preview only', [{name: 'preview'}]],
    ['netlify only', [{name: 'netlify'}]],
    ['preview and netlify without the ask label', [{name: 'preview'}, {name: 'netlify'}]],
  ]) {
    await t.test(name, async () => {
      assert.equal(await shouldBuild(env, respond({...authorizedPr, labels})), false)
    })
  }
})

test('skips when another preview provider is also selected', async (t) => {
  for (const provider of ['cloudflare', 'render-preview']) {
    await t.test(provider, async () => {
      assert.equal(await shouldBuild(env, respond({
        ...authorizedPr,
        labels: [...authorizedPr.labels, {name: provider}],
      })), false)
    })
  }
})

test('skips for non-preview, non-PR, and malformed PR-number contexts without an API call', async (t) => {
  const cases = [
    ['production context', {...env, CONTEXT: 'production'}],
    ['branch context', {...env, CONTEXT: 'branch-deploy'}],
    ['not a PR', {...env, PULL_REQUEST: 'false'}],
    ['missing PR number', {...env, REVIEW_ID: ''}],
    ['zero PR number', {...env, REVIEW_ID: '0'}],
    ['non-numeric PR number', {...env, REVIEW_ID: '97x'}],
    ['leading zero', {...env, REVIEW_ID: '097'}],
  ]
  for (const [name, context] of cases) {
    await t.test(name, async () => {
      let called = false
      assert.equal(await shouldBuild(context, async () => { called = true }), false)
      assert.equal(called, false)
    })
  }
})

test('skips on API failures, malformed JSON, and unverifiable PR metadata', async (t) => {
  const cases = [
    ['non-OK API response', respond(authorizedPr, {ok: false, status: 503})],
    ['API rejection', async () => { throw new Error('network failure') }],
    ['malformed JSON', respond(null, {jsonError: new Error('invalid JSON')} )],
    ['null response', respond(null)],
    ['missing labels', respond({...authorizedPr, labels: undefined})],
    ['malformed label', respond({...authorizedPr, labels: [{name: 'preview'}, {}]})],
    ['empty ask label', respond({...authorizedPr, labels: [{name: 'preview'}, {name: 'netlify'}, {name: ''}]})],
    ['closed PR', respond({...authorizedPr, state: 'closed'})],
    ['mismatched PR number', respond({...authorizedPr, number: 98})],
    ['wrong base repository', respond({...authorizedPr, base: {ref: 'main', repo: {full_name: 'attacker/fork'}}})],
    ['wrong base branch', respond({...authorizedPr, base: {ref: 'release', repo: {full_name: 'nickcaplan/samantha-fernando'}}})],
    ['fork head', respond({...authorizedPr, head: {repo: {full_name: 'attacker/fork'}}})],
  ]
  for (const [name, request] of cases) {
    await t.test(name, async () => {
      assert.equal(await shouldBuild(env, request), false)
    })
  }
})
