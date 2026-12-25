---
question: Who gets lobby updates?
status: draft
date: 2026-12-24
---

# RFC-0008: Who gets lobby updates?

## Problem

game-svc announces every new, started or cancelled game to every open socket, also to players in the middle of a game. The traffic grows with sockets times games. In the load of [NFR-0002](../nfr/0002-fast-moves-under-load.md), with 15 new games per second and 600 sockets, that is 2 x 15 x 600 = 18,000 lobby messages per second, against about 600 for the moves themselves.

At 30 new games per second only 31% of games finish. This traffic is the likely cause, not a proven one.

## Proposal

Option 1: keep a `lobby` room on the server. A socket is in it unless its player is in a running game. When a game ends, its players return to the room and get a fresh list.

## Alternatives

| Option | Good | Bad |
| --- | --- | --- |
| 1. Server moves sockets in and out of a `lobby` room | No contract change, works for tabs that are already open | Other pages, such as the profile, still get updates |
| 2. The browser subscribes when the lobby page opens | Only those who look at the lobby get updates | New socket events, and old tabs must be supported during the rollout |
| 3. Send changes to everyone once per second, as one message | Helps even when thousands sit in the lobby | New event, a timer to run, and players in a game still get it |

Option 1 is the smallest step that removes the waste during games. It does not solve a full lobby: 5,000 waiting players at 15 games per second still means 150,000 messages per second. Option 3 can be added then.

## Open questions

- Is lobby traffic really the bottleneck? Measure before building.
- May a second tab, open on the lobby, stop updating while its player is in a game? Option 1 does that.
