---
question: How do commands reach game-svc?
status: accepted
date: 2026-12-24
---

# RFC-0002: How do commands reach game-svc?

Written on 2026-12-24, after the decision of 2026-11-03 in [ADR 0002](../adr/0002-commands-over-grpc.md). The options come from the ADR, and RabbitMQ was the earlier version in `31ac9f4`. Danylo's reasons for gRPC are speed, a typed contract and that RabbitMQ was overkill. The other arguments are added now.

## Problem

api sends commands such as `create`, `join` and `move` to game-svc and waits for the answer. RabbitMQ request/reply does this now, but it is a broker to run for a job that is a plain call. What should carry commands?

## Proposal

Option 3: gRPC, with the contract in `game.proto`.

## Alternatives

| Option | Good | Bad |
| --- | --- | --- |
| 1. RabbitMQ request/reply | A command can wait while game-svc restarts | A broker to run. Waiting helps little here: a move that arrives late is useless to a player on a clock |
| 2. Plain HTTP with JSON | Easy to call and debug, no code generation | Types and compatibility have to be kept in step by hand |
| 3. gRPC | Less overhead per call, typed contract, deadlines, and `buf breaking` can find incompatible changes | Generated code. Errors have to be mapped by hand. The client must spread calls over pods itself, which we do with `round_robin` in `grpc.options.ts` |

None of the three makes a command safe to repeat. After a timeout, the caller cannot tell whether a move was applied.

## Open questions

- How much faster is gRPC here than plain HTTP? It was not measured.
- Should each command carry an id, so that a retry after a timeout is safe?
