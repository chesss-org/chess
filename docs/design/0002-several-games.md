---
question: How will a player play several games at once?
status: draft
date: 2026-12-24
---

# Design 0002: Several games at once

## Goal

A player can start, find, play and leave each of their running games, and no game affects another.

## Decisions

- [REC-3 and REC-5](../domain-rules.md#reconnects): Danylo chose several games over one at a time on 2026-12-24.
- [ADR 0004](../adr/0004-hold-bets-at-game-start.md): each game holds its own bet, so bets already work.
- [ADR 0001](../adr/0001-split-game-svc-from-api.md) and [0002](../adr/0002-commands-over-grpc.md): game-svc sends to sockets itself, so both services change.
- [ADR 0008](../adr/0008-subscribe-on-the-lobby-page.md): a player in a game still gets lobby updates on the lobby page, so they can find another game there.

## Requirements

- [NFR-0002](../nfr/0002-fast-moves-under-load.md) must still pass. A move costs no extra Redis call.
- Tabs opened before the release keep working for a player with one game.

## Design

What breaks today with two running games:

| Problem | Cause |
| --- | --- |
| The first game cannot be found again | Redis keeps one game per user |
| Moves, chat, clocks and draw offers of one game show up in the other | Every tab gets the events of all the player's games, and most events do not say which game they belong to |
| "Leave" resigns the game joined last | `leave` carries no game id |
| Creating a game is refused | A check in `game.service.ts` |

### Backend

- **Redis**: a new hash `view:user-games:<userId>`, one field per game: `gameId` → `{status, opponentId, side, turn, tournamentId}`. The existing save script writes it together with the game and deletes the field when the game ends.
- **Connect**: core joins the rooms of all running games, sends the list, and tells each opponent that the player is back. Today the opponent hears it only when the player opens the game.
- **Disconnect**: core warns the opponent in every running game and cancels the listing.
- **Join with a bet**: after a timeout, core looks for this game in the list, not for the last one.
- **gRPC**: a new `Resume(client, gameId)` returns one game. An old game-svc answers "unimplemented" instead of returning the wrong game.

### Contract, only additions

| Event | Change |
| --- | --- |
| `game:running` (new) | All running games as `[{gameId, side, turn, tournamentId}]`, sent on every connect. It replaces the browser's list, so games that ended while offline disappear |
| Board update, chat, draw offer, draw rejected, added time, opponent left or returned | Gain `gameId` |
| `rejoin` | Gains an optional `gameId` |

Leaving uses the existing `surrender`, which already carries a `gameId`.

Old tabs send no id. `rejoin` then opens the newest game, the same one `game:pending-one` announces. `leave` works only with exactly one running game, and is refused otherwise, so it never resigns the wrong one. An old tab still mixes the boards of two games, as today, until it is reloaded.

### Frontend

- The game page follows one game and ignores events of others. A creator's page has no id yet, so it takes the first game that starts.
- The "Pending Game" button becomes a list of running games with "your move". With one game it also has a leave button. Moves keep it current. A checkmate must remove the game too, because the server sends no `game:end` for it.
- A game that ends while another is open shows a notification, and an anonymous player's history still records it.

### Choices

| Choice | Instead of | Why |
| --- | --- | --- |
| A hash per user | A set of ids, then loading each game | One read on connect, not one per game. The price is a second copy of the data, as with today's view |
| `gameId` in each event | Joining only the room of the open game | The list needs moves of the other games to show "your move" |
| One open listing per player, cancelled on joining a game, as today | Several listings | Listings can start at the same moment, and their clocks run at once |
| A limit of 5 running games, without tournament games | No limit | Otherwise one player can join every listing and let the clocks run. The check is not atomic, so two requests at the same moment can exceed it by one |

## Plan

Built, not live yet, as one release instead of the planned four. The price: for the minutes of a rollout old and new pods run together.

1. game-svc writes the old and the new hash. Core and game-svc read the old one when the new one has nothing about the player, so a game that started before the release is still found.
2. During the rollout an old pod may not add a second game to the new hash, or not remove an ended one. Run `views:rebuild` once after the release to fix both.
3. Later, when no old pod can come back: stop writing and reading the old hash.

Tests: `game.repository.int-test.ts` (two games, one ends), `socket.publisher.int-test.ts` (ids in events), `grpc.int-test.ts` (`Resume` returns the asked game), `connection.int-test.ts` (both games come back, both opponents are told), `bets.int-test.ts` (timeout while another game runs), `game.vm.test.ts` and `running-games.vm.test.ts` (one board ignores the other game, the list follows all).
