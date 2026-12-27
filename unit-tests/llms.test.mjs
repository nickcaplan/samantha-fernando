import test from 'node:test'
import assert from 'node:assert/strict'
import {renderLlms} from '../scripts/lib/llms.mjs'
import {routes, ORIGIN} from '../scripts/lib/pages.mjs'

const text = renderLlms()
const originPattern = ORIGIN.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')

test('llms.txt lists every public route, and only those, on this origin', () => {
  const listed = [...text.matchAll(new RegExp(`\\]\\(${originPattern}([^)]*)\\)`, 'g'))].map(match => match[1])
  assert.deepEqual(listed.sort(), routes.map(route => route.path).sort())
})

test('llms.txt keeps the not-found page and unpublished paths out', () => {
  assert.ok(!text.includes('/404'))
  assert.ok(!text.includes('/studio'))
})

test('llms.txt opens with a title and a one-line summary', () => {
  assert.match(text, /^# Samantha Fernando\n\n> \S.+\n/)
})
