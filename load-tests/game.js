// NFR-0002: docs/nfr/0002-fast-moves-under-load.md
import { Rate, Trend } from 'k6/metrics'
import { Emit, Game, Lobby, User } from '../packages/contract/src/socket/events.ts'
import { connect } from './player.js'

const GAMES_PER_SECOND = Number(__ENV.GAMES_PER_SECOND ?? 15)
const MOVES = 20
const PAUSE_MS = 1000
const GAME_TIMEOUT_MS = 30_000

// Knights go out and back, so a game can last any number of moves.
const KNIGHT_CELLS = ['c3', 'c6', 'b1', 'b8']

const moveTime = new Trend('move_time', true)
const gamesFinished = new Rate('games_finished')

export const options = {
  scenarios: {
    games: {
      executor: 'constant-arrival-rate',
      rate: GAMES_PER_SECOND,
      duration: '40s',
      preAllocatedVUs: GAMES_PER_SECOND * 30,
      gracefulStop: '30s',
    },
  },
  thresholds: {
    move_time: ['p(95)<100', 'p(99)<250'],
    games_finished: ['rate>0.99'],
    dropped_iterations: ['count==0'],
  },
}

export default function playGame() {
  const white = connect()
  const black = connect()
  let connected = 0
  let whiteId
  let gameId
  let moves = 0
  let sentAt
  let nextMove

  const finish = (ok) => {
    clearTimeout(timeout)
    clearTimeout(nextMove)
    gamesFinished.add(ok)
    white.close()
    black.close()
  }
  const timeout = setTimeout(() => finish(false), GAME_TIMEOUT_MS)

  const move = () => {
    const player = moves % 2 === 0 ? white : black
    sentAt = Date.now()
    player.emit(Emit.figureMove, { gameId, figure: 'K1', cell: KNIGHT_CELLS[moves % 4] })
  }
  const onMove = () => {
    moveTime.add(Date.now() - sentAt)
    moves += 1
    if (moves < MOVES) nextMove = setTimeout(move, PAUSE_MS)
    else white.emit(Emit.surrender, { gameId })
  }

  // Black must be connected before white creates the game, or it misses the lobby event.
  const createGame = () => {
    connected += 1
    if (connected === 2) white.emit(Emit.createGame, { side: 'w', time: 600_000, timeIncrement: 0, bet: 0 })
  }
  white.on(User.anonymousToken, ({ userId }) => {
    whiteId = userId
    white.emit(Emit.lobbySubscribe)
  })
  black.on(User.anonymousToken, () => black.emit(Emit.lobbySubscribe))
  white.on(Lobby.update, createGame)
  black.on(Lobby.update, createGame)
  black.on(Lobby.added, ({ id, players }) => {
    if (players[0].userId !== whiteId) return
    gameId = id
    black.emit(Emit.gameJoin, { gameId })
  })
  white.on(Game.init, () => white.emit(Emit.lobbyUnsubscribe))
  black.on(Game.init, () => {
    black.emit(Emit.lobbyUnsubscribe)
    move()
  })

  // Each move is timed on the opponent's socket.
  white.on(Game.boardUpdate, ({ update }) => update.side === 'b' && onMove())
  black.on(Game.boardUpdate, ({ update }) => update.side === 'w' && onMove())
  black.on(Game.end, () => finish(true))
}
