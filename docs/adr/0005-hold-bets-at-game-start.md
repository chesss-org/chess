---
status: accepted
date: 2026-12-23
depends-on: [0001, 0002]
supersedes: []
---

# 0005. Hold both bets when the game starts

Recorded on 2026-12-23 from [PR 15](https://github.com/chesss-org/chess/pull/15). Danylo chose between the three options.

## Context and Problem Statement

Bets were charged only after the game ended. One balance could back several games at once, so a loser's balance could go negative. When should a bet leave the balance?

## Decision Drivers

- A balance must cover every bet it backs
- Every extra refund path is another way to lose or lock money

## Considered Options

1. Hold both bets when the opponent joins
2. Hold the creator's bet when the game is listed, and the opponent's on joining
3. Hold nothing, and charge when the game ends

## Decision Outcome

Chosen: option 1, because it protects both balances with the fewest refunds.

Joining takes the bet from both players in one Postgres transaction and stores it as `HeldBet` rows, then starts the game in game-svc. A failed join returns the bets. At game end they are returned and the result is settled in one transaction.

- Over holding at listing, because every cancelled listing would need a refund, and closing the tab cancels a listing.
- Over charging at the end, because a balance check on joining does not stop overlapping games.

### Consequences

- Good: two joins cannot spend the same money, because the balance is checked and reduced in one statement.
- Good: cancelling a listed game needs no refund.
- Bad: a join fails if the creator has spent the money since listing, and the opponent learns it only then. The frontend shows no message yet.
- Bad: the hold is in Postgres and the game is in Redis, with no shared transaction. If core dies between the two steps, or Redis loses a live game, the bets stay held. [0007](0007-return-stuck-bets-with-a-sweep.md) proposes a fix.
- Bad: during a rollout, an old core pod can settle a new game without returning its held bets.

### Confirmation

`apps/backend/api/test/gateway/bets.int-test.ts` runs joins over real sockets, Postgres and Redis, with a stub in place of game-svc.

## More Information

Revisit when: joins often fail because the creator is short of money. Holding at listing would then be worth its refunds.
