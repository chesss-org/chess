import { existsSync, readFileSync, readdirSync, realpathSync, writeFileSync } from 'node:fs'
import { basename, dirname, join, relative, resolve } from 'node:path'

const ROOT = resolve(import.meta.dirname, '../..')
const EVENTS = join(ROOT, 'packages/contract/src/socket/events.ts')
const SKIP_DIRS = new Set(['node_modules', 'dist', 'generated', '.git', '.claude', '.turbo', 'storybook-static'])
const SKIP_FILES = /\.(test|fake|stories|d)\.ts$/
const REGION = /<!-- map:(files|routes|events)((?: \S+)+) -->\n([\s\S]*?)<!-- \/map -->/g
const MAX_SYMBOLS = 6
const CHARS_PER_TOKEN = 3.5
export const MAX_TOKENS = 4000

const SECTIONS = new Set([
  'Commands',
  'Documentation',
  'Files',
  'REST calls',
  'REST routes',
  'Redis keys',
  'Socket events',
  'Views and routes',
  'Where to change',
])
const MAX_PARAGRAPH = 400

export const prose = (text) => {
  const lines = text.replace(REGION, '').replace(/^```[\s\S]*?^```/gm, '').split('\n')
  const headings = lines.filter((l) => l.startsWith('## ')).map((l) => l.slice(3))
  return [
    ...headings.filter((h) => !SECTIONS.has(h)).map((h) => `section "${h}" is not a location`),
    ...lines
      .filter((l) => !/^[|#]/.test(l) && l.length > MAX_PARAGRAPH)
      .map((l) => `prose of ${l.length} characters: "${l.slice(0, 40)}..."`),
  ]
}

export const tokens = (text) => Math.ceil(text.length / CHARS_PER_TOKEN)

export const walk = (dir, keep) =>
  readdirSync(dir, { withFileTypes: true })
    .sort((a, b) => (a.name < b.name ? -1 : 1))
    .flatMap((e) => {
      const path = join(dir, e.name)
      if (e.isDirectory()) return SKIP_DIRS.has(e.name) ? [] : walk(path, keep)
      return keep(e.name) ? [path] : []
    })

export const isSource = (name) => name.endsWith('.ts') && !SKIP_FILES.test(name)
const squash = (s) => s.toLowerCase().replace(/[^a-z0-9]/g, '')

export const symbols = (file, source) => {
  const names = [
    ...source.matchAll(
      /^export (?:default )?(?:declare )?(?:abstract )?(?:async )?(?:class|function|const|let|enum|interface|type) (\w+)/gm,
    ),
  ].map((m) => m[1])
  const stem = squash(basename(file).replace(/\.ts$/, ''))
  return [...new Set(names)].filter((n) => squash(n) !== stem)
}

const symbolList = (names) =>
  names.length > MAX_SYMBOLS ? [...names.slice(0, MAX_SYMBOLS), `+${names.length - MAX_SYMBOLS}`] : names

export const handlers = (source, decorators) => {
  const found = []
  const className = source.match(/^export class (\w+)/m)?.[1] ?? ''
  const classGuards = source.slice(0, source.search(/^export class/m)).match(/@UseGuards\(([^)]*)\)/)?.[1]
  let args
  let guards = []
  for (const line of source.slice(source.search(/^export class/m)).split('\n')) {
    const decorator = line.match(/^ {2}@(\w+)\((.*?)\)?$/)
    if (decorator && decorators.includes(decorator[1])) args = { name: decorator[1], value: decorator[2] }
    if (decorator?.[1] === 'UseGuards') guards = [decorator[2]]
    const method = line.match(/^ {2}(?:public )?(?:async )?(\w+)\(/)
    if (method) {
      if (args) found.push({ ...args, method: `${className}.${method[1]}`, guards: [classGuards, ...guards].filter(Boolean) })
      args = undefined
      guards = []
    }
  }
  return found
}

const guardSuffix = (h) => (h.guards.length ? ` [${h.guards.join(', ')}]` : '')

const routeRows = (files) =>
  files.flatMap((file) => {
    const source = readFileSync(file, 'utf8')
    const base = source.match(/@Controller\('([^']*)'\)/)?.[1]
    if (base === undefined) return []
    return handlers(source, ['Get', 'Post', 'Put', 'Patch', 'Delete']).map((h) => {
      const path = [base, h.value.replace(/'/g, '')].join('/').split('/').filter(Boolean).join('/')
      return { key: `${h.name.toUpperCase()} /${path}`, auto: `${h.method}${guardSuffix(h)}` }
    })
  })

const eventRows = (files) => {
  const wire = new Map(
    [...readFileSync(EVENTS, 'utf8').matchAll(/export enum (\w+) \{([\s\S]*?)\}/g)].flatMap((e) =>
      [...e[2].matchAll(/(\w+) = '([^']+)'/g)].map((m) => [`${e[1]}.${m[1]}`, m[2]]),
    ),
  )
  return files.flatMap((file) =>
    handlers(readFileSync(file, 'utf8'), ['SubscribeMessage']).map((h) => {
      if (!wire.has(h.value)) throw new Error(`${file}: ${h.value} is not in ${EVENTS}`)
      return { key: wire.get(h.value), auto: `${h.method}${guardSuffix(h)}` }
    }),
  )
}

export const parseNotes = (body) => {
  const notes = new Map()
  let dir = ''
  for (const line of body.split('\n')) {
    const heading = line.match(/^(\S+\/)(?:: (.+))?$/)
    if (heading) {
      dir = heading[1]
      if (heading[2]) notes.set(dir, heading[2])
      continue
    }
    const file = line.match(/^- (\S+\.ts)(?: \([^)]*\))?: (.+)$/)
    if (file) {
      notes.set(dir + file[1], file[2])
      continue
    }
    const row = line.match(/^- (.+?) -> \S+(?: \[[^\]]*\])?: (.+)$/)
    if (row) notes.set(row[1], row[2])
  }
  return notes
}

const withNote = (line, note) => (note ? `${line}: ${note}` : line)

export const renderFiles = (files, notes) => {
  const lines = []
  let current
  for (const { path, names } of files) {
    const dir = `${dirname(path)}/`
    if (dir !== current) {
      lines.push(withNote(dir, notes.get(dir)))
      current = dir
    }
    const list = symbolList(names)
    lines.push(withNote(`- ${basename(path)}${list.length ? ` (${list.join(', ')})` : ''}`, notes.get(path)))
  }
  return lines
}

const renderRows = (rows, notes) => rows.map((r) => withNote(`- ${r.key} -> ${r.auto}`, notes.get(r.key)))

const sources = (mapDir, roots) => roots.flatMap((root) => walk(join(mapDir, root), isSource))

const fileEntries = (mapDir, roots) =>
  sources(mapDir, roots)
    .map((file) => ({
      path: relative(mapDir, file),
      names: symbols(file, readFileSync(file, 'utf8')),
    }))
    .filter((f) => f.names.length || basename(f.path) !== 'index.ts')
    .sort((a, b) => dirname(a.path).localeCompare(dirname(b.path)) || a.path.localeCompare(b.path))

export const render = (mapDir, text) =>
  text.replace(REGION, (_, kind, args, body) => {
    const roots = args.trim().split(' ')
    const notes = parseNotes(body)
    const lines =
      kind === 'files'
        ? renderFiles(fileEntries(mapDir, roots), notes)
        : renderRows((kind === 'routes' ? routeRows : eventRows)(sources(mapDir, roots)), notes)
    return `<!-- map:${kind}${args} -->\n${lines.join('\n')}\n<!-- /map -->`
  })

const allNotes = (text) => [...text.matchAll(REGION)].flatMap((m) => [...parseNotes(m[3])])

export const lostNotes = (before, after) => {
  const kept = new Set(allNotes(after).map(([key]) => key))
  return allNotes(before).filter(([key]) => !kept.has(key))
}

const profile = (maps) => {
  const row = (cells) => console.log(cells.map((c, i) => (i ? String(c).padStart(9) : String(c).padEnd(36))).join(''))
  row(['map', 'tokens', 'budget', 'source', 'ratio', 'files', 'no note'])
  for (const { file, text } of maps) {
    const mapDir = dirname(file)
    const region = [...text.matchAll(REGION)].find((m) => m[1] === 'files')
    const covered = region ? sources(mapDir, region[2].trim().split(' ')) : []
    const source = tokens(covered.map((f) => readFileSync(f, 'utf8')).join(''))
    const rows = region ? region[3].split('\n').filter((l) => l.startsWith('- ')) : []
    const cost = tokens(text)
    row([
      relative(ROOT, file),
      cost,
      `${Math.round((cost / MAX_TOKENS) * 100)}%`,
      source || '-',
      source ? `${Math.round((cost / source) * 100)}%` : '-',
      rows.length || '-',
      rows.filter((l) => !/^- \S+(?: \([^)]*\))?: /.test(l)).length || '-',
    ])
  }
  console.log('\nmost expensive sections')
  maps
    .flatMap(({ file, text }) =>
      text.split(/^(?=## )/m).map((s) => ({ name: `${relative(ROOT, file)} ${s.split('\n')[0]}`, cost: tokens(s) })),
    )
    .sort((a, b) => b.cost - a.cost)
    .slice(0, 8)
    .forEach((s) => console.log(`${String(s.cost).padStart(6)}  ${s.name}`))
  console.log(`\ntokens are estimated as characters / ${CHARS_PER_TOKEN}`)
}

if (existsSync(process.argv[1]) && realpathSync(process.argv[1]) === import.meta.filename) {
  const check = process.argv.includes('--check')
  const problems = []
  const maps = walk(ROOT, (name) => name === 'MAP.md').map((file) => {
    const before = readFileSync(file, 'utf8')
    const text = render(dirname(file), before)
    for (const [key, note] of lostNotes(before, text)) {
      console.log(`${relative(ROOT, file)}: dropped note of ${key}: ${note}`)
    }
    if (text !== before) {
      if (check) problems.push(`${relative(ROOT, file)}: out of date, run pnpm map`)
      else {
        writeFileSync(file, text)
        console.log(`updated ${relative(ROOT, file)}`)
      }
    }
    return { file, text }
  })
  if (process.argv.includes('--profile')) profile(maps)
  for (const { file, text } of maps) {
    for (const problem of prose(text)) {
      problems.push(`${relative(ROOT, file)}: ${problem}; how it works goes to architecture/, a rule to lint, a test or a comment`)
    }
    if (tokens(text) > MAX_TOKENS) {
      problems.push(`${relative(ROOT, file)}: ~${tokens(text)} tokens, budget is ${MAX_TOKENS}; split it or shorten notes`)
    }
  }
  if (problems.length) {
    console.error(problems.join('\n'))
    process.exitCode = 1
  } else {
    console.log(`${maps.length} maps ok`)
  }
}
