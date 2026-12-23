---
status: accepted
date: 2026-12-23
depends-on: [0005]
supersedes: []
---

# 0007. Return stuck bets with a periodic sweep

Recorded on 2026-12-23 from [PR 16](https://github.com/chesss-org/chess/pull/16). The PR does not list alternatives; options 2 and 3 were added while writing this record.

## Context and Problem Statement

[0005](0005-hold-bets-at-game-start.md) holds bets in Postgres while the game lives in Redis. If core dies during a join, or Redis loses a game, nobody returns the bets. How do they get back to the players?

## Decision Drivers

- Players get their money back without manual work
- A join in progress, or a game waiting to be settled, must not be mistaken for a stuck one
- Several core pods run at once

## Considered Options

1. Every core pod looks for held bets without a running game, and returns them on the second sighting
2. An outbox: save the wish to join with the hold, and let a worker finish or undo it
3. Return them by hand

## Decision Outcome

Chosen: option 1. Each pod sweeps every 60 seconds, so stuck bets return within about two minutes.

- Over an outbox, because it would cover a crashed join but not a game that Redis lost.
- Over manual returns, because a player's money would wait for a person.

### Consequences

- Good: one small job covers both causes.
- Good: pods need no leader. Deleting the held bets and paying them back is one SQL statement, so two pods cannot pay twice.
- Bad: if settling a finished game is delayed past two sweeps, the bets go back first. The loser can spend the money, and the later settlement can push the balance below zero.
- Bad: every pod reads all held bets each minute, so the work grows with pods times running bet games.
- Bad: a pod remembers its first sightings in memory, so a restart delays the return.

### Confirmation

`apps/backend/api/test/gateway/bets.int-test.ts` returns the bets of a lost game on the second sweep, and keeps those of a running game.

## More Information

Revisit when: the game history consumer falls more than a minute behind, or the held bets query becomes slow. Then return bets only for games with no pending result, and let one pod sweep.
