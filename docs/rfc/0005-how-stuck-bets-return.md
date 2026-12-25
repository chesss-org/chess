---
question: How do stuck bets return?
status: accepted
date: 2026-12-24
---

# RFC-0005: How do stuck bets return?

Written on 2026-12-24, after the decision of 2026-12-23 in [ADR 0005](../adr/0005-return-stuck-bets-with-a-sweep.md). [PR 16](https://github.com/chesss-org/chess/pull/16) lists no alternatives; they were added in the ADR.

## Problem

Bets are held in Postgres while the game lives in Redis. If core dies during a join, or Redis loses a game, nothing settles the bets, and the money stays locked.

## Proposal

Option 1: every 60 seconds each core pod looks for held bets without a running game, and returns them on the second sighting.

## Alternatives

| Option | Good | Bad |
| --- | --- | --- |
| 1. Periodic sweep | One small job covers a crashed join and a lost game. No leader or lock | Relies on time: a settlement that is over a minute late looks like a stuck bet |
| 2. Outbox: save the join with the hold, a worker finishes it | A crashed join is finished or undone exactly | Does not cover a game that Redis lost, so a sweep is still needed |
| 3. Expiry time on each bet | Very simple | A game has no maximum length, so a running game could lose its bets |
| 4. Return by hand | No code | A player's money waits for a person |

Option 1 can be made safe without a time limit: skip games whose `ended` event is still waiting in the stream.

## Open questions

- Should the sweep check for waiting `ended` events? Today, if settling fails for good, both bets go back and the winner is not paid.
- Should a returned bet raise a metric or an alert? It leaves only a log line.
