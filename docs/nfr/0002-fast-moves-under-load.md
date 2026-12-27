---
question: How fast must a move arrive when many games run?
status: proposed
date: 2026-12-24
category: performance efficiency
---

# NFR-0002: Fast moves under load

## Requirement

With 300 games running at once, a player sees the opponent's move without a noticeable delay, and no game gets stuck.

## Acceptance criteria

The load is 15 new games per second. Each game has 20 moves, one second apart, so about 300 games and 600 sockets are open at once. One core process and one game-svc process serve them.

- From sending a move to the opponent's socket receiving it takes under 100 ms for 95% of moves, and under 250 ms for 99%.
- More than 99% of games are played to the end.

All numbers are proposals. The time excludes the player's own network, because k6 runs next to the services.

## How we check it

The `NFR-0002 Fast moves under load` job in [CI](../../.github/workflows/ci.yml) plays the games with k6 and fails when a limit is exceeded. It runs only on pushes to `main`, on the owner's Mac as a self-hosted runner, so a slowdown shows up after the merge, not in the pull request. The Mac must be on, with Docker running and k6 installed; otherwise the job waits or fails. k6 itself runs outside Docker, because connections through Docker Desktop's network timed out and failed games. The limits are the `thresholds` in [game.js](../../load-tests/game.js).

To run it locally, install k6 once with `brew install k6`, start core and game-svc, then run `pnpm test:load`. `GAMES_PER_SECOND=30 pnpm test:load` doubles the load.

Measured on 2026-12-24, with k6 and the services sharing one 4-core Linux machine:

| New games per second | Moves, 95% under | Games finished |
| --- | --- | --- |
| 5 | 10 ms | 100% |
| 15 | 23 ms | 100% |
| 30 | 1,650 ms | 31% |
| 45 | 5,890 ms | 0% |

The Mac runner passes at 15 with 95% of moves under 10 ms. GitHub's own runner was too slow for this load: at 15 new games per second it needed 315 ms for 95% of moves. At 45 the core process used a full CPU core. Every new or started game was announced to every open socket then, so this traffic grew with players times new games. The test does not cover signed-in players, bets, several core pods or games longer than 20 moves.

### How much of it is lobby traffic

Measured on 2026-12-26 on an Apple M4 Max with one core and one game-svc process. "Off" means a new game is announced only to its creator, and its start to nobody. One run per row, except two at 60.

| New games per second | Lobby messages | Moves, 95% under | Moves, 99% under | Games finished |
| --- | --- | --- | --- | --- |
| 30 | on | 7 ms | 8 ms | 100% |
| 30 | off | 5 ms | 6 ms | 100% |
| 45 | on | 19 ms | 22 ms | 100% |
| 60 | on | 128 and 170 ms | 223 and 195 ms | 100% |
| 60 | off | 4 ms | 6 and 5 ms | 100% |
| 75 | on | 2,380 ms | 2,713 ms | 21% |
| 120 | off | 4 ms | 6 ms | 100% |

So lobby traffic is what limits core. At 60 it is 98% of all messages that the browsers receive.

These runs used a small Node client that plays the same games, because k6 still ran in Docker then. The first 5 seconds of each run are not counted.

### With the lobby room

Measured on 2026-12-27 on the same Mac with k6, one run per row. "Before" sends lobby changes to everyone. "After" sends them to the `lobby` room, and the k6 players leave it when their game starts, as the browser does ([ADR 0008](../adr/0008-subscribe-on-the-lobby-page.md)).

| New games per second | Lobby changes | Moves, 95% under | Moves, 99% under | Games finished | Messages received |
| --- | --- | --- | --- | --- | --- |
| 15 | before | 8 ms | 12 ms | 100% | 555,658 |
| 15 | after | 10 ms | 14 ms | 100% | 32,999 |
| 60 | before | 1,660 ms | 2,050 ms | 50% | 9,505,248 |
| 60 | after | 14 ms | 77 ms | 100% | 135,386 |
| 120 | after | 5 ms | 8 ms | 100% | 265,992 |

Tabs opened before the release stay in the room until they are reloaded, so real players get this gain step by step. In the test a player waits in the lobby for a moment only; with many players waiting there the gain is smaller.
