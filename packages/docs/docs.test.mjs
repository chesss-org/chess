import assert from 'node:assert/strict'
import { test } from 'node:test'
import { validate } from './docs.mjs'

const run = (docs, files = [], packages = []) => {
  const all = new Map(Object.entries({ 'CLAUDE.md': '# Docs\n[guide](a/MAP.md)\n', 'a/MAP.md': '# Guide\n', ...docs }))
  const known = new Set([...all.keys(), ...files])
  return validate({ docs: all, files: [...known], packages, exists: (f) => known.has(f) })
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
