---
status: proposed
date: 2026-12-23
depends-on: []
supersedes: []
---

# 0008. Give anonymous players negative ids

Recorded on 2026-12-23 from [PR 16](https://github.com/chesss-org/chess/pull/16). Becomes accepted when that PR merges. The PR does not list alternatives; options 2 and 3 were added while writing this record.

## Context and Problem Statement

Anonymous players got a random id from 0 to 99999, the same range as real user ids. An anonymous player could therefore match a real user and act in their game. How do we keep the two apart?

## Decision Drivers

- An anonymous id must never match a real user
- Game state, sockets and the gRPC contract all carry a numeric user id

## Considered Options

1. Negative ids for anonymous players
2. String ids such as a UUID, or a prefix like `anon:`
3. A row in the `User` table for each anonymous player

## Decision Outcome

Chosen: option 1. Real ids come from a Postgres sequence and are always positive, so the sign alone separates them. Anonymous ids are random, from -1 down to about -2^47.

- Over string ids, because the id type would change in the contract, the proto and Redis at once.
- Over user rows, because every visitor would cost a database write and a cleanup job.

### Consequences

- Good: no contract or schema change.
- Good: the larger range also makes a match between two anonymous players very unlikely.
- Bad: the meaning of the sign is a convention that the type system does not check.
- Bad: old anonymous tokens hold a positive id and are replaced on connect. Those players get a new id once and lose access to a game in progress.

### Confirmation

`apps/backend/api/test/gateway/connection.provider.test.ts`, as extended in PR 16.

## More Information

Revisit when: anonymous players need history, or should keep their games after signing up.
