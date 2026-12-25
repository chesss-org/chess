---
question: Why are both bets taken when the game starts?
status: accepted
date: 2026-12-23
levels: [product, application logic, data access layer, schema]
depends-on: [0001, 0002]
supersedes: []
---

# 0004. Hold both bets when the game starts

Recorded on 2026-12-23 from [PR 15](https://github.com/chesss-org/chess/pull/15). Danylo chose between options 1 to 3. Option 4 was added while writing this record.

## Context and Problem Statement

Two players bet the same amount and the winner takes it. A player can be in several games at once, so one balance could back more bets than it covers. Balances live in Postgres, live games in Redis, and no transaction spans both. When does the bet leave the balance?

## Decision Drivers

- A balance must cover every bet it backs
- Every extra refund path is another way to lose or lock money
- A join must stay fast

## Considered Options

1. Hold both bets when the opponent joins
2. Hold the creator's bet when the game is listed, and the opponent's on joining
3. Hold nothing, and charge when the game ends
4. A ledger: never change a balance directly, write every hold, return and win as an entry

## Decision Outcome

Chosen: option 1, because it protects both balances with the fewest refunds.

- Over holding at listing, because every cancelled listing would need a refund, and closing the tab cancels a listing.
- Over charging at the end, because a balance check on joining does not stop overlapping games.
- Over a ledger, because it is a bigger change than the problem needs. It would give a full history, which we lack now.

### How the money moves

With a bet of 100 and both players starting at 300:

| Step | Winner `balance` | Loser `balance` | Winner `winningBalance` | `HeldBet` rows |
| --- | --- | --- | --- | --- |
| Game listed | 300 | 300 | 0 | 0 |
| Opponent joins, bets held | 200 | 200 | 0 | 2 |
| Game ends with a winner | 300 | 200 | 100 | 0 |
| Or: game ends in a draw | 300 | 300 | 0 | 0 |

1. **Create.** core checks that the creator can cover the bet, but takes nothing.
2. **Hold.** On a join, one Postgres transaction inserts two `HeldBet` rows and reduces both balances, only where `balance >= bet`. If either player is short, everything rolls back.
3. **Start.** core then sends `join` to game-svc over gRPC. If that fails, core returns the bets, unless Redis shows that the game started anyway.
4. **End.** game-svc saves the finished game and its `ended` event in one Redis script. core reads the event and, in one transaction, returns the held bets, saves the game and moves the bet from loser to winner.

### When something fails

| Failure | Result |
| --- | --- |
| Two players join the same game at once | The creator's `HeldBet` row can exist only once, so the second is refused |
| One balance joins two games at once | The balance is checked and reduced in one statement, so it covers only one |
| game-svc refuses the join | Both bets go back at once |
| core dies between the hold and the start | Bets stay held until the sweep in [0005](0005-return-stuck-bets-with-a-sweep.md) |
| The join times out, and the game starts just after core looked | Bets were returned but the game runs. The loser is charged at the end and can go negative |
| The `ended` event is delivered twice | `Game.matchId` is unique, so the second changes nothing |
| Settling fails | The event is retried up to 5 deliveries, then goes to the dead stream |

### Consequences

- Good: cancelling a listed game needs no refund.
- Good: at the end nothing is left to check, because the money was already taken.
- Bad: a join fails if the creator has spent the money since listing, and the opponent learns it only then. The frontend shows no message yet.
- Bad: winnings go to `winningBalance`, but only `balance` can back a bet, and nothing spends `winningBalance` yet. A player cannot bet what they won.
- Bad: there is no history of holds. The rows are deleted, so a wrong balance is hard to explain afterwards.
- Bad: during a rollout, an old core pod can settle a new game without returning its held bets.

### At scale

- Each bet game costs two Postgres transactions, one at each end. Moves do not touch Postgres.
- Different games lock different users, so throughput grows with players. The hot spot is one player in many games.
- Settling is a serializable transaction. If two conflict, one fails and waits at least 30 seconds for its next delivery. An immediate retry would be cheaper.

### Confirmation

`apps/backend/api/test/gateway/bets.int-test.ts` runs joins over real sockets, Postgres and Redis, with a stub in place of game-svc.

## More Information

RFC: [0004](../rfc/0004-when-a-bet-leaves-the-balance.md), written after the decision.

Revisit when:

- Joins often fail because the creator is short. Holding at listing would then be worth its refunds.
- Players can withdraw money, or balances have to be audited. That needs the ledger.
