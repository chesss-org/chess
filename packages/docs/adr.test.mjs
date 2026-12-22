import assert from 'node:assert/strict'
import { test } from 'node:test'
import { evaluate, graph, parse } from './adr.mjs'

const adr = (id, status, dependsOn = [], supersedes = []) => ({
  id,
  title: `T${id}`,
  status,
  dependsOn,
  supersedes,
})
const states = (adrs) => evaluate(adrs).adrs.map((a) => a.state)

test('parses frontmatter and title', () => {
  const text = '---\nstatus: accepted\ndepends-on: [0001, 0002]\nsupersedes: []\n---\n\n# 0003. Use X\n'
  assert.deepEqual(parse('0003-use-x.md', text), {
    id: '0003',
    title: 'Use X',
    status: 'accepted',
    dependsOn: ['0001', '0002'],
    supersedes: [],
  })
})

test('superseding a decision flags everything built on it', () => {
  const adrs = [
    adr('0001', 'superseded'),
    adr('0002', 'accepted', ['0001']),
    adr('0003', 'accepted', ['0002']),
    adr('0004', 'accepted', [], ['0001']),
  ]
  assert.deepEqual(evaluate(adrs).errors, [])
  assert.deepEqual(states(adrs), ['superseded', 'needs review', 'needs review', 'in charge'])
})

test('one broken parent is enough', () => {
  const adrs = [adr('0001', 'accepted'), adr('0002', 'proposed'), adr('0003', 'accepted', ['0001', '0002'])]
  assert.deepEqual(states(adrs), ['in charge', 'proposed', 'needs review'])
})

test('rejects broken links and inconsistent statuses', () => {
  const failing = [
    [adr('0001', 'accepted', ['0009'])],
    [adr('0001', 'accepted', ['0001'])],
    [adr('0001', 'accepted', ['0002']), adr('0002', 'accepted')],
    [adr('0001', 'accepted'), adr('0001', 'accepted')],
    [adr('0001', 'acepted')],
    [adr('0001', 'superseded')],
    [adr('0001', 'accepted'), adr('0002', 'accepted', [], ['0001'])],
  ]
  for (const adrs of failing) assert.notEqual(evaluate(adrs).errors.length, 0, JSON.stringify(adrs))
})

test('draws reasons and replacements as different arrows', () => {
  const { adrs } = evaluate([
    adr('0001', 'superseded'),
    adr('0002', 'accepted', ['0001']),
    adr('0003', 'accepted', [], ['0001']),
  ])
  assert.match(graph(adrs), /a0001 --> a0002/)
  assert.match(graph(adrs), /a0003 -\. supersedes \.-> a0001/)
})
