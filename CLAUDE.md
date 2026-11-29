# chess monorepo

Online chess app. One git repo, pnpm workspaces + Turborepo. Default branch `main`.

| Path | Package | Stack | Owner | Details |
| --- | --- | --- | --- | --- |
| [apps/backend](apps/backend/CLAUDE.md) | | Backend services, one package each; shared backend rules and map | backend | [MAP.md](apps/backend/MAP.md) |
| apps/backend/api | `api` | core: REST, Socket.IO gateway, game history, Prisma 7 / Postgres, Stripe | backend | |
| apps/backend/game-svc | `game-svc` | gRPC game engine: domain, Redis game state, clocks, socket pushes | backend | |
| apps/backend/contract-tests | `backend-contract-tests` | Integration tests that run api and game-svc code together (gRPC round trip, emitter -> adapter, views rebuild) | backend | |
| packages/backend-kit | `@chess/backend-kit` | Nest infrastructure shared by services: logger, OTel, Redis, health probes, Redis Streams. Compiled to `dist/` | backend | |
| packages/game-protocol | `@chess/game-protocol` | api <-> game-svc contract: `.proto`, generated gRPC code, gRPC options/errors, command types and DTOs, read-model views, socket rooms/types. Compiled to `dist/` | backend | |
| packages/backend-config | `@chess/backend-config` | Shared tsconfig and ESLint base for backend packages | backend | |
| [apps/frontend](apps/frontend/CLAUDE.md) | `frontend` | SPA: Vite, TypeScript, Lit, @preact/signals-core, socket.io-client; layers config/data/vm/view; served by Fastify | frontend | [MAP.md](apps/frontend/MAP.md) |
| [packages/contract](packages/contract/CLAUDE.md) | `@chess/contract` | Socket event enums, payload types, REST types. Compiled with tsc to `dist/` | backend | |
| [packages/ui](packages/ui/CLAUDE.md) | `@chess/ui` | Design system: Tailwind 4 tokens and styles, generic Lit web components (`chess-*`), Storybook 10 (web-components) | frontend | |
| [deploy/k8s](deploy/k8s/README.md) | | Platform: one Argo CD `Application` per tool in `platform/argocd/` (operators, telemetry, Gateway, External Secrets, Argo CD itself), app of apps from `main`; a cluster is bootstrapped by hand: `helm install` Argo CD, the repo credential, `platform/root.yaml`. Envs as kustomize `base/` + `overlays/{dev,stage}`, synced by Argo CD | backend | |

Read the package's own CLAUDE.md (and MAP.md) before touching it. Node 24 (`.nvmrc`). Ownership is enforced by [.github/CODEOWNERS](.github/CODEOWNERS).

## Purpose and review stance

Educational pet project; the owner studies system design and DevOps.

- Criticize existing and proposed solutions: pros, cons, why it is needed, why not.
- Always give alternatives (patterns, tools, trade-offs).
- Judge everything at scale: thousands of concurrent players, open sockets and I/O ops per second. Think throughput, latency, contention, hot keys, fan-out, backpressure, failure modes, horizontal scaling.

## Commands (repo root)

```bash
pnpm install
docker compose up -d --wait                  # local infra (compose.yaml): Postgres :5434, Redis :6379; --profile otel adds Grafana LGTM (UI :3001, OTLP :4318)
pnpm dev                                     # turbo watch: frontend, api, game-svc; rebuilds @chess/* on change and restarts api/game-svc
pnpm check                                   # turbo: typecheck + lint + test:unit, all packages
pnpm build                                   # turbo: build all (contract, backend-kit, game-protocol first, then apps)
pnpm turbo run <task> --filter=api          # one package; also game-svc, frontend, @chess/contract, @chess/ui, @chess/backend-kit, @chess/game-protocol
pnpm turbo run <task> --affected             # only packages changed vs main
pnpm --filter api start:dev                  # core: REST + Socket.IO (needs apps/backend/api/.env)
pnpm --filter game-svc start:dev             # game-svc: gRPC (needs apps/backend/game-svc/.env)
pnpm --filter frontend dev                   # Fastify :3000 + Vite HMR; proxies /api, /socket.io to core :9200
pnpm --filter @chess/ui storybook            # Storybook on :6006
pnpm turbo run build-storybook               # static Storybook (not part of build)
pnpm test:integration                        # recreates compose postgres-test/redis-test, then turbo test:integration; env from integration.env
kubectl apply -f deploy/k8s/platform/root.yaml               # last bootstrap step (after helm install argo-cd and the repo credential, see deploy/k8s/README.md); Argo CD then installs the platform by sync waves
terraform -chdir=deploy/terraform/gcp plan                   # GKE cluster, Secret Manager secrets (no values), IAM for External Secrets
kubectl --context minikube -n argocd get applications        # every platform tool and env: SYNC, HEALTH
minikube tunnel                              # own terminal (sudo): gateway on 127.0.0.1:80 -> http://{dev,stage}.chess.localhost
deploy/k8s/admin-ui.sh                       # envs :8090 (gateway), Argo CD :8080, Kibana :5601, Headlamp :4466 via port-forward (current kube context)
kubectl kustomize deploy/k8s/overlays/dev | kubectl --context minikube diff --server-side -f -   # what Argo CD would change in chess-dev
kubectl --context minikube -n kube-system create token headlamp-admin --duration=8h | pbcopy   # Headlamp sign-in token
```

Turbo task graph (`turbo.json`): `generate` (prisma generate in `api`) and `^build` (builds `@chess/contract`, `@chess/backend-kit`, `@chess/game-protocol`) run before `build`, `typecheck`, `lint`, `test:unit`, `test:integration`, `dev`. `db:test` (api: `prisma migrate deploy` + seed on the test DB) runs before `test:integration` and `test:e2e`. `dev` is `interruptible` in api and game-svc (`apps/backend/*/turbo.json`), so `turbo watch` restarts them after a dependency rebuild. Outside turbo, build those packages first.

## Contract rules

- Socket events, socket payloads and REST request/response types live only in `@chess/contract`. Apps never redefine them; backend DTO classes `implements` the contract type.
- Changes are additive and backward compatible (expand -> migrate -> contract). Old browser tabs and old pods run next to new ones during a rollout (version skew).
- Deploy order for additive changes: backend first, then frontend.
- gRPC `.proto` is backend-internal (core <-> game-svc): `packages/game-protocol/proto`, `pnpm --filter @chess/game-protocol proto`, `proto:breaking` must pass.
- After touching the contract or either side of it, run `/sync-contract`.

## Deploy

- Images build from the repo root context using `turbo prune <app> --docker`: `apps/backend/api/Dockerfile` (targets `migrate`, `runtime`), `apps/backend/game-svc/Dockerfile`, `apps/frontend/Dockerfile` (Vite `dist/` + Fastify, `pnpm deploy --prod`). Images: `chess-api`, `chess-api-migrate`, `chess-game-svc`, `chess-frontend`; the k8s workload and OTel service name of `api` stay `core` / `chess-core`.
- GitOps: Argo CD `ApplicationSet` syncs `deploy/k8s/overlays/dev` from branch `dev` into `chess-dev` and `overlays/stage` from `main` into `chess-stage`. The platform too: root `Application platform` syncs `deploy/k8s/platform/argocd/` from `main`, one `Application` per tool ordered by sync waves; add or remove a tool by adding or deleting its file. Never `kubectl apply` manifests by hand (self-heal reverts it); change Git.
- CI on a push to `dev` builds all images as `ghcr.io/<owner>/chess-*:<sha>`, sets them in `overlays/dev` with `kustomize edit set image` and commits to `dev`, then opens or updates the PR `promote/stage` with the same tags in `overlays/stage`; merging it promotes to stage, which never rebuilds. All of it is declaration in `ci.yml`, no repo scripts.
- Nothing is public on GKE: the gateway proxy Service is `ClusterIP`, no load balancer, no public IP. `deploy/k8s/admin-ui.sh` port-forwards the gateway (envs on `http://<env>.chess.localhost:8090`) and the admin UIs (Argo CD, Kibana, Headlamp).
- Same-origin routing per env: `<env>.chess.localhost` with `/api/*` -> core (prefix stripped), `/socket.io` -> core, the rest -> frontend. The frontend bundle defaults to `/api` (Dockerfile `ARG`s), so one image runs in every env. Roll back by reverting the deploy commit or promotion merge; one service alone by setting its `newTag` to an older SHA.
- Env Secrets come from External Secrets (`Password` generators, `ClusterSecretStore gcp` over GCP Secret Manager, Workload Identity, GKE only); third-party keys, the GHCR token and the Argo CD deploy key live in Secret Manager, values added with `gcloud secrets versions add`, never through Terraform or Git.
- CI: [.github/workflows/ci.yml](.github/workflows/ci.yml), `--affected` on PRs, integration tests with Postgres + Redis.

## Working rules

- Never read or print `.env` files, Terraform state or `*.tfvars`, Secret values or Secret Manager versions (`gcloud secrets versions access`); use `.env.sample` / `.env.example` / `terraform.tfvars.example`.
- Never edit `packages/game-protocol/src/generated` by hand.
- Done means `pnpm turbo run typecheck lint test:unit --affected` passes (`/check`).
- Dependencies: add with `pnpm --filter <pkg> add <dep>`. Native build scripts must be allowed in `pnpm-workspace.yaml` `allowBuilds`. `overrides` there pin `socket.io` and `@opentelemetry/api` to single copies; keep them single.

## Harness (`.claude/`)

Agents: `backend-engineer`, `frontend-engineer`, `contract-checker`, `design-reviewer`, `verifier`.

Commands: `/check [package|all]`, `/sync-contract`, `/design-review <topic>`, `/feature <description>`.
