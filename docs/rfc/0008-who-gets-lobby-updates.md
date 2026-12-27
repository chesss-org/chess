---
question: Who gets lobby updates?
status: accepted
date: 2026-12-24
---

# RFC-0008: Who gets lobby updates?

Decided on 2026-12-26: option 2, in [ADR 0008](../adr/0008-subscribe-on-the-lobby-page.md). The draft had proposed option 1.

## Problem

game-svc announces every new, started or cancelled game to every open socket, also to players in the middle of a game. The traffic grows with sockets times games. In the load of [NFR-0002](../nfr/0002-fast-moves-under-load.md), with 15 new games per second and 600 sockets, that is 2 x 15 x 600 = 18,000 lobby messages per second, against about 600 for the moves themselves.

At 30 new games per second only 31% of games finish. [Measured on 2026-12-26](../nfr/0002-fast-moves-under-load.md#how-much-of-it-is-lobby-traffic): this traffic is what limits core.

## Proposal

Option 2: the browser subscribes when the lobby page opens and unsubscribes when it closes. Only subscribed sockets get lobby updates, and each subscription starts with a fresh list.

## Alternatives

| Option | Good | Bad |
| --- | --- | --- |
| 1. Server moves sockets in and out of a `lobby` room | No contract change, works for tabs that are already open | Other pages, such as the profile, still get updates |
| 2. The browser subscribes when the lobby page opens | Only those who look at the lobby get updates | New socket events, and old tabs must be supported during the rollout |
| 3. Send changes to everyone once per second, as one message | Helps even when thousands sit in the lobby | New event, a timer to run, and players in a game still get it |

Option 1 is the smallest step that removes the waste during games, but it cuts a player in a game off from the lobby, which [several games at once](../design/0002-several-games.md) needs. Neither option 1 nor 2 solves a full lobby: 5,000 waiting players at 15 games per second still means 150,000 messages per second. Option 3 can be added then.

## Open questions

- Is lobby traffic really the bottleneck? Settled: yes, see the measurement above.
- May a second tab, open on the lobby, stop updating while its player is in a game? Settled: with option 2 it keeps updating.
