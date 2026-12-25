import { execFileSync } from 'node:child_process'
import { existsSync, readFileSync, realpathSync } from 'node:fs'
import { dirname, join, normalize, resolve } from 'node:path'
import { parseContext } from './context.mjs'

const ROOT = resolve(import.meta.dirname, '../..')
const ENTRY = 'CLAUDE.md'
const CONTEXT = 'context.yaml'
const ADR_SECTIONS = [
  'Context and Problem Statement',
  'Decision Drivers',
  'Considered Options',
  'Decision Outcome',
  'More Information',
]
const NFR_SECTIONS = ['Requirement', 'Acceptance criteria', 'How we check it']
const RFC_SECTIONS = ['Problem', 'Proposal', 'Alternatives', 'Open questions']
const DESIGN_SECTIONS = ['Goal', 'Decisions', 'Requirements', 'Design', 'Plan']
// The section names of arc42, https://arc42.org/overview
const ARC42_SECTIONS = [
  '1. Introduction & Goals',
  '2. Constraints',
  '3. Context & Scope',
  '4. Solution Strategy',
  '5. Building Block View',
  '6. Runtime View',
  '7. Deployment View',
  '8. Crosscutting Concepts',
  '9. Architectural Decisions',
  '10. Quality Requirements',
  '11. Risks & Technical Debt',
  '12. Glossary',
]
const RFC_LINE = /^RFC: (none, .+|\[\d{4}\]\(\.\.\/rfc\/\d{4}-[a-z0-9-]+\.md\).*)$/m
// One question, so exactly one question mark, at the end.
const QUESTION = /^---\n(?:.*\n)*?question: ([^?\n]+\?)\n(?:.*\n)*?---\n/
const TYPES = [
  { match: /^docs\/standard\.md$/ },
  { match: /^docs\/architecture\.md$/, sections: ARC42_SECTIONS },
  { match: /^docs\/abstraction-levels\.md$/ },
  { match: /^\.claude\//, free: true },
  { match: /^docs\/adr\/\d{4}-[a-z0-9-]+\.md$/, sections: ADR_SECTIONS, inContext: true, rfcLine: true },
  { match: /^docs\/nfr\/\d{4}-[a-z0-9-]+\.md$/, sections: NFR_SECTIONS, inContext: true },
  { match: /^docs\/rfc\/\d{4}-[a-z0-9-]+\.md$/, sections: RFC_SECTIONS, standalone: true },
  { match: /^docs\/design\/\d{4}-[a-z0-9-]+\.md$/, sections: DESIGN_SECTIONS, standalone: true },
  { match: /^docs\/domain-rules\.md$/, inContext: true },
  { match: /^docs\/compatibility\.md$/, inContext: true },
  { match: /^docs\/state-machines\.md$/, inContext: true },
  { match: /^docs\/reference\/api\.md$/ },
  { match: /(^|\/)CLAUDE\.md$/, manyQuestions: true },
  { match: /(^|\/)MAP\.md$/ },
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

const typeOf = (path) => TYPES.find((t) => t.match.test(path))

export const validate = ({ docs, files, exists, packages, context, flows }) => {
  const problems = [...context.problems]
  const contextPaths = context.items.filter((i) => i.list !== 'flows').map((i) => i.value)
  const edges = new Map()
  const questions = new Map()
  const suffixes = new Set(
    files.flatMap((f) => {
      const parts = f.split('/')
      return parts.map((_, i) => parts.slice(i).join('/'))
    }),
  )

  for (const [path, text] of docs) {
    const type = typeOf(path)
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
    if (!type.manyQuestions) {
      const question = text.match(QUESTION)?.[1]
      if (!question) problems.push(`${path}: needs one question in its header, "question: ...?"`)
      else if (questions.has(question)) problems.push(`${path}: ${questions.get(question)} already answers "${question}"`)
      else questions.set(question, path)
    }
    const titles = headings(text)
    if (titles.filter((h) => h.level === 1).length !== 1) problems.push(`${path}: needs exactly one # title`)
    for (const section of type.sections ?? []) {
      if (!titles.some((h) => h.text === section)) problems.push(`${path}: missing section "${section}"`)
    }
    if (type.rfcLine && !RFC_LINE.test(text)) {
      problems.push(`${path}: needs a line "RFC: [NNNN](../rfc/NNNN-title.md)" or "RFC: none, <why>"`)
    }
    if (type.inContext && !contextPaths.includes(path)) problems.push(`${path}: not listed in ${CONTEXT}`)
  }

  for (const { topic, list, value } of context.items) {
    const known = list === 'flows' ? flows.includes(value) : exists(value)
    if (!known) problems.push(`${CONTEXT}: ${topic}: no such ${list === 'flows' ? 'flow' : 'path'} ${value}`)
  }

  const reached = new Set()
  const queue = [ENTRY, ...contextPaths]
  while (queue.length) {
    const path = queue.pop()
    if (reached.has(path)) continue
    reached.add(path)
    queue.push(...(edges.get(path) ?? []))
  }
  for (const path of docs.keys()) {
    if (!path.startsWith('.claude/') && !typeOf(path)?.standalone && !reached.has(path)) problems.push(`${path}: not reachable from ${ENTRY}`)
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
    context: parseContext(readFileSync(join(ROOT, CONTEXT), 'utf8')),
    flows: [...readFileSync(join(ROOT, 'architecture/views.c4'), 'utf8').matchAll(/dynamic view (\w+)/g)].map((m) => m[1]),
    exists: (f) => f.startsWith('..') || existsSync(join(ROOT, f)),
  })
  if (problems.length) {
    console.error(problems.join('\n'))
    process.exitCode = 1
  } else {
    console.log(`${docs.size} documents ok, all reachable from ${ENTRY}`)
  }
}
