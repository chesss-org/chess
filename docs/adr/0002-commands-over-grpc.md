---
question: Why do game commands travel over gRPC?
status: accepted
date: 2026-11-03
levels: [service, contract]
depends-on: [0001]
supersedes: []
---

# 0002. Send game commands over gRPC

Recorded retrospectively on 2026-12-22 from commit `8ad4a63`. Git shows what was decided, not why. Danylo gave the reasons on 2026-12-24.

## Context and Problem Statement

Since [0001](0001-split-game-svc-from-api.md), api has to send commands such as `create`, `join` and `move` to game-svc over the network. It used RabbitMQ request/reply from 2026-10-10. What should carry commands?

## Decision Drivers

- RabbitMQ is overkill for this job
- Speed: calls between the two servers should carry less HTTP overhead
- A typed contract between the services

## Considered Options

1. RabbitMQ request/reply
2. Plain HTTP
3. gRPC

## Decision Outcome

Chosen: option 3.

- Over RabbitMQ, because it is overkill here.
- Over plain HTTP, because gRPC is expected to be faster, with binary messages over one shared connection, and its contract is typed. The speed was not measured.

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
