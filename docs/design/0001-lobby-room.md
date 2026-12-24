---
question: How will players in a game stop receiving lobby updates?
status: draft
date: 2026-12-24
---

# Design 0001: Lobby room

## Goal

Players in a running game stop receiving lobby updates, so core has more room for moves.

## Decisions

- [RFC-0008](../rfc/0008-who-gets-lobby-updates.md), option 1. Still a draft: nothing is built until it is accepted.
- [ADR 0001](../adr/0001-split-game-svc-from-api.md): game-svc sends to sockets itself, so the change touches both services.

## Requirements

- [NFR-0002](../nfr/0002-fast-moves-under-load.md): must still pass at 15 new games per second. The aim is to pass at 30.

## Design

| When | Service | Change |
| --- | --- | --- |
| Socket connects, no running game | core | Join `lobby`, then send `lobby:update` |
| Socket connects, running game | core | Do not join `lobby` |
| Game created or cancelled | game-svc | Send to `lobby` instead of everyone |
| Game started | game-svc | Send `lobby:removed` to `lobby`, then take both players out of it |
| Game ended, also by mate | game-svc | Put both players back and send them `lobby:update` |

If the message at the end of a game is lost, the player's lobby list stays old until they reconnect.

## Plan

1. Measure: run `GAMES_PER_SECOND=30 pnpm test:load` with lobby messages switched off. If it does not get much better, stop and reject the RFC.
2. core: join the room on connect. Test in `apps/backend/api/test/gateway/connection.int-test.ts`.
3. game-svc: send to the room, move players out and back. Test in `apps/backend/contract-tests/test/socket.publisher.int-test.ts`.
4. Update the flows in `architecture/views.c4` and the measurements in NFR-0002.

Step 2 must be live before step 3. Sockets on an old core pod are not in the room and would get no lobby updates.
