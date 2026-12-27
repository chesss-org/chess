---
question: Why does a browser get lobby updates only on the lobby page?
status: accepted
date: 2026-12-26
levels: [contract, application logic]
depends-on: [0001]
supersedes: []
---

# 0008. Send lobby updates only to open lobby pages

Decided by Danylo on 2026-12-26. Built, not live yet. The parts and their release order: [design 0001](../design/0001-lobby-room.md).

## Context and Problem Statement

game-svc announces every new, started or cancelled game to every open socket. Most of those players are not looking at the lobby. Who should get these messages?

## Decision Drivers

- Lobby traffic should not grow with the number of players in a game
- Open tabs keep working after a deploy
- A player in a game can still open the lobby, which [several games at once](../design/0002-several-games.md) needs

## Considered Options

1. The server moves sockets in and out of a `lobby` room when games start and end
2. The browser subscribes when the lobby page opens, and unsubscribes when it closes
3. Everyone gets all changes once per second, as one message

## Decision Outcome

Chosen: option 2.

- Over option 1, because the server can only guess who looks at the lobby from the state of a game. It would still send to other pages, and it would cut off a player who looks for a second game.
- Over option 3, because players in a game would still get every batch.

### Consequences

- Good: a socket on the game, profile or sign-in page gets no lobby messages.
- Good: opening the lobby always brings a fresh list.
- Bad: two new events, and the browser must subscribe again after every reconnect.
- Bad: a tab opened before the release never subscribes, so it keeps getting everything until it is reloaded. The gain grows only as tabs reload.
- Bad: a full lobby is not solved. 5,000 open lobby pages at 15 games per second still mean 150,000 messages per second. Option 3 can be added on top, for the subscribers only.

### Confirmation

`apps/backend/api/test/gateway/lobby.int-test.ts` for the room in core, `apps/backend/contract-tests/test/socket.publisher.int-test.ts` for sending to it, and `apps/frontend/src/vm/lobby.vm.test.ts` for the browser.

Measured with k6 on 2026-12-27, on one Mac with one core and one game-svc process, one run per row:

| New games per second | Lobby changes sent to | Moves, 95% under | Games finished | Messages received |
| --- | --- | --- | --- | --- |
| 15 | everyone | 8 ms | 100% | 555,658 |
| 15 | the room | 10 ms | 100% | 32,999 |
| 60 | everyone | 1,660 ms | 50% | 9,505,248 |
| 60 | the room | 14 ms | 100% | 135,386 |
| 120 | the room | 5 ms | 100% | 265,992 |

This is the best case: every player in the test is a new tab and waits in the lobby only for a moment. The setup and more loads: [NFR-0002](../nfr/0002-fast-moves-under-load.md#with-the-lobby-room).

## More Information

RFC: [0008](../rfc/0008-who-gets-lobby-updates.md).

Revisit when: thousands of players wait in the lobby at once.
