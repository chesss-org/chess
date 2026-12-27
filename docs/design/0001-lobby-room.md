---
question: How will only open lobby pages receive lobby updates?
status: draft
date: 2026-12-26
---

# Design 0001: Lobby room

## Goal

Only a browser that shows the lobby page receives lobby updates, so core has more room for moves.

## Decisions

- [ADR 0008](../adr/0008-subscribe-on-the-lobby-page.md): the browser subscribes when the lobby page opens.
- [ADR 0001](../adr/0001-split-game-svc-from-api.md): game-svc sends to sockets itself, so the change touches both services.

## Requirements

- [NFR-0002](../nfr/0002-fast-moves-under-load.md): must still pass at 15 new games per second. The aim is to pass at 30.
- Tabs opened before the release keep a live lobby, see the [compatibility rules](../compatibility.md).

## Design

The sockets that get lobby updates are in a Socket.IO room `lobby`. A new tab says in the connection query that it subscribes itself (`lobby=subscribe`). Silence means an old tab.

| When | Where | Change |
| --- | --- | --- |
| Socket connects without `lobby=subscribe` | core | Join `lobby`, then send `lobby:update`, as today |
| Socket connects with `lobby=subscribe` | core | Do not join, send no list |
| `lobby:subscribe` (new) | core | Join `lobby`, then send `lobby:update` |
| `lobby:unsubscribe` (new) | core | Leave `lobby` |
| Game created, started or cancelled | game-svc | Send to `lobby` instead of everyone |
| Lobby page opens, or the socket connects while it is open | Browser | Send `lobby:subscribe` |
| Lobby page closes | Browser | Send `lobby:unsubscribe` |

- Core joins the room before it reads the list. The other way round, a game created in between would be missing.
- The browser must subscribe on every connect: a reconnect gives a new socket with no rooms, and an event sent while offline is dropped.
- `game:pending-one` does not depend on the room, so the "Pending Game" button works on every page.

## Plan

1. Done on 2026-12-26: [measured](../nfr/0002-fast-moves-under-load.md#how-much-of-it-is-lobby-traffic) with lobby messages on and off. Lobby traffic is the bottleneck, so the plan goes on.
2. Built, not live yet. core and contract: the room, the query flag and both events. Test in `apps/backend/api/test/gateway/lobby.int-test.ts`: an old tab is in the room, a new one only between subscribe and unsubscribe.
3. Built, not live yet. game-svc: send to the room. Test in `apps/backend/contract-tests/test/socket.publisher.int-test.ts`: a socket outside the room gets nothing.
4. Built, not live yet. Frontend: the flag, subscribe and unsubscribe. Test in `apps/frontend/src/vm/lobby.vm.test.ts`: it subscribes again after a reconnect.
5. Done on 2026-12-27, together with step 3: `load-tests/game.js` subscribes like a new tab and unsubscribes when the game starts. [Measured](../nfr/0002-fast-moves-under-load.md#with-the-lobby-room): 120 new games per second pass, where 60 failed before.

Step 2 must be live before steps 3 and 4. Sockets on an old core pod are not in the room and would get no lobby updates from a new game-svc. For the same reason core cannot go back to a version from before step 2 once step 3 is live.
