import { execFileSync } from 'node:child_process'
import { existsSync, readFileSync, realpathSync } from 'node:fs'
import { join, resolve } from 'node:path'

const ROOT = resolve(import.meta.dirname, '../..')
const LINK_TIMEOUT_MS = 10_000
// Plans may name events that do not exist yet.
const PLAN = /^docs\/(design|rfc)\//

// The same limit is written in an NFR and in the tool that checks it.
const NFR_1 = 'docs/nfr/0001-fast-first-load.md'
const NFR_2 = 'docs/nfr/0002-fast-moves-under-load.md'
const LOAD_TEST = 'load-tests/game.js'
const LIMITS = [
  { doc: NFR_1, says: /at most .*?\(([\d,]+) bytes\)/, file: 'apps/frontend/lighthouserc.yml', has: /total:size: .*maxNumericValue: (\d+)/ },
  { doc: NFR_1, says: /within ([\d,]+) ms/, file: 'apps/frontend/lighthouserc.yml', has: /largest-contentful-paint: .*maxNumericValue: (\d+)/ },
  { doc: NFR_2, says: /load is (\d+) new games per second/, file: LOAD_TEST, has: /GAMES_PER_SECOND \?\? (\d+)/ },
  { doc: NFR_2, says: /Each game has (\d+) moves/, file: LOAD_TEST, has: /MOVES = (\d+)/ },
  { doc: NFR_2, says: /under (\d+) ms for 95%/, file: LOAD_TEST, has: /p\(95\)<(\d+)/ },
  { doc: NFR_2, says: /under (\d+) ms for 99%/, file: LOAD_TEST, has: /p\(99\)<(\d+)/ },
  { doc: NFR_2, says: /More than (\d+)% of games/, file: LOAD_TEST, has: /rate>0\.(\d+)/ },
]

const unique = (text, pattern) => [...new Set([...text.matchAll(pattern)].map((m) => m[1]))]

export const missingCommits = (text, commitExists) =>
  unique(text, /`([0-9a-f]{7,40})`/g)
    .filter((hash) => /\d/.test(hash) && !commitExists(hash))
    .map((hash) => `no such commit ${hash}`)

export const missingNames = (text, code) =>
  unique(text, /\b((?:game|lobby|user):[a-z][\w-]+)/g)
    .filter((name) => !code.includes(name))
    .map((name) => `${name} is not in the code`)

// The OpenTelemetry SDK reads OTEL_* itself.
export const unusedEnv = (sample, code) =>
  unique(sample, /^([A-Z][A-Z_]*)=/gm)
    .filter((name) => !name.startsWith('OTEL_') && !new RegExp(`\\b${name}\\b`).test(code))
    .map((name) => `${name} is not used in the code`)

export const wrongLimits = (read, limits = LIMITS) =>
  limits.flatMap(({ doc, says, file, has }) => {
    const [written, real] = [read(doc).match(says)?.[1].replace(/,/g, ''), read(file).match(has)?.[1]]
    if (written && written === real) return []
    return [`${doc}: says ${written ?? `nothing like ${says}`}, but ${file} has ${real ?? `nothing like ${has}`}`]
  })

// Only a clear "not found" counts, so a slow or blocked site does not fail the check.
const isGone = async (url) => {
  try {
    const { status } = await fetch(url, { signal: AbortSignal.timeout(LINK_TIMEOUT_MS) })
    return status === 404 || status === 410
  } catch {
    return false
  }
}

const git = (...args) => execFileSync('git', args, { cwd: ROOT, encoding: 'utf8', stdio: ['ignore', 'pipe', 'ignore'] }).trim()

const commitExists = (hash) => {
  try {
    git('cat-file', '-e', `${hash}^{commit}`)
    return true
  } catch {
    return false
  }
}

if (existsSync(process.argv[1]) && realpathSync(process.argv[1]) === import.meta.filename) {
  const read = (file) => readFileSync(join(ROOT, file), 'utf8')
  const files = git('ls-files', '--cached', '--others', '--exclude-standard')
    .split('\n')
    .filter((f) => existsSync(join(ROOT, f)))
  const docs = files.filter((f) => /\.(md|c4)$/.test(f))
  const codeIn = (...dirs) =>
    files
      .filter((f) => dirs.some((dir) => f.startsWith(dir)) && /\.(ts|prisma|proto)$/.test(f))
      .map(read)
      .join('\n')
  const allCode = codeIn('apps/', 'packages/')
  const isShallow = git('rev-parse', '--is-shallow-repository') === 'true'

  const problems = wrongLimits(read)
  for (const doc of docs) {
    const text = read(doc)
    const found = [...(PLAN.test(doc) ? [] : missingNames(text, allCode)), ...(isShallow ? [] : missingCommits(text, commitExists))]
    const urls = doc.endsWith('.md') ? unique(text, /\]\((https?:\/\/[^)\s]+)\)/g) : []
    const gone = await Promise.all(urls.map(isGone))
    found.push(...urls.filter((_, i) => gone[i]).map((url) => `dead link ${url}`))
    problems.push(...found.map((problem) => `${doc}: ${problem}`))
  }
  for (const sample of files.filter((f) => f.endsWith('.env.sample'))) {
    const app = sample.replace('.env.sample', '')
    problems.push(...unusedEnv(read(sample), codeIn(app, 'packages/backend-kit/')).map((p) => `${sample}: ${p}`))
  }

  if (isShallow) console.log('shallow clone: commits are not checked, run git fetch --unshallow')
  if (problems.length) {
    console.error(problems.join('\n'))
    process.exitCode = 1
  } else {
    console.log(`facts in ${docs.length} documents match the code`)
  }
}
