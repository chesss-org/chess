---
question: When does a bet leave the balance?
status: accepted
date: 2026-12-24
---

# RFC-0004: When does a bet leave the balance?

Written on 2026-12-24, after the decision of 2026-12-23 in [ADR 0004](../adr/0004-hold-bets-at-game-start.md). Options 1 to 3 were put to Danylo on 2026-12-23, who chose option 1. Option 4 was added in the ADR.

## Problem

Two players bet the same amount and the winner takes it. A player can be in several games at once, so one balance can back more bets than it covers, and a loser can go below zero. Balances are in Postgres and live games in Redis, with no transaction across both.

## Proposal

Option 1: take both bets when the opponent joins, and return or settle them when the game ends.

## Alternatives

| Option | Good | Bad |
| --- | --- | --- |
| 1. Hold both on joining | Both bets are covered. Cancelling a listing needs no refund | A join fails if the creator has spent the money since listing |
| 2. Hold the creator's bet on listing | A join never fails because of the creator | Each cancelled listing needs a refund, and closing the tab cancels one |
| 3. Hold nothing, charge at the end | Least code, no held money to track | A loser can still go below zero |
| 4. A ledger of every change | Full history, balances can be audited | A much bigger change |

Any option that holds money can also leave it stuck. [RFC-0005](0005-how-stuck-bets-return.md) covers that.

## Open questions

- Should winnings be usable for the next bet? Today they go to `winningBalance`, which nothing spends.
- When do we need the ledger? Withdrawals would require it.
