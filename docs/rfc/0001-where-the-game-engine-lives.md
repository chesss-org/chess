---
question: Where does the game engine live?
status: accepted
date: 2026-12-24
---

# RFC-0001: Where does the game engine live?

Written on 2026-12-24, after the decision of 2026-10-10 in [ADR 0001](../adr/0001-split-game-svc-from-api.md). The options and dates come from the ADR and commit `31ac9f4`. The reason for the split, scaling, comes from Danylo. The other arguments are general trade-offs added now.

## Problem

One backend holds REST, sockets, game history, game rules, clocks and live game state. A game needs steady, fast moves. REST and history depend on Postgres and Stripe. Should they share a process?

## Proposal

Option 2: move the rules, clocks and live state into game-svc. api keeps REST, sockets, history and Postgres.

## Alternatives

| Option | Good | Bad |
| --- | --- | --- |
| 1. One service with internal modules | A move is a function call. One image, one deploy, no version skew. Lint rules can keep the modules apart | A slow or crashing part affects games. Everything scales together |
| 2. A separate game-svc | Rules and clocks scale, deploy and fail on their own | Every command crosses the network and can fail halfway. The contract must stay compatible during a rollout |

For a small team, option 1 is the usual default, and the split has to earn its cost. In the measurements of [NFR-0002](../nfr/0002-fast-moves-under-load.md) core, which holds the sockets, used a full CPU core at 45 new games per second, so the split alone does not remove that limit.

## Open questions

- Does game-svc really need more pods than core? In the load test core used a full CPU core. The load of game-svc is not recorded.
- What would make us merge them again?
