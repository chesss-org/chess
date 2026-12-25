import { existsSync, readFileSync, realpathSync } from 'node:fs'
import { dirname, join, resolve } from 'node:path'

const ROOT = resolve(import.meta.dirname, '../..')
const PAGE = 'docs/domain-rules.md'

const escape = (text) => text.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')

// it.skip and it.todo do not match: a test that does not run protects nothing.
const hasTest = (code, title) => new RegExp(`^\\s*(it|test)\\(\\s*(['"\`])${escape(title)}\\2`, 'm').test(code)

// read returns the text of a file linked from the page, or undefined.
export const checkRules = (page, read) => {
  const problems = []
  const ids = new Set()
  const rules = page.split(/^- /m).slice(1)
  if (!rules.length) problems.push('no rules found')
  for (const rule of rules) {
    const id = rule.match(/^\*\*([A-Z]+-\d+)\*\* /)?.[1]
    if (!id) {
      problems.push(`rule without an id: "${rule.split('\n')[0]}"`)
      continue
    }
    if (ids.has(id)) problems.push(`${id}: used twice`)
    ids.add(id)

    const tests = [...rule.matchAll(/^ {2}- Test: (.*)$/gm)].map((m) => m[1])
    if (!tests.length && !/^ {2}- Gap: /m.test(rule)) problems.push(`${id}: needs a "Test:" or a "Gap:" line`)
    for (const line of tests) {
      const file = line.match(/\]\(([^)]+)\)/)?.[1]
      const titles = [...line.matchAll(/`([^`]+)`/g)].map((m) => m[1])
      const code = file && read(file)
      if (!code || !titles.length) problems.push(`${id}: a "Test:" line needs a link to a test file and test names`)
      else for (const title of titles) if (!hasTest(code, title)) problems.push(`${id}: no test "${title}" in ${file}`)
    }
  }
  return problems
}

if (existsSync(process.argv[1]) && realpathSync(process.argv[1]) === import.meta.filename) {
  const read = (link) => {
    const file = join(ROOT, dirname(PAGE), link)
    return existsSync(file) ? readFileSync(file, 'utf8') : undefined
  }
  const problems = checkRules(readFileSync(join(ROOT, PAGE), 'utf8'), read)
  if (problems.length) {
    console.error(problems.map((p) => `${PAGE}: ${p}`).join('\n'))
    process.exitCode = 1
  } else {
    console.log(`${PAGE}: every rule names a real test or a gap`)
  }
}
