---
status: accepted
date: 2026-11-03
depends-on: [0001]
supersedes: []
---

# 0002. Send game commands over gRPC

Recorded retrospectively on 2026-12-22 from commit `8ad4a63`. Git shows what was decided, not why.

## Context and Problem Statement

Since [0001](0001-split-game-svc-from-api.md), api has to send commands such as `create`, `join` and `move` to game-svc over the network. It used RabbitMQ request/reply from 2026-10-10. What should carry commands?

## Decision Drivers

- RabbitMQ is overkill for this job
- TODO: the other reasons

## Considered Options

1. RabbitMQ request/reply
2. Plain HTTP
3. gRPC

## Decision Outcome

Chosen: option 3.

- Over RabbitMQ, because it is overkill here. TODO: the other reasons.
- Over plain HTTP, because TODO.

### Consequences

- Good: no RabbitMQ to run. Its other messages moved to Redis, which was already there.
- Good: the contract is a `.proto` file with generated types, and `buf breaking` can check its compatibility (CI does not run it yet).
- Bad: nothing buffers commands while game-svc is down; the caller gets an error.
- Bad: errors need hand-written mapping between `HttpException` and gRPC status.
- Bad: commands are not idempotent, so after a timeout the caller cannot tell whether a move was applied.

### Confirmation

`apps/backend/contract-tests/test/grpc.int-test.ts` sends commands from api's `GameClient` to a game-svc gRPC server. CI runs it in `test_integration`.

## More Information

RFC: [0002](../rfc/0002-how-commands-reach-game-svc.md), written after the decision.

Revisit when: TODO.
