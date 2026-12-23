import { execFileSync } from 'node:child_process'
import { existsSync, readFileSync, realpathSync } from 'node:fs'
import { dirname, join, normalize, resolve } from 'node:path'

const ROOT = resolve(import.meta.dirname, '../..')
const ENTRY = 'CLAUDE.md'
const ADR_SECTIONS = [
  'Context and Problem Statement',
  'Decision Drivers',
  'Considered Options',
  'Decision Outcome',
  'More Information',
]
const NFR_SECTIONS = ['Requirement', 'Acceptance criteria', 'How we check it']
const TYPES = [
  { match: /^\.claude\//, free: true },
  { match: /^docs\/adr\/\d{4}-[a-z0-9-]+\.md$/, sections: ADR_SECTIONS },
  { match: /^docs\/nfr\/\d{4}-[a-z0-9-]+\.md$/, sections: NFR_SECTIONS },
  { match: /(^|\/)(CLAUDE|MAP)\.md$/ },
]
const CODE_PATH = /^(?:\.{1,2}\/)*([\w.][\w@.-]*(?:\/[\w@.-]+)*\.(?:ts|mjs|c4|css|prisma|proto))$/

const prose = (text) => text.replace(/^```[\s\S]*?^```/gm, '')

export const slug = (heading) =>
  heading
    .toLowerCase()
    .replace(/\[([^\]]*)\]\([^)]*\)/g, '$1')
    .replace(/[^\p{L}\p{N}\s_-]/gu, '')
    .trim()
    .replace(/\s/g, '-')

const headings = (text) => [...prose(text).matchAll(/^(#+) (.+)$/gm)].map((m) => ({ level: m[1].length, text: m[2].trim() }))

const links = (text) =>
  [...prose(text).replace(/`[^`\n]*`/g, '').matchAll(/\]\(([^)\s]+)\)/g)].map((m) => m[1]).filter((l) => !/^[a-z]+:/i.test(l))

export const validate = ({ docs, files, exists, packages }) => {
  const problems = []
  const edges = new Map()
  const suffixes = new Set(
    files.flatMap((f) => {
      const parts = f.split('/')
      return parts.map((_, i) => parts.slice(i).join('/'))
    }),
  )

  for (const [path, text] of docs) {
    const type = TYPES.find((t) => t.match.test(path))
    if (!type) {
      problems.push(`${path}: unknown document type, see ${ENTRY}`)
      continue
    }
    const targets = []
    for (const link of links(text)) {
      const [target, anchor] = link.split('#')
      const file = target ? normalize(join(dirname(path), target)) : path
      if (!exists(file)) {
        problems.push(`${path}: dead link ${link}`)
        continue
      }
      targets.push(file)
      if (anchor && docs.has(file) && !headings(docs.get(file)).some((h) => slug(h.text) === anchor)) {
        problems.push(`${path}: dead anchor ${link}`)
      }
    }
    edges.set(path, targets)

    for (const code of new Set([...prose(text).matchAll(/`([^`\n]+)`/g)].map((m) => m[1]))) {
      const file = code.match(CODE_PATH)?.[1]
      if (file && !suffixes.has(file)) problems.push(`${path}: no such file ${code}`)
    }
    if (type.free) continue
    const titles = headings(text)
    if (titles.filter((h) => h.level === 1).length !== 1) problems.push(`${path}: needs exactly one # title`)
    for (const section of type.sections ?? []) {
      if (!titles.some((h) => h.text === section)) problems.push(`${path}: missing section "${section}"`)
    }
  }

  const reached = new Set()
  const queue = [ENTRY]
  while (queue.length) {
    const path = queue.pop()
    if (reached.has(path)) continue
    reached.add(path)
    queue.push(...(edges.get(path) ?? []))
  }
  for (const path of docs.keys()) {
    if (!path.startsWith('.claude/') && !reached.has(path)) problems.push(`${path}: not reachable from ${ENTRY}`)
  }
  for (const dir of packages) {
    if (!docs.has(`${dir}/MAP.md`)) problems.push(`${dir}: has src/ but no MAP.md`)
  }
  return problems
}

if (existsSync(process.argv[1]) && realpathSync(process.argv[1]) === import.meta.filename) {
  const files = execFileSync('git', ['ls-files', '--cached', '--others', '--exclude-standard'], {
    cwd: ROOT,
    encoding: 'utf8',
  })
    .split('\n')
    .filter((f) => f && existsSync(join(ROOT, f)))
  const docs = new Map(
    files.filter((f) => f.endsWith('.md')).map((f) => [f, readFileSync(join(ROOT, f), 'utf8')]),
  )
  const packages = files
    .filter((f) => f.endsWith('/package.json'))
    .map((f) => dirname(f))
    .filter((dir) => existsSync(join(ROOT, dir, 'src')))
  const problems = validate({
    docs,
    files,
    packages,
    exists: (f) => f.startsWith('..') || existsSync(join(ROOT, f)),
  })
  if (problems.length) {
    console.error(problems.join('\n'))
    process.exitCode = 1
  } else {
    console.log(`${docs.size} documents ok, all reachable from ${ENTRY}`)
  }
}
