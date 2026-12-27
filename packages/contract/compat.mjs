import { execFileSync } from 'node:child_process'
import { mkdirSync, mkdtempSync, readFileSync, realpathSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join, resolve } from 'node:path'
import ts from 'typescript'
import { parse } from 'yaml'

// Compares the contract with the one in BASE, as an open tab would see it. The rules: docs/compatibility.md
const ROOT = resolve(import.meta.dirname, '../..')
const BASE = 'origin/dev'
const CONTRACT = 'packages/contract/src'
const OPENAPI = 'docs/reference/openapi.yaml'
const ASYNCAPI = 'docs/reference/asyncapi.yaml'
const RULES = 'docs/compatibility.md'
const OPTIONS = {
  strict: true,
  noEmit: true,
  skipLibCheck: true,
  types: [],
  module: ts.ModuleKind.ESNext,
  moduleResolution: ts.ModuleResolutionKind.Bundler,
}

// The names in backticks that start a row of the table.
export const approvals = (page) =>
  new Set([...(page.split('\n## Approved breaks\n')[1] ?? '').matchAll(/^\| `([^`]+)` \|/gm)].map((m) => m[1]))

const typeOf = (part) => part?.content?.['application/json'].schema.$ref.split('/').pop()

// Route or event name -> the contract types of a route's body and reply.
export const operations = (openapi, asyncapi) => {
  const routes = Object.entries(parse(openapi)?.paths ?? {}).flatMap(([path, methods]) =>
    Object.entries(methods).map(([method, { requestBody, responses }]) => {
      const success = Object.keys(responses).find((status) => status.startsWith('2'))
      return [`${method.toUpperCase()} ${path}`, { body: typeOf(requestBody), reply: typeOf(responses[success]) }]
    }),
  )
  const spec = parse(asyncapi)
  const fromBrowser = new Set(spec?.operations.fromBrowser.messages.map(({ $ref }) => $ref.split('/').pop()))
  const messages = Object.entries(spec?.channels.game.messages ?? {}).map(([id, { name }]) => [name, { isSent: !fromBrowser.has(id) }])
  return new Map([...routes, ...messages])
}

const inSide = (side, type) => (type ? `${side}.${type}` : 'undefined')

// Each check says: a value of type `from` must work where `to` is expected.
export const typeChecks = (oldOperations, newOperations) =>
  [...oldOperations].flatMap(([name, old]) => {
    const current = newOperations.get(name)
    if (!current) return []
    const isRoute = name.includes(' /')
    if (!isRoute) {
      const { isSent } = old
      const payload = (side) => `Parameters<${side}.${isSent ? 'ServerToClientEvents' : 'ClientToServerEvents'}['${name}']>`
      return [{ name, from: payload(isSent ? 'New' : 'Old'), to: payload(isSent ? 'Old' : 'New') }]
    }
    return [
      { name, from: inSide('Old', old.body), to: inSide('New', current.body) },
      { name, from: inSide('New', current.reply), to: inSide('Old', old.reply) },
    ].filter(({ to }) => to !== 'undefined')
  })

const reason = (message) => {
  let last = message
  while (last.next?.length) last = last.next[0]
  return typeof last === 'string' ? last : last.messageText
}

export const breakingTypes = (oldContract, newContract, checks) => {
  const dir = mkdtempSync(join(tmpdir(), 'compat-'))
  try {
    const file = join(dir, 'checks.ts')
    const imports = `import type * as Old from '${oldContract}'; import type * as New from '${newContract}';`
    const lines = checks.map(({ from, to }, i) => `export const check${i}: ${to} = null! as ${from};`)
    writeFileSync(file, [imports, ...lines].join('\n'))
    const program = ts.createProgram([file], OPTIONS)
    return ts.getPreEmitDiagnostics(program).map(({ file: source, start, messageText }) => {
      const line = source?.fileName === file ? source.getLineAndCharacterOfPosition(start).line : 0
      if (!line) throw new Error(`cannot compare the contracts: ${ts.flattenDiagnosticMessageText(messageText, '\n')}`)
      return { name: checks[line - 1].name, reason: reason(messageText) }
    })
  } finally {
    rmSync(dir, { recursive: true, force: true })
  }
}

const git = (...args) => execFileSync('git', args, { cwd: ROOT, encoding: 'utf8' })

const checkoutContract = (dir) => {
  for (const path of git('ls-tree', '-r', '--name-only', BASE, `${CONTRACT}/`).trim().split('\n')) {
    mkdirSync(join(dir, path, '..'), { recursive: true })
    writeFileSync(join(dir, path), git('show', `${BASE}:${path}`))
  }
  return join(dir, CONTRACT, 'index')
}

if (realpathSync(process.argv[1]) === import.meta.filename) {
  const read = (path) => readFileSync(join(ROOT, path), 'utf8')
  // A file is missing in BASE only until its first merge.
  const readBase = (path) => (git('ls-tree', '--name-only', BASE, path) ? git('show', `${BASE}:${path}`) : '')
  const oldOperations = operations(readBase(OPENAPI), readBase(ASYNCAPI))
  const newOperations = operations(read(OPENAPI), read(ASYNCAPI))
  const [oldApproved, approved] = [approvals(readBase(RULES)), approvals(read(RULES))]

  const dir = mkdtempSync(join(tmpdir(), 'contract-'))
  try {
    const removed = [...oldOperations.keys()].filter((name) => !newOperations.has(name)).map((name) => ({ name, reason: 'removed or renamed' }))
    const changed = breakingTypes(checkoutContract(dir), join(ROOT, CONTRACT, 'index'), typeChecks(oldOperations, newOperations))
    // An approval counts once: a row that is already in BASE allows nothing.
    const problems = [...removed, ...changed].filter(({ name }) => !approved.has(name) || oldApproved.has(name))
    if (problems.length) {
      console.error(problems.map(({ name, reason }) => `${name}: ${reason}`).join('\n'))
      console.error(`These changes break open tabs or running pods. What to do instead: ${RULES}`)
      process.exitCode = 1
    } else {
      console.log(`${oldOperations.size} routes and events still work for clients of ${BASE}`)
    }
  } finally {
    rmSync(dir, { recursive: true, force: true })
  }
}
