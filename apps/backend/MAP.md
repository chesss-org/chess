---
question: Which files do I touch for a backend change?
---

# Backend map

Files, routes, events and keys are in each package's own map; open only the one you need:

| Map | Holds |
| --- | --- |
| [api/MAP.md](api/MAP.md) | core: REST routes, socket events, game history |
| [game-svc/MAP.md](game-svc/MAP.md) | game engine: commands, domain, Redis keys |
| [backend-kit](../../packages/backend-kit/MAP.md) | logger, telemetry, Redis client, health, event streams |
| [game-protocol](../../packages/game-protocol/MAP.md) | gRPC contract, command types, read-model views, socket rooms |
| [contract](../../packages/contract/MAP.md) | socket and REST types shared with the frontend |

`contract-tests/` runs both services in one process: gRPC round trip, Redis emitter to Redis adapter, views rebuild to `GameReadModel`.

## Where to change

| To add | Touch |
| --- | --- |
| A game command | `game.contract.ts`, `game.proto`, `game.command.ts`, `game.service.ts`, `game.grpc.controller.ts`, `game.client.ts`; `game.gateway.ts` if a player triggers it |
| A read model | `views.ts`, `keys.ts`, `game.repository.ts`, `views-rebuild.script.ts`, `game-read.model.ts` |
| An integration event | `integration-event.ts`, the producer (`game-event.mapper.ts`), a consumer like `game-history.consumer.ts` |
| A gRPC error mapping | `http-to-grpc.filter.ts`, `grpc.errors.ts`, `ws-validation.filter.ts` |
| A file role | `ROLE_SUFFIXES` in `packages/backend-config/eslint.base.mjs` |
| A service | a copy of `game-svc/`; the matrices and `IMAGES` in `.github/workflows/ci.yml`; `base/` and both overlays in `../chess-gitops` |
