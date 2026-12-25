import assert from 'node:assert/strict'
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { after, test } from 'node:test'
import { approvals, breakingTypes, rows, typeChecks } from './compat.mjs'

const dir = mkdtempSync(join(tmpdir(), 'compat-test-'))
after(() => rmSync(dir, { recursive: true, force: true }))

const REFERENCE = `
| Route | Guard | Request body | Response |
| --- | --- | --- | --- |
| \`PATCH /user\` | - | \`Rename\` | \`User\` |
| \`GET /health\` | - | - | \`Record<string, string>\` |

| Event | Payload |
| --- | --- |
| \`rejoin\` | - |
| \`move\` | \`Move\` |
| \`game:end\` | \`End\` |
`

const CONTRACT = `
export enum Reason { draw = 'draw', mate = 'mate' }
export type Rename = { name: string };
export type User = { id: number; name: string };
export type Move = { cell: string };
export type End = { reason: Reason; winner: { id: number } };
export type ClientToServerEvents = { rejoin: () => void; move: (move: Move) => void };
export type ServerToClientEvents = { ['game:end']: (end: End) => void };
`

const contract = (name, text) => {
  mkdirSync(join(dir, name), { recursive: true })
  writeFileSync(join(dir, name, 'index.ts'), text)
  return join(dir, name, 'index')
}

const change = (from, to) => {
  assert.ok(CONTRACT.includes(from))
  const checks = typeChecks(rows(REFERENCE), rows(REFERENCE))
  return breakingTypes(contract('old', CONTRACT), contract('new', CONTRACT.replace(from, to)), checks).map((p) => p.name)
}

test('allows additions', () => {
  assert.deepEqual(change('winner: { id: number }', 'winner: { id: number; name: string }'), [])
  assert.deepEqual(change('Move = { cell: string', 'Move = { cell: string; gameId?: number'), [])
  assert.deepEqual(change('rejoin: ()', 'rejoin: (payload?: { gameId?: number })'), [])
  assert.deepEqual(change('Rename = { name: string', 'Rename = { name?: string; title?: string'), [])
})

test('reports what the server stops sending or sends differently', () => {
  assert.deepEqual(change('winner: { id: number }', 'winner: { userId: number }'), ['game:end'])
  assert.deepEqual(change('winner: { id: number }', 'winner?: { id: number }'), ['game:end'])
  assert.deepEqual(change("mate = 'mate'", "mate = 'mate', abort = 'abort'"), ['game:end'])
  assert.deepEqual(change('User = { id: number', 'User = { id: string'), ['PATCH /user'])
})

test('reports what an old tab does not send', () => {
  assert.deepEqual(change('Move = { cell: string', 'Move = { cell: string; gameId: number'), ['move'])
  assert.deepEqual(change('rejoin: ()', 'rejoin: (payload: { gameId: number })'), ['rejoin'])
  assert.deepEqual(change('Rename = { name: string', 'Rename = { name: string; title: string'), ['PATCH /user'])
})

test('reads approvals only from their section', () => {
  const page = '| `move` | example |\n\n## Approved breaks\n\n| Name | Why |\n| --- | --- |\n| `game:end` | no tab uses it |\n'
  assert.deepEqual([...approvals(page).keys()], ['game:end'])
})
