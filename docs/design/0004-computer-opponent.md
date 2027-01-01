---
question: How do the computer opponent and the search for mistakes work?
status: draft
date: 2027-01-01
---

# Design 0004: Computer opponent and mistakes in review

## Goal

There is always an opponent, even when the lobby is empty, and a player learns from a finished game. Danylo asked for both on 2027-01-01.

## Decisions

- [Design 0003](0003-more-to-do-and-see.md) built the saved moves, the replay and the move list that the review uses.
- [ADR 0001](../adr/0001-split-game-svc-from-api.md): game-svc owns games between players. A game against the computer never reaches it.

## Requirements

- [NFR-0001](../nfr/0001-fast-first-load.md): the engine, the rules library and the pages load when they are opened.
- [NFR-0002](../nfr/0002-fast-moves-under-load.md): no server work for a move.

## Design

Both features share one engine, Stockfish 19, in a Web Worker. `Engine` hides the worker and its text protocol (UCI) behind one call: `search(moves, limit)` returns the best move and a score.

| Part | How it works |
| --- | --- |
| Rules | `chess.js` gives the legal moves and finds mate and draws. Each move becomes the same `PlayedMove` that the server sends, so the board, the notation and the replay are shared with real games |
| Levels | Easy looks one move ahead and plays a random legal move 30% of the time. Medium looks 5 deep with a lowered skill, Hard 14 deep at full skill |
| Reload | The running game is in `localStorage` |
| Mistakes | After the player presses "Find mistakes", every position is searched 12 deep. A move is marked if the chance to win falls too far, with the curve and limits of Lichess: 0.2 on a scale from -1 to 1 is a mistake, 0.3 a blunder |

Only finished games have the search. A live game on the watch page does not, so the site itself does not help a spectator to cheat.

### Choices

| Choice | Instead of | Why, and what it costs |
| --- | --- | --- |
| The engine runs in the browser | A pool of engine workers behind a queue | A search takes a full CPU core. In the browser that grows with the players for free; on our side it would need a queue, limits for each player and autoscaling. The price: a slow phone searches longer, and the results cannot be trusted, so such a game must never change a rating or a balance |
| Stockfish | Our own small engine | It is right about mistakes, which a small engine often is not. The price: 1.1 MB to download once, and the GPL |
| The lite build for one thread | The full build, or several threads | The full one is 99 MB. Threads need headers that isolate the page from other origins |
| Two engine files in `public/engine/` | The `stockfish` npm package | The package is a 161 MB download for every install and CI run, and we need 1.9 MB of it. The price: updates are by hand |
| The search starts with a button | A search on every opened review | No download and no battery use for someone who only wants the replay |

The engine is a separate program that we talk to by messages. Its licence is served next to it as `/engine/LICENSE.txt`, and the page links to its source.

### At scale

- The cost left for us is traffic: 1.1 MB for each new player who uses the engine, so 100,000 of them are 110 GB. A CDN takes that before anything else here matters.
- The engine files have the version in their name, but are served with `no-cache`: a return visit costs one small request that answers "not changed".

## Plan

1. Built, not live yet: the engine, the computer opponent and the mistakes, with tests next to the code.
2. Release: the frontend alone. Nothing changes in the contract or on the server.
3. To update Stockfish: copy `stockfish-<version>-lite-single.js` and `.wasm` from the npm package, keep the two comment lines about `nosemgrep` at the top of the script, and change the name in `engine.transport.ts`.
