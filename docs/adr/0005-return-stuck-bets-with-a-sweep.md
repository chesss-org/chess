---
question: Why does a periodic sweep return stuck bets?
status: accepted
date: 2026-12-23
levels: [deployment, application logic, data access layer]
depends-on: [0004]
supersedes: []
---

# 0005. Return stuck bets with a periodic sweep

Recorded on 2026-12-23 from [PR 16](https://github.com/chesss-org/chess/pull/16). The PR does not list alternatives; they were added while writing this record.

## Context and Problem Statement

[0004](0004-hold-bets-at-game-start.md) holds bets in Postgres while the game lives in Redis. If core dies during a join, or Redis loses a game, no `ended` event will ever settle those bets. How do they get back to the players?

## Decision Drivers

- Players get their money back without manual work
- A join in progress, or a finished game waiting to be settled, must not be mistaken for a stuck one
- Several core pods run at once

## Considered Options

1. Every core pod looks for held bets without a running game, and returns them on the second sighting
2. An outbox: save the wish to join together with the hold, and let a worker finish or undo it
3. An expiry time on each held bet
4. Return them by hand

## Decision Outcome

Chosen: option 1.

- Over an outbox, because it covers a crashed join but not a game that Redis lost.
- Over an expiry time, because a game has no maximum length: players can add time to each other. Any limit would return the bets of some running game.
- Over manual returns, because a player's money would wait for a person.

### How it works

1. Every 60 seconds each core pod reads all `HeldBet` rows and asks Redis which of those games are active.
2. A bet whose game is not active becomes a suspect. The pod remembers it in memory.
3. If the game is still not active on the next sweep, the pod returns the bets.

So stuck bets come back one to two minutes after the game is gone. Two sightings are needed because a single one also matches a join between the hold and the start, or a game that ended a moment ago.

### When something fails

| Failure | Result |
| --- | --- |
| Two pods return the same bets | One SQL statement deletes the rows and pays them back, so the second pod finds nothing |
| A pod restarts | It forgets its suspects and needs two new sweeps. Other pods are not affected |
| Redis is down | The sweep fails and returns nothing |
| Redis is up but lost its data | All held bets return after two sweeps, which is right, because the games are gone |
| Settling is late, but succeeds | The bets go back first and the result is applied after. Totals are right, but the loser may have spent the money and go negative |
| Settling never succeeds, and the event goes to the dead stream | Both players keep their bets. The winner is not paid until someone replays the event |

### Consequences

- Good: one small job covers a crashed join, a lost game and a failed settlement.
- Good: pods need no leader and no lock.
- Bad: the time limit is a guess about how late a settlement can be. The first retry of a failed one comes after 30 seconds or more, so only a few retries fit before the bets go back.
- Bad: a returned bet leaves only a log line. There is no metric or alert.

### At scale

Every pod reads every held bet each minute. With 5,000 bet games and 4 pods that is 40,000 rows a minute, which Postgres handles easily. The first limits are the memory for one unpaged read, and one long `SMISMEMBER` that blocks Redis while it runs. Reading in pages fixes both.

### Confirmation

`apps/backend/api/test/gateway/bets.int-test.ts` returns the bets of a lost game on the second sweep, and keeps those of a running game.

## More Information

RFC: [0005](../rfc/0005-how-stuck-bets-return.md), written after the decision.

Revisit when: the game history consumer falls more than a minute behind. Then skip games whose `ended` event is still waiting, instead of relying on time.
