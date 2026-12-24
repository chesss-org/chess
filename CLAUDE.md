# chess monorepo

## Documentation

Before changing code, read [MAP.md](MAP.md) and the map of the package it points to.

| Question | Source |
| --- | --- |
| Where is the code, and how do I run it? | [MAP.md](MAP.md) |
| How does it work: services, data, flows, delivery guarantees, known defects? | C4 model in [architecture/](architecture/): `model.c4` for parts and relationships, `views.c4` for flows |
| Why is it built this way? | Decision records in [docs/adr/](docs/adr/): [0001](docs/adr/0001-split-game-svc-from-api.md), [0002](docs/adr/0002-commands-over-grpc.md), [0003](docs/adr/0003-credit-stripe-session-once.md), [0004](docs/adr/0004-hold-bets-at-game-start.md), [0005](docs/adr/0005-return-stuck-bets-with-a-sweep.md), [0006](docs/adr/0006-choose-ids-by-who-creates-them.md), [0007](docs/adr/0007-cache-sessions-in-redis.md) |
| How should UI be reviewed? | [apps/frontend/CLAUDE.md](apps/frontend/CLAUDE.md) |
| How well must it work? | Non-functional requirements in [docs/nfr/](docs/nfr/): [0001](docs/nfr/0001-fast-first-load.md), [0002](docs/nfr/0002-fast-moves-under-load.md), [0003](docs/nfr/0003-no-known-insecure-code.md) |

If a document and the code differ, the code wins; fix the document. How to update each one: [MAP.md](MAP.md#documentation).

## Purpose and review stance

Educational pet project; the owner studies system design and DevOps.

- Criticize existing and proposed solutions: pros, cons, why it is needed, why not.
- Always give alternatives (patterns, tools, trade-offs).
- Judge everything at scale: thousands of concurrent players, open sockets and I/O ops per second. Think throughput, latency, contention, hot keys, fan-out, backpressure, failure modes, horizontal scaling.

## Secrets

- Never read or print `.env` files, Terraform state or `*.tfvars`, Secret values or Secret Manager versions (`gcloud secrets versions access`); use `.env.sample` / `.env.example` / `terraform.tfvars.example` (in `../chess-infra`).
