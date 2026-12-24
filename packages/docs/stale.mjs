import { execFileSync } from 'node:child_process'
import { readFileSync } from 'node:fs'
import { join, resolve } from 'node:path'
import { parseContext } from './context.mjs'

// Lists topics whose code changed after the commit that last touched their `reviewed` line.
const ROOT = resolve(import.meta.dirname, '../..')
const CONTEXT = 'context.yaml'
const UNCOMMITTED = /^0+$/

const git = (...args) => execFileSync('git', args, { cwd: ROOT, encoding: 'utf8' }).trim()

const { items, reviewed } = parseContext(readFileSync(join(ROOT, CONTEXT), 'utf8'))

if (git('rev-parse', '--is-shallow-repository') === 'true') {
  console.log('shallow clone: ages are not checked, run git fetch --unshallow')
} else {
  const warn = process.env.GITHUB_ACTIONS ? '::warning::' : ''
  let outdated = 0
  for (const [topic, line] of reviewed) {
    const [commit] = git('blame', '--porcelain', '-L', `${line},${line}`, CONTEXT).split(' ')
    if (UNCOMMITTED.test(commit)) continue
    const code = items.filter((i) => i.topic === topic && i.list === 'code').map((i) => i.value)
    const newer = git('log', '--no-merges', '--format=%h %s', `${commit}..HEAD`, '--', ...code)
    if (!newer) continue
    outdated += 1
    console.log(`${warn}${topic}: code changed since the last review, run /docs-review ${topic}: ${newer.replace(/\n/g, '; ')}`)
  }
  console.log(`${outdated} of ${reviewed.size} topics need a review`)
}
