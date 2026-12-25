import assert from 'node:assert/strict'
import { test } from 'node:test'
import { verify } from './model.mjs'

const input = (patch = {}) => ({
  elements: [
    { id: 's.app', path: 'app', text: 'app' },
    { id: 's.app.a', path: 'app/src/a', text: 'uses AuthService' },
    { id: 's.app.b', path: 'app/src/b', text: 'b' },
    { id: 'l.lib', path: 'lib', text: 'lib' },
  ],
  relations: [
    { kind: 'sync', source: 's.app.a', target: 's.app.b' },
    { kind: 'uses', source: 's.app', target: 'l.lib' },
  ],
  apps: [{ id: 's.app', path: 'app', folders: ['app/src/a', 'app/src/b'] }],
  imports: [{ from: 'app/src/a/a.service.ts', to: 'app/src/b/b.service.ts' }],
  dependencies: [{ from: 'app', to: 'lib' }],
  identifiers: new Set(['AuthService']),
  deadLinks: [],
  ...patch,
})

test('a matching model has no problems', () => {
  assert.deepEqual(verify(input()), [])
})

test('module wiring and shared data types are not relationships', () => {
  const imports = [
    { from: 'app/src/b/b.module.ts', to: 'app/src/a/a.service.ts' },
    { from: 'app/src/b/b.service.ts', to: 'app/src/a/entities/a.entity.ts' },
  ]
  assert.deepEqual(verify(input({ imports })), [])
})

test('a flow step may be the answer to a relationship', () => {
  const steps = [{ flow: 'join', source: 's.app.b', target: 's.app.a' }]
  assert.deepEqual(verify(input({ steps })), [])
})

test('reports each kind of drift', () => {
  const back = [{ from: 'app/src/b/b.service.ts', to: 'app/src/a/a.service.ts' }]
  const cases = [
    [{ imports: back }, /s\.app\.b -> s\.app\.a: no such relationship/],
    [{ apps: [{ id: 's.app', path: 'app', folders: ['app/src/c'] }] }, /app\/src\/c is not in the model/],
    [{ dependencies: [] }, /in the model, but not in package\.json/],
    [{ dependencies: [{ from: 'app', to: 'lib' }, { from: 'lib', to: 'app' }] }, /the model does not/],
    [{ deadLinks: [{ id: 's.app.a', url: '../gone' }] }, /dead link \.\.\/gone/],
    [{ steps: [{ flow: 'join', source: 's.app.a', target: 'x' }] }, /join: step s\.app\.a -> x has no relationship/],
    [{ identifiers: new Set() }, /names AuthService, which is not in the code/],
  ]
  for (const [patch, expected] of cases) assert.match(verify(input(patch)).join('\n'), expected)
})
