---
question: Which ids do we use?
status: accepted
date: 2026-12-24
---

# RFC-0006: Which ids do we use?

Written on 2026-12-24, after the decision of 2026-12-23 in [ADR 0006](../adr/0006-choose-ids-by-who-creates-them.md). Only the reason for negative anonymous ids is documented, in [PR 16](https://github.com/chesss-org/chess/pull/16). The rest is inferred from the code.

## Problem

Users, games, matches and devices are created in Postgres, Redis, game-svc and the browser. Anonymous players never reach Postgres, but share the `userId` field with real users. Once, an anonymous player could get a real user's id. One kind of id for everything, or one per creator?

## Proposal

Option 1: the creator picks the simplest id that is unique where it is used. Anonymous players get negative numbers.

## Alternatives

| Option | Good | Bad |
| --- | --- | --- |
| 1. Simplest id per creator | Short ids, no shared id service | Rules live in people's heads: the minus sign, and which of a game's two ids to use |
| 2. UUIDs everywhere | Unique everywhere, cannot be guessed, one rule | Longer keys and messages, and every `userId` and `gameId` changes type |
| 3. Snowflake ids everywhere | Unique, sortable by time, fit in 64 bits | Each pod needs its own worker number. Too large for a JavaScript number, so they travel as strings |

If the project started today, option 2 would be a fair choice. The cost of option 1 grows with each new convention, the cost of switching grows with each stored id.

## Open questions

- Are the inferred reasons in the ADR right? Danylo has not confirmed them.
- Should `HeldBet` store the match id? It stores the live game id, which can repeat if Redis loses its data.
