import assert from 'node:assert/strict'
import { test } from 'node:test'
import { parseContext } from './context.mjs'
import { validate } from './docs.mjs'

const run = (docs, files = [], packages = [], context = '') => {
  const all = new Map(Object.entries({ 'CLAUDE.md': '# Docs\n[guide](a/MAP.md)\n', 'a/MAP.md': '# Guide\n', ...docs }))
  const known = new Set([...all.keys(), ...files])
  return validate({ docs: all, files: [...known], packages, context: parseContext(context), flows: ['joinGame'], exists: (f) => known.has(f) })
}

test('a clean tree has no problems', () => {
  assert.deepEqual(run({ 'a/MAP.md': '# Guide\nSee `src/a.ts` and [top](#guide).\n```\n# not a title\n```\n' }, ['x/src/a.ts']), [])
})

test('reports each kind of problem', () => {
  const cases = [
    [{ 'a/MAP.md': '# Guide\n[x](gone.md)\n' }, /dead link gone\.md/],
    [{ 'a/MAP.md': '# Guide\n[x](../CLAUDE.md#nope)\n' }, /dead anchor/],
    [{ 'a/MAP.md': '# Guide\n`src/gone.ts`\n' }, /no such file src\/gone\.ts/],
    [{ 'a/MAP.md': '## Guide\n' }, /exactly one # title/],
    [{ 'b/MAP.md': '# Orphan\n' }, /b\/MAP\.md: not reachable/],
    [{ 'a/README.md': '# Readme\n' }, /a\/README\.md: unknown document type/],
    [{ 'docs/notes.md': '# Notes\n' }, /docs\/notes\.md: unknown document type/],
    [{ 'docs/adr/0001-x.md': '# 0001. X\n' }, /missing section "Decision Outcome"/],
    [{ 'docs/nfr/0001-x.md': '# NFR-0001: X\n' }, /missing section "Acceptance criteria"/],
  ]
  for (const [docs, expected] of cases) assert.match(run(docs).join('\n'), expected)
  assert.match(run({}, [], ['packages/x']).join('\n'), /packages\/x: has src\/ but no MAP\.md/)
})

test('an ADR names its RFC and is listed in context.yaml', () => {
  const path = 'docs/adr/0001-x.md'
  const context = `bets:\n  docs:\n    - ${path}\n`
  const adr = (rfc) => run({ [path]: `# 0001. X\n${rfc}\n`, 'docs/rfc/0001-x.md': '# RFC-0001: X\n' }, [], [], context).join('\n')
  assert.doesNotMatch(adr('RFC: [0001](../rfc/0001-x.md)'), /needs a line "RFC|not listed|dead link/)
  assert.doesNotMatch(adr('RFC: none, too small.'), /needs a line "RFC/)
  assert.match(adr(''), /needs a line "RFC/)
  assert.match(adr('RFC: [0002](../rfc/0002-gone.md)'), /dead link/)
  assert.match(run({ [path]: '# 0001. X\n' }).join('\n'), /not listed in context\.yaml/)
})

test('context.yaml names only real paths and flows', () => {
  const context = 'bets:\n  flows:\n    - joinGame\n    - goneFlow\n  code:\n    - a/MAP.md\n    - src/gone.ts\n  tests: [x]\n'
  assert.deepEqual(run({}, [], [], context), [
    'context.yaml:8: cannot read "  tests: [x]"',
    'context.yaml: bets: no such flow goneFlow',
    'context.yaml: bets: no such path src/gone.ts',
  ])
})
