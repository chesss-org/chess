---
question: How do the move list, game review, live numbers, rating, daily puzzle and watching work together?
status: draft
date: 2027-01-01
---

# Design 0003: More to do and see

## Goal

A player finds something to do even when the lobby is empty, and has a reason to come back. Danylo asked for all six parts on 2027-01-01.

## Decisions

- [ADR 0001](../adr/0001-split-game-svc-from-api.md) and [0002](../adr/0002-commands-over-grpc.md): game-svc owns running games, so core asks it for a game to watch.
- [ADR 0008](../adr/0008-subscribe-on-the-lobby-page.md): only open lobby pages get the live numbers.
- [Design 0002](0002-several-games.md) also needs the game id in events. This design adds it to board updates and added time.

## Requirements

- [NFR-0002](../nfr/0002-fast-moves-under-load.md): a move costs no extra Redis call and no extra publish.
- [NFR-0001](../nfr/0001-fast-first-load.md): the new pages load when they are opened.
- [Compatibility](../compatibility.md): only additions. Old tabs ignore the new events.

## Design

| Part | How it works |
| --- | --- |
| Opponent and move list | `game:init-data` gains `opponent` and `moves`. The browser adds later moves from board updates and writes the notation itself |
| Game review | `GET /user/games/:id` returns the saved moves, only to the two players. `/user/games` no longer reads moves from the database |
| Live numbers | Every 5 s each core process writes its player count to one Redis hash, adds up all the fields and sends `lobby:live` to its own lobby sockets, only if something changed |
| Rating | Elo from 1200, K = 32, saved in the transaction that saves the game. Rules: [RAT-1 to RAT-3](../domain-rules.md#rating) |
| Leaderboard | `GET /leaderboard`, the best 20, cached for 60 s under one key |
| Daily puzzle | 30 mates in two inside a lazy chunk, chosen by the UTC date. No server code |
| Watching | `watch` joins the room `watch:<id>` and returns `watch:state`. Then come the same board updates as for the players, and `watch:end`. No chat or draw offers |

The running games in `lobby:live` come from a new Redis hash `view:live`, which the save script of game-svc writes together with the game, like `view:lobby`.

### Choices

| Choice | Instead of | Why, and what it costs |
| --- | --- | --- |
| Leaderboard from a Postgres index and a cache | A Redis sorted set | One source of truth, nothing to rebuild. A player's own place ("you are 5,123rd") would need the sorted set |
| Each core process sends the live numbers | One elected leader that publishes | No lease and no failover. Costs a few Redis reads per process every 5 s |
| One publish to the rooms of players and watchers | A second publish per move | Redis does no more work, but every core process now decodes every move, because the adapter can skip a message early only if it is for one room |
| Spectators see moves at once | A delay of a few moves | Simple. Someone can watch with an engine and tell a player, which matters once bets are high |
| The puzzle is checked in the browser | A server check | Free at any scale. The streak is easy to fake, so it may only earn badges that nobody else sees |

### At scale

- Watching multiplies traffic: a game with 10,000 watchers sends 10,000 messages for each move. Before that, give popular games their own core processes or send batches.
- A game with many moves makes `watch:state` bigger, about 200 bytes for each move. It is sent once per visit.

## Plan

1. Built, not live yet: all parts, with tests next to the code.
2. Release: the database migration, game-svc, core, then the frontend. A new core asks game-svc for `Watch`, and an old game-svc does not know it.
3. After the release run `views-rebuild.script.ts` once. Old game-svc pods end games without removing them from `view:live`. Core hides such games, but they stay in Redis.
4. Measure NFR-0002 again before the release, because of the decoding above.
