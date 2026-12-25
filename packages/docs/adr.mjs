import { readFileSync, readdirSync, realpathSync } from 'node:fs'
import { join } from 'node:path'

const STATUSES = ['proposed', 'accepted', 'superseded']

// The level names are the bold cells of the table in docs/abstraction-levels.md.
export const levelNames = (page) => [...page.matchAll(/^\| \*\*(.+?)\*\* \|/gm)].map((m) => m[1])

export const parse = (file, text) => {
  const head = text.match(/^---\r?\n([\s\S]*?)\r?\n---/)?.[1] ?? ''
  const field = (name) => head.match(new RegExp(`^${name}:(.*)$`, 'm'))?.[1].trim() ?? ''
  const ids = (name) => field(name).match(/[^\s,[\]]+/g) ?? []
  return {
    id: file.slice(0, 4),
    title: text.match(/^# \d{4}\. (.+)$/m)?.[1].trim() ?? file,
    status: field('status'),
    levels: field('levels').replace(/[[\]]/g, '').split(',').map((l) => l.trim()).filter(Boolean),
    dependsOn: ids('depends-on'),
    supersedes: ids('supersedes'),
  }
}

export const evaluate = (adrs, knownLevels) => {
  const errors = []
  const byId = new Map()
  const replacedBy = new Map()
  const sorted = [...adrs].sort((a, b) => a.id.localeCompare(b.id))

  for (const adr of sorted) {
    if (byId.has(adr.id)) errors.push(`${adr.id}: number is used twice`)
    if (!STATUSES.includes(adr.status)) {
      errors.push(`${adr.id}: status "${adr.status}" is not one of ${STATUSES.join(', ')}`)
    }
    if (!adr.levels.length) errors.push(`${adr.id}: needs a line "levels: [...]"`)
    for (const level of adr.levels) {
      if (!knownLevels.includes(level)) errors.push(`${adr.id}: level "${level}" is not in docs/abstraction-levels.md`)
    }
    for (const ref of [...adr.dependsOn, ...adr.supersedes]) {
      if (!byId.has(ref) || ref === adr.id) errors.push(`${adr.id}: ${ref} is not an earlier ADR`)
    }
    if (adr.status === 'accepted') {
      for (const ref of adr.supersedes) replacedBy.set(ref, adr.id)
    }
    byId.set(adr.id, adr)
  }

  const verdicts = new Map()
  for (const adr of sorted) {
    const replacement = replacedBy.get(adr.id)
    if (replacement && adr.status !== 'superseded') {
      errors.push(`${adr.id}: replaced by ${replacement} but its status is ${adr.status}`)
    }
    if (!replacement && adr.status === 'superseded') {
      errors.push(`${adr.id}: superseded, but no accepted ADR supersedes it`)
    }
    const broken = adr.dependsOn.filter((ref) => verdicts.get(ref)?.state !== 'in charge')
    if (adr.status !== 'accepted') {
      verdicts.set(adr.id, { state: adr.status, note: replacement ? `by ${replacement}` : '' })
    } else if (broken.length) {
      verdicts.set(adr.id, {
        state: 'needs review',
        note: `depends on ${broken.map((ref) => `${ref} (${verdicts.get(ref)?.state ?? 'missing'})`).join(', ')}`,
      })
    } else {
      verdicts.set(adr.id, { state: 'in charge', note: '' })
    }
  }
  return { errors, adrs: sorted.map((adr) => ({ ...adr, ...verdicts.get(adr.id) })) }
}

export const graph = (adrs) =>
  [
    'flowchart TB',
    ...adrs.map((a) => `  a${a.id}["${a.id} ${a.title.replace(/"/g, "'")}<br/>${a.state}"]`),
    ...adrs.flatMap((a) => a.dependsOn.map((ref) => `  a${ref} --> a${a.id}`)),
    ...adrs.flatMap((a) => a.supersedes.map((ref) => `  a${a.id} -. supersedes .-> a${ref}`)),
  ].join('\n')

if (realpathSync(process.argv[1]) === import.meta.filename) {
  const docs = join(import.meta.dirname, '../../docs')
  const dir = join(docs, 'adr')
  const result = evaluate(
    readdirSync(dir)
      .filter((f) => /^\d{4}-.+\.md$/.test(f))
      .map((f) => parse(f, readFileSync(join(dir, f), 'utf8'))),
    levelNames(readFileSync(join(docs, 'abstraction-levels.md'), 'utf8')),
  )
  if (process.argv.includes('--graph')) {
    console.log(graph(result.adrs))
  } else {
    for (const a of result.adrs) {
      console.log(`${a.id}  ${[a.state, a.note].filter(Boolean).join(' ')}  ${a.title}  [${a.levels.join(', ')}]`)
    }
  }
  if (result.errors.length) {
    console.error(`\n${result.errors.join('\n')}`)
    process.exitCode = 1
  }
}
