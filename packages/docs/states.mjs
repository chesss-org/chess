import { execFileSync } from 'node:child_process'
import { existsSync, readFileSync, realpathSync } from 'node:fs'
import { join, resolve } from 'node:path'

const ROOT = resolve(import.meta.dirname, '../..')
const PAGE = 'docs/state-machines.md'
const GAME_TYPES = 'apps/backend/game-svc/src/domain/game/entities/game/game.types.ts'
const GAME_ENTITY = 'apps/backend/game-svc/src/domain/game/entities/game/game.entity.ts'
const EVENTS = 'packages/contract/src/socket/events.ts'
const PAYMENTS = 'apps/backend/api/src/payments/payments.service.ts'

const MOVES_BET = /heldBet\.(create|update|upsert|delete)|"HeldBet"|\bbets\.(hold|release)\(|\breturnBets\(/
const MOVES_PAYMENT = /\.payment\.(create|update|upsert|delete)|payment_status|checkout\.sessions\.create\(/

const all = (text, pattern) => [...text.matchAll(pattern)].map((m) => m[1])

const section = (page, title) => page.split(/^(?=#{2,3} )/m).find((s) => s.startsWith(`${title}\n`)) ?? ''

const firstColumn = (text) => all(text, /^\| `(\w+)` \|/gm)

const arrows = (text) => [...text.matchAll(/^ +(\S+) --> (\S+): (\w+)$/gm)].map(([, , to, label]) => `${label} -> ${to}`)

const linkedFiles = (text) => all(text, /\]\(\.\.\/([^)]+\.ts)\)/g)

// "start -> active" for every method of Game that sets the status.
export const statusMethods = (entity) => {
  const initial = all(entity, /^ {2}status: GameStatus = '(\w+)'/gm).map((state) => `constructor -> ${state}`)
  const methods = entity.split(/^ {2}(?=\w[^\n]*\()/m).flatMap((method) => {
    const name = method.match(/^(?:(?:public|private|async) )*(\w+)\(/)?.[1]
    return all(method, /this\.status = '(\w+)'/g).map((state) => `${name} -> ${state}`)
  })
  return [...initial, ...methods]
}

const compare = (what, inPage, inCode) => {
  if (!inCode.length) return [`${what}: nothing found in the code, update packages/docs/states.mjs`]
  return [
    ...inCode.filter((x) => !inPage.includes(x)).map((x) => `${what}: ${x} is in the code, not on the page`),
    ...inPage.filter((x) => !inCode.includes(x)).map((x) => `${what}: ${x} is on the page, not in the code`),
  ]
}

// code maps the path of each backend source file to its text.
export const checkStates = (page, code) => {
  const filesWith = (pattern) => [...code.keys()].filter((file) => pattern.test(code.get(file)))
  const game = section(page, '## Game')
  const bet = section(page, '## Bet')
  const payment = section(page, '## Payment')
  const statuses = code.get(GAME_TYPES).match(/type GameStatus =([^;]+);/)?.[1] ?? ''
  const reasons = code.get(EVENTS).match(/enum GameEnd \{([^}]+)\}/)?.[1] ?? ''

  return [
    ...compare('game state', firstColumn(game), all(statuses, /'(\w+)'/g)),
    ...compare('game move', arrows(game), statusMethods(code.get(GAME_ENTITY))),
    ...compare('end reason', firstColumn(section(page, '### End reasons')), all(reasons, /'(\w+)'/g)),
    ...compare('file that moves a bet', linkedFiles(bet), filesWith(MOVES_BET)),
    ...compare('file that moves a payment', linkedFiles(payment), filesWith(MOVES_PAYMENT)),
    ...compare('Stripe event', all(payment, /`(checkout\.[\w.]+)`/g), all(code.get(PAYMENTS), /case '([\w.]+)'/g)),
  ]
}

if (existsSync(process.argv[1]) && realpathSync(process.argv[1]) === import.meta.filename) {
  const files = execFileSync('git', ['ls-files', '--cached', '--others', '--exclude-standard', 'apps/backend/*/src/*.ts', EVENTS], {
    cwd: ROOT,
    encoding: 'utf8',
  })
    .split('\n')
    .filter((f) => f && existsSync(join(ROOT, f)))
  const code = new Map(files.map((f) => [f, readFileSync(join(ROOT, f), 'utf8')]))
  const problems = checkStates(readFileSync(join(ROOT, PAGE), 'utf8'), code)
  if (problems.length) {
    console.error(problems.map((p) => `${PAGE}: ${p}`).join('\n'))
    process.exitCode = 1
  } else {
    console.log(`${PAGE}: states match the code`)
  }
}
