import assert from 'node:assert/strict'
import { test } from 'node:test'
import { checkStates, statusMethods } from './states.mjs'

const ENTITY = 'apps/backend/game-svc/src/domain/game/entities/game/game.entity.ts'
const TYPES = 'apps/backend/game-svc/src/domain/game/entities/game/game.types.ts'
const EVENTS = 'packages/contract/src/socket/events.ts'
const PAYMENTS = 'apps/backend/api/src/payments/payments.service.ts'

const entity = `class Game {
  status: GameStatus = 'lobby';

  public start(now = Date.now()): void {
    this.status = 'active';
  }
}
`
const code = {
  [ENTITY]: entity,
  [TYPES]: "type GameStatus = 'lobby' | 'active';",
  [EVENTS]: "enum GameEnd {\n  mate = 'mate',\n}",
  [PAYMENTS]: "if (session.payment_status === 'paid') {}\ncase 'checkout.session.completed':",
  'bets.ts': 'await this.bets.hold(gameId)',
}
const page = `# States

## Game

  [*] --> lobby: constructor
  lobby --> active: start

| \`lobby\` | Listed |
| \`active\` | Running |

### End reasons

| \`mate\` | A move |

## Bet

[bets](../bets.ts)

## Payment

[payments](../${PAYMENTS}) on \`checkout.session.completed\`
`
const check = (changed = {}) => checkStates(page, new Map(Object.entries({ ...code, ...changed }))).join('\n')

test('reads which method sets which status', () => {
  assert.deepEqual(statusMethods(entity), ['constructor -> lobby', 'start -> active'])
})

test('accepts a page that matches the code', () => {
  assert.equal(check(), '')
})

test('reports a game state, move or end reason that differs', () => {
  assert.match(check({ [TYPES]: "type GameStatus = 'lobby' | 'active' | 'paused';" }), /game state: paused is in the code/)
  assert.match(check({ [ENTITY]: entity.replace('start(', 'begin(') }), /game move: begin -> active is in the code.*\n.*start -> active is on the page/)
  assert.match(check({ [EVENTS]: "enum GameEnd {\n  mate = 'mate',\n  draw = 'draw',\n}" }), /end reason: draw is in the code/)
})

test('reports a file that moves a bet or a payment', () => {
  assert.match(check({ 'new.ts': 'returnBets(prisma, id)' }), /moves a bet: new.ts is in the code/)
  assert.match(check({ 'new.ts': 'tx.payment.create({})' }), /moves a payment: new.ts is in the code/)
  assert.match(check({ 'bets.ts': '' }), /moves a bet: nothing found in the code/)
})

test('reports a Stripe event the page does not name', () => {
  assert.match(check({ [PAYMENTS]: `${code[PAYMENTS]}\ncase 'checkout.session.expired':` }), /Stripe event: checkout.session.expired is in the code/)
})
