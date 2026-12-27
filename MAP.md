---
question: Where is everything in this repo, and which command do I run?
---

# chess map

Online chess app: pnpm workspaces and Turborepo, Node 24, default branch `main`. Open the map of the package you need:

| Path | Package | What | Map |
| --- | --- | --- | --- |
| apps/backend | | index of the backend maps, where to change what | [MAP](apps/backend/MAP.md) |
| apps/backend/api | `api` | core: REST, Socket.IO gateway, game history, Postgres, Stripe | [MAP](apps/backend/api/MAP.md) |
| apps/backend/game-svc | `game-svc` | gRPC game engine: rules, Redis game state, clocks, socket pushes | [MAP](apps/backend/game-svc/MAP.md) |
| apps/backend/contract-tests | `backend-contract-tests` | tests that run both services in one process | |
| apps/frontend | `frontend` | SPA: Vite, Lit, signals, served by Fastify | [MAP](apps/frontend/MAP.md) |
| packages/contract | `@chess/contract` | socket and REST types shared by both sides | [MAP](packages/contract/MAP.md) |
| packages/game-protocol | `@chess/game-protocol` | api and game-svc contract: `.proto`, command types, views, rooms | [MAP](packages/game-protocol/MAP.md) |
| packages/backend-kit | `@chess/backend-kit` | logger, OTel, Redis, health, event streams | [MAP](packages/backend-kit/MAP.md) |
| packages/ui | `@chess/ui` | design tokens and `chess-*` Lit components | [MAP](packages/ui/MAP.md) |
| packages/backend-config | `@chess/backend-config` | tsconfig and ESLint base for backend packages | |
| packages/docs | `@chess/docs` | scripts that generate and check the documentation | |

Outside packages:

- `context.yaml`: what to read for each topic, across packages
- `architecture/`: C4 model; `docs/`: architecture overview, abstraction levels, RFCs, decision records, NFRs, design documents, OpenAPI and AsyncAPI specs
- `load-tests/`: k6 script that plays games over sockets
- `compose.yaml`: local Postgres and Redis; `integration.env`: test-only values
- `.semgrep/`: our own Semgrep rules, `chess.yaml`, and the code they are tested on, `chess.ts`
- `turbo.json`: task graph; `pnpm-workspace.yaml`: pinned versions
- `.github/workflows/`: `ci.yml` builds and deploys images, `docs.yml` checks documents, `semgrep.yml` audits dependencies and scans for insecure code; each app has its own Dockerfile
- `.githooks/`: `pre-commit` regenerates and stages maps and API specs
- `.claude/`: agents and `/check`, `/sync-contract`, `/design-review`, `/feature`
- Manifests: `../chess-gitops`; Terraform: `../chess-infra`

## Commands

From the repo root:

```bash
pnpm install
git config core.hooksPath .githooks          # once per clone: the pre-commit hook updates maps and API specs
docker compose up -d --wait                  # local infra (compose.yaml): Postgres :5434, Redis :6379; --profile otel adds Grafana LGTM (UI :3001, OTLP :4318)
pnpm dev                                     # turbo watch: frontend, api, game-svc; rebuilds @chess/* on change and restarts the apps
pnpm check                                   # turbo: typecheck + lint + test:unit, all packages; a change is done when it passes
pnpm build                                   # turbo: build all (contract, backend-kit, game-protocol first, then apps)
pnpm turbo run <task> --filter=api          # one package; also game-svc, frontend, @chess/contract, @chess/ui, @chess/backend-kit, @chess/game-protocol
pnpm turbo run <task> --affected             # only packages changed vs main
pnpm --filter api start:dev                  # core: REST + Socket.IO (needs apps/backend/api/.env)
pnpm --filter game-svc start:dev             # game-svc: gRPC (needs apps/backend/game-svc/.env)
pnpm --filter frontend dev                   # Fastify :3000 + Vite HMR; proxies /api, /socket.io to core :9200
pnpm --filter frontend lighthouse            # after build: first load size and time against docs/nfr/0001; needs Chrome
pnpm --filter @chess/ui storybook            # Storybook on :6006
pnpm turbo run build-storybook               # static Storybook (not part of build)
pnpm --filter @chess/game-protocol proto      # buf lint + regenerate src/generated; then `pnpm compat` must pass
pnpm --filter api exec prisma migrate dev    # new migration; `pnpm --filter api generate` after editing the schema
pnpm --filter game-svc views:rebuild         # after build: rebuild Redis read models from game snapshots; reads REDIS_URL from the shell, not .env
npx -y @redocly/cli@2.99.0 build-docs docs/reference/openapi.yaml -o /tmp/api.html  # REST routes as a web page; for socket events, paste asyncapi.yaml into studio.asyncapi.com
pnpm compat                                  # finds contract and .proto changes that break open tabs or old pods; compares with origin/dev
pnpm semgrep                                 # scan for insecure code, needs Docker; add `--severity WARNING` to see warnings too
uvx semgrep@1.190.0 scan --test --metrics=off --config .semgrep/chess.yaml .semgrep/chess.ts  # test our own rules after changing them
pnpm test:integration                        # recreates compose postgres-test/redis-test, then turbo test:integration; env from integration.env
pnpm test:load                               # k6 plays games against core on :9200, fails when a limit of docs/nfr/0002 is exceeded
```

## Documentation

| You changed | Do | Check |
| --- | --- | --- |
| A source file, REST route or socket event | `pnpm map`; add a note after the colon only if the name does not explain it | `pnpm map:check`, cost: `pnpm map:profile` |
| An HTTP route, socket event, gRPC method, or the type it takes or returns | Follow [docs/compatibility.md](docs/compatibility.md), then `pnpm reference` | `pnpm compat`, `pnpm docs:check` |
| A service, module, store or relationship | Edit `architecture/*.c4`; tag known problems `#defect`. Browse: `npx -y likec4@1.62.0 start architecture` | `pnpm model:check` |
| Nothing yet: a decision that is costly to reverse is still open | Add `docs/rfc/NNNN-title.md` with the options, `status: draft`, then `accepted` or `rejected` | `pnpm docs:check` |
| A decision that is costly to reverse | Add `docs/adr/NNNN-title.md`, list the [abstraction levels](docs/abstraction-levels.md) it changes, name the decisions it depends on, link its RFC in an `RFC:` line (or `RFC: none` and why), list it in [context.yaml](context.yaml) | `pnpm adr`, graph: `pnpm adr --graph` |
| A goal, a neighbour system, a service or store, how it is deployed, a big risk or a term | Update [docs/architecture.md](docs/architecture.md) | `pnpm docs:check` |
| A quality the system must have, with a measurable limit | Add `docs/nfr/NNNN-title.md` with a `category` from ISO/IEC 25010:2023, list it in [context.yaml](context.yaml). No number, no NFR | `pnpm docs:check` |
| Nothing yet: a task that needs a decision or touches several packages | Add `docs/design/NNNN-title.md`: link the decisions and NFRs, do not repeat them, then the plan. `status: draft`, `approved`, `done`. Not for bug fixes | `pnpm docs:check` |
| A rule about bets, payouts, top-ups, clocks or reconnects, or a test that protects one | Update [docs/domain-rules.md](docs/domain-rules.md). A rule without a test needs a `Gap:` line | `pnpm docs:check` |
| A status, an end reason, or code that moves a bet or a payment | Update [docs/state-machines.md](docs/state-machines.md) | `pnpm docs:check` |
| A path or flow named in [context.yaml](context.yaml) | Update it there | `pnpm docs:check` |
| Code of a topic in [context.yaml](context.yaml) | Run `/docs-review <topic>`, fix its documents, set `reviewed` to today | `pnpm docs:check`, only warns |
| Any other document | Keep it reachable from [CLAUDE.md](CLAUDE.md) | `pnpm docs:check` |

A map says only where things are. How they work goes into the model, why into a decision record, how well they must work into an NFR, a rule into a lint rule, a test or a one-line comment at the code it protects. The rules for every document: [docs/standard.md](docs/standard.md). `pnpm docs:check` runs all these checks, CI runs them too.
