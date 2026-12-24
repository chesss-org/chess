---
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

The CI check [NFR-0002 fast moves under load](../../.github/workflows/ci.yml) plays the games with k6 and fails when a limit is exceeded. It does not block the deploy to dev, because timings on shared CI runners vary. The limits are the `thresholds` in [game.js](../../load-tests/game.js).

To run it locally, start core and game-svc, then run `pnpm test:load`. `GAMES_PER_SECOND=30 pnpm test:load` doubles the load.

Measured on 2026-12-24, with k6 and the services sharing one 4-core machine:

| New games per second | Moves, 95% under | Games finished |
| --- | --- | --- |
| 15 | 23 ms | 100% |
| 30 | 1,650 ms | 31% |
| 45 | 5,890 ms | 0% |

At 45 the core process used a full CPU core. Every new or started game is announced to every open socket, so this traffic grows with players times new games. The test does not cover signed-in players, bets, several core pods or games longer than 20 moves.
