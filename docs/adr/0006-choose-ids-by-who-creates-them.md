---
question: Why do users, games and matches have different kinds of ids?
status: accepted
date: 2026-12-23
levels: [contract, database, schema]
depends-on: [0001]
supersedes: []
---

# 0006. Choose each id by who creates it

Recorded on 2026-12-23 from the code. Only the reason for negative anonymous ids is written down, in [PR 16](https://github.com/chesss-org/chess/pull/16). The other reasons are inferred and need Danylo's confirmation.

## Context and Problem Statement

Users, games, matches and devices are created in different places: Postgres, Redis, game-svc and the browser. Some never reach Postgres at all. What kind of id does each one get?

## Decision Drivers

- Two things must never share an id where one can be mistaken for the other
- Creating an id must not need a store that the creator does not already use
- Ids travel through sockets, gRPC, Redis keys and JWTs, so a type change is expensive

## Considered Options

1. The creator picks the simplest id that is unique where it is used
2. UUIDs everywhere
3. Time-ordered 64-bit ids everywhere, such as Snowflake

## Decision Outcome

Chosen: option 1.

| Id | Created by | Kind | Why |
| --- | --- | --- | --- |
| Registered user | Postgres | Sequence, positive | The row is created there anyway |
| Anonymous player | core | Random, from -1 down to about -2^47 | No database row. The minus sign keeps it apart from every real user |
| Live game | game-svc, through Redis | `INCR` counter | The game exists only in Redis. A short number for the lobby and every command |
| Match | game-svc | Random UUID | Still unique if the Redis counter starts again. Makes saving a finished game safe to repeat |
| Saved game | Postgres | Sequence | Local to Postgres |
| Held bet | core | Live game id and user id together | One bet per player per game, with no extra id |
| Top-up | Stripe | Stripe's session id | See [0003](0003-credit-stripe-session-once.md) |
| Device | Browser | Browser name plus `Math.random`, new at every login | Tells one user's logins apart. It does not recognise a device, so a login never replaces the previous session |

- Over UUIDs everywhere, because user and game ids would change type in the contract, the proto, Redis and Postgres at once. UUIDs are also longer in every key and message.
- Over Snowflake ids, because each pod needs its own worker number. That pays off when one counter is too slow, and creating games is far from that.

### Why a game has two ids

The live id is short but only as durable as Redis: if Redis loses its data, the counter starts again at 1. The match UUID never repeats, so history uses it. The rule is: **live id for commands, match id for anything stored**.

`HeldBet` breaks this rule, because it stores the live id. After a counter reset, a new game could meet an old row with the same number. The sweep in [0005](0005-return-stuck-bets-with-a-sweep.md) usually clears those rows first. Storing the match id instead would remove the risk.

### Why anonymous ids are negative

Anonymous and real players share the same `userId` field, socket rooms and Redis keys, so the two ranges must not overlap. The alternatives were:

- **A prefix such as `anon:`**, which turns every user id into a string.
- **A `User` row for each visitor**, which costs a write per visitor and a cleanup job.

The range fits JavaScript's safe integers and gRPC's `int64`, and makes a match between two anonymous players very unlikely. It does not fit a Postgres `Int`, which is fine only while anonymous games are not saved.

### Consequences

- Good: no central id service, and most ids stay small numbers.
- Good: each id is created without an extra round trip to another store.
- Bad: sequential ids can be guessed, and they show how many users and games exist. Knowing an id must never be enough: game-svc checks that the caller plays in the game.
- Bad: the minus sign is a convention. The type system does not check it.
- Bad: `gameId` means the live id in sockets and `HeldBet`, but the saved id in `UserInGame`. The two are easy to mix up.
- Bad: chat messages use a random number from 0 to 99999, so two messages in one game can share an id.

### Confirmation

- `apps/backend/api/test/gateway/connection.provider.test.ts` checks that anonymous ids are negative and that old positive ones are replaced.
- Postgres enforces unique match ids, session ids and held bets.

## More Information

RFC: [0006](../rfc/0006-which-ids-to-use.md), written after the decision.

Revisit when:

- Anonymous games are saved, or anonymous players keep their games after signing up.
- Redis is split into several independent instances. One `INCR` counter then no longer covers all games.
