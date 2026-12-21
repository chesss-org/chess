# chess_backend

NestJS 12 backend for an online chess app: one workspace package per service, each with its own `package.json`, image and k8s workload. `api/` (package `api`, k8s workload `core`: REST, Socket.IO gateway, game history, Postgres via Prisma 7, Stripe, Google OAuth) calls `game-svc/` (package `game-svc`: game rules, Redis state, clocks, gRPC server) over gRPC; game-svc answers through gRPC replies, Redis Stream events and Socket.IO emits via Redis. Shared code lives in packages, never in a sibling app:

| Package | What goes there |
| --- | --- |
| `@chess/backend-kit` (`packages/backend-kit`) | Service-agnostic Nest infrastructure: `/logger`, `/telemetry`, `/otel` (side-effect import, first line of every `main.ts`), `/redis` (client, keys, errors), `/health` (`HealthModule.forRoot({ probes })`, `ReadinessProbe`), `/messaging` (`EventStream`, integration events) |
| `@chess/game-protocol` (`packages/game-protocol`) | What api and game-svc agree on: `proto/` + `src/generated` (`/generated/*`), `/grpc` (proto paths, loader/channel options, HttpException <-> gRPC status), and from the root entry the command types (`GameCommands`, `ClientIdentity`), command DTOs, read-model views, socket rooms and namespace types |
| `@chess/backend-config` (`packages/backend-config`) | `tsconfig.base.json` and the ESLint base (`backendConfig(dirname, ...extra)`) every backend package extends |
| `@chess/contract` (`packages/contract`) | Frontend <-> backend socket and REST types |

`contract-tests/` (package `backend-contract-tests`) holds the integration tests that need both services' code in one process: gRPC round trip (game-svc server + api `GameClient`), Redis emitter -> Redis adapter, views rebuild -> `GameReadModel`. It depends on both apps, so turbo reruns it when either changes. Apps never import each other in `src/`.

A new service: copy `game-svc/` (package.json, nest-cli, tsconfig, eslint.config.mjs, Dockerfile, `.env.sample`), depend on `@chess/backend-kit` and only the protocol packages it speaks, add a Deployment to `base/` (and its `kustomization.yaml`) and its image to both overlays in `../chess-gitops`, and a row to the `images` matrix and `IMAGES` in `.github/workflows/ci.yml`.

See [MAP.md](MAP.md) for the module layout, REST routes, WebSocket events and data model. Workspace-wide rules, the cross-repo contract and shared agents/commands are in [../../CLAUDE.md](../../CLAUDE.md).

## Purpose and review stance

This is an **educational** pet project; the owner is studying system design and DevOps.

- Criticize solutions, existing and proposed: pros, cons, why it is necessary, why not.
- Always give alternatives (other patterns, tools, trade-offs) so other ways to solve the same task stay in view.
- Evaluate everything as if the system serves thousands of concurrent players, thousands of open connections and thousands of I/O operations per second: think about throughput, latency, contention, hot keys, fan-out, backpressure, failure modes and horizontal scaling.

## Commands

From the repo root (each app reads its own `.env`, copied from its `.env.sample`, whose URLs match `compose.yaml`):

```bash
docker compose up -d --wait                  # Postgres + Redis for dev
pnpm dev                                     # turbo watch: api + game-svc (+ frontend), restarts on @chess/* rebuilds
pnpm --filter api start:dev                  # core in watch mode, apps/backend/api/.env
pnpm --filter game-svc start:dev             # game-svc in watch mode (gRPC on GRPC_PORT 50051, health on HEALTH_PORT 9300), apps/backend/game-svc/.env
pnpm --filter @chess/game-protocol proto     # buf lint + regenerate src/generated from proto/
pnpm --filter game-svc views:rebuild         # after build: rebuild Redis read models from game snapshots
pnpm turbo run build --filter=api            # builds @chess/* deps first, then nest build -> dist/
pnpm turbo run typecheck lint test:unit --filter=api --filter=game-svc --filter=@chess/backend-kit --filter=@chess/game-protocol
pnpm test:integration                        # fresh compose postgres-test (:5433, tmpfs) + redis-test (:6391), api db:test, every *.int-test.ts
pnpm turbo run test:e2e --filter=api         # *.e2e-test.ts on the same test DB; 9 of 20 fail today, not run in CI
pnpm --filter api test:cov                   # unit tests with coverage of src/
pnpm --filter api generate                   # after editing api/prisma/schema.prisma
pnpm --filter api exec prisma migrate dev    # create a migration
pnpm --filter api exec prisma db seed -- --env test
```

Single test file: `cd apps/backend/game-svc && NODE_OPTIONS=--experimental-vm-modules npx jest test/game/game.service.test.ts`. Redis-backed `*.int-test.ts` files (repository, clock, event stream, gRPC round trip, socket emitter, views rebuild) only need `REDIS_URL` (Redis ≥ 8.2 for `XADD … ACKED`). Every `test:integration` / `test:e2e` script loads the root `integration.env` (`node --env-file`, test-only values, OTel off); variables already set in the shell win. Tests import `@chess/*` packages from `dist/`, so build them first (turbo does it through `^build`).

## Toolchain facts that bite

- Node >= 22.12 (`.nvmrc` = 24). Nest 12 and several deps are ESM-only; the app compiles to CommonJS and loads them via `require(esm)`. Do not add `"type": "module"`.
- Jest must run with `NODE_OPTIONS=--experimental-vm-modules` (already in the npm scripts) or ESM-only deps fail to load.
- `tsconfig.json` uses `module: nodenext` + `isolatedModules`. Re-export types with `export type`, and use `import type` for types that only appear in decorated signatures (TS1272).
- CommonJS deps that tests spy on (`bcrypt`, `@sendgrid/mail`) are imported with a default import (`import bcrypt from 'bcrypt'`), not `import * as`. Namespace imports produce frozen objects and break `jest.spyOn`.
- Prisma 7: the connection URL lives in `prisma.config.ts`, not in `schema.prisma`. `PrismaService` and `prisma/seed.ts` connect through `@prisma/adapter-pg`.
- Cache is `@nestjs/cache-manager` + Keyv (`@keyv/redis`), configured in `api/src/app.module.ts`.
- Shared packages are compiled (`dist/`) and must stay single-instance with the apps: `@nestjs/*`, `class-validator`, `@grpc/grpc-js` and `rxjs` are `peerDependencies` there (plus `devDependencies` for their own build), never plain `dependencies`. Two copies of `@nestjs/common` break `instanceof HttpException` in filters; two copies of `class-validator` make `ValidationPipe` skip the DTO rules silently. Check with `node -p "require('fs').realpathSync(require.resolve('@nestjs/common/package.json'))"` from each package.
- `StripeService.stripe` is created lazily, because Stripe 23 throws on an empty key. `apiVersion` is pinned to `2022-11-15` via a cast; changing it changes webhook payload shapes.
- Do not enable `@typescript-eslint/consistent-type-imports` here: with `emitDecoratorMetadata`, turning a DI constructor param into `import type` silently breaks Nest injection.

## Conventions

- One Nest module per domain: `auth`, `user`, `gateway`, `payments`, `game-history`, `game-read`, `health` in api; `game` + `transport` in game-svc. Each has `*.controller.ts` / `*.gateway.ts`, `*.service.ts`, and a `*.model.ts` that wraps Prisma.
- DTOs are `class-validator` classes in `<module>/dto/`, re-exported from `dto/index.ts`.
- Live game state is in Redis (`GameRepository`), never in process memory, so any instance can serve any socket. Change a game only through `GameRepository.update(id, mutate)`: `mutate` may run several times on conflict, so keep it free of side effects (emit and record metrics after it returns).
- api and game-svc share only `@chess/game-protocol` and `@chess/backend-kit`. core writes only through `GameClient` commands and reads only through `GameReadModel` (`api/src/game-read`), never game snapshot keys; add a command by extending `GameCommands` in `game-protocol/src/game.contract.ts` (+ the rpc in `proto/`), a handler in `game-svc/src/game/game.command.ts`, and a method in `api/src/gateway/game.client.ts`. A new read model gets its shape in `game-protocol/src/views.ts`, goes into the save script in `game-svc/src/infrastructure/game/game.repository.ts` (same transaction as the snapshot) and into `game-svc/src/views-rebuild.script.ts`. The game aggregate (`game-svc/src/domain`) is private to game-svc; api has its own `Client` (`api/src/gateway/entities/client.entity.ts`) and talks in `ClientIdentity`.
- Game pushes come from game-svc: mutate the aggregate through a `Game` method that records a `GameDomainEvent`, and map the event to emits in `game-svc/src/transport/socket.publisher.ts` (Redis emitter -> Redis adapter on core). The core gateway emits no game events itself; `SocketNotifier` only covers connect/reconnect presence. Address emits to `user:<id>` / `game:<id>` rooms, never socket references.
- A game turning `ended` appends `game.v1.ended` to `{chess}:events` in the same Lua script (`MAXLEN ~ … ACKED`, Redis ≥ 8.2). `GameHistoryConsumer` (consumer group `history`, via `EventStream`) persists it, only if both players are authorized. A new consumer is a new group name; a new event is a new `EventType` value, versioned (`game.v2.…`) when its payload changes incompatibly.
- Redis must run with AOF (`appendonly yes`), or stream entries and live games are lost on a Redis restart.
- gRPC contract: edit `packages/game-protocol/proto/**`, run `pnpm --filter @chess/game-protocol proto` (buf lint + ts-proto into `src/generated`, committed), and keep it wire-compatible (`pnpm --filter @chess/game-protocol proto:breaking`, against `dev`). Never reuse a field number. Map proto <-> contract types in `game.grpc.controller.ts` (server) and `game.client.ts` (client); keep `HttpException`s in game-svc, `HttpToGrpcFilter` carries them to core.
- `@nestjs/microservices` must match the exact version of `@nestjs/core`; a newer microservices calls core methods that don't exist yet. The gRPC microservice is connected with `deferInitialization: true`, otherwise global filters/interceptors added after `connectMicroservice` are silently ignored.
- Commands are not idempotent: the client retries only on `UNAVAILABLE` (call never reached a server). Never add `DEADLINE_EXCEEDED` to `retryableStatusCodes`.
- Layers in game-svc: `src/domain` (pure game model), `src/game` (application: `GameService`, `GameCommandHandler` in `game.command.ts`), `src/transport` (gRPC controllers, filter, interceptor, socket emitter/publisher), `src/infrastructure/game` (Redis store, clock, events, metrics). In api: `src/<module>` (application/transport) and `src/infrastructure` (Prisma, Stripe, mail, Socket.IO adapter). `src/domain` must not import `@chess/backend-kit`, `@chess/game-protocol`, infrastructure libraries or other layers.
- Service and layer boundaries are enforced by `eslint-plugin-boundaries` in each app's `eslint.config.mjs` (`boundaries/dependencies`, default disallow, last matching policy wins). game-svc elements: `domain`, `game`, `transport`, `game-infra` (`src/infrastructure/game`), `root` (`src/*.ts`). api elements: `infra` (`src/infrastructure/*`), `module` (every other `src/*`), `root`. File categories: `controller` (`*.controller.ts`, `*.gateway.ts`), `service` (`src/*/*.service.ts`), `repository` (`*.model.ts`, `*.repository.ts`). Every `src` file is `main.ts`, `index.ts` or `<name>.<role>.ts` with a role from `ROLE_SUFFIXES` in `@chess/backend-config/eslint` (`module`, `controller`, `gateway`, `service`, `model`, `repository`, `dto`, `entity`, `types`, `interface`, `event`, `guard`, `interceptor`, `filter`, `adapter`, `provider`, `client`, `consumer`, `publisher`, `notifier`, `command`, `mapper`, `metrics`, `probe`, `cache`, `store`, `config`, `script`); file names are kebab-case. A file without one fails `boundaries/dependencies` (`rolePolicies`); a new role goes into that list first. A new top-level folder in `src` is a new element: classify it there first. Importing a sibling app (`api`, `game-svc`) from `src/` is a lint error.
- Boundary rules have no exceptions: no `eslint-disable` for `boundaries/*` or `max-classes-per-file`. If a new rule needs a baseline, use ESLint bulk suppressions (`--suppress-rule`) and prune them as the code gets fixed.
- `import '@chess/backend-kit/otel'` must stay the first import in every service's `src/main.ts`, or auto-instrumentation misses modules required before it.
- Logs go to stdout as one JSON line per entry (`LoggerService`, winston); the OTel SDK sends only traces and metrics. `instrumentation-winston` injects `trace_id`/`span_id` and has `disableLogSending: true`. Never add a log exporter or file transport: the node agent tails stdout. `LOG_FORMAT=pretty` is for a local terminal only.
- Socket.IO event names, socket payload types and REST request/response types come from `@chess/contract` (`packages/contract`, owned by backend); never hardcode event strings. `class-validator` DTOs stay here and `implements` the contract type, so drift is a compile error. Contract changes are additive only; rebuild it (`pnpm --filter @chess/contract build`) before typecheck/test when running outside turbo.
- Prettier: single quotes, trailing commas. Tests live in each package's `test/` and mirror its `src/`; a test that needs both services goes to `contract-tests/`.

## Single responsibility and SOLID

Lint enforces the structure (boundaries, `max-classes-per-file: 1`). Everything below is on the author; apply it when writing code and call it out when reviewing.

- **S**: one reason to change per class. Controller/gateway = transport only (DTO in, one service call, map out). Service = one use-case family of its own module. `*.model.ts` / `*.repository.ts` = persistence only, the only app files that touch Prisma or Redis (health controllers excepted). When a service picks up a second concern (e.g. balance logic inside `UserService` used by `payments`), extract a service and export it from the module's `index.ts`. One class per file; split DTO files instead of grouping classes.
- **O**: extend by adding, not by growing `switch` chains: a new game command is a `GameCommands` entry + handler, a new domain event is a `GameDomainEvent` variant mapped in `socket.publisher.ts`, a new stream consumer is a new consumer group.
- **L**: implementations of an abstraction (`GamePublisher`, `GameAdapterI`) are drop-in: same inputs, no new thrown error types, no no-op methods.
- **I**: inject the narrowest dependency. Do not pass `PrismaService` or the Redis client up through layers; another module gets a small exported service, not the module's internals.
- **D**: application code (`src/game`, services) depends on abstractions it owns (`GamePublisher`, repositories); infrastructure implements them; `src/domain` depends on nothing. Bind with Nest providers (`{ provide: Abstract, useClass: Impl }`), never `new` a dependency inside a class.
- Cross-module imports go only through `<module>/index.ts`, `*.module.ts`, `dto/` or `entities/`; everything else in a module is private.
- Smells that mean "split it": more than ~4 constructor dependencies, a method over ~50 lines or branching on a type/status, a file over ~300 lines (`game-process.entity.ts` already is), names like `*Manager`, `*Utils`, `*Helper`, or "And".
