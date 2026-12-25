# chess monorepo

## Documentation

New to the project: read [docs/architecture.md](docs/architecture.md) first. It goes from the goals to the parts and links to everything below.

Before changing code, find your topic in [context.yaml](context.yaml) and read what it lists. If it is not there, start from [MAP.md](MAP.md) and the map of the package it points to.

| Question | Source |
| --- | --- |
| What is chess, and how is it built as a whole? | [docs/architecture.md](docs/architecture.md), in the arc42 format |
| Where is the code, and how do I run it? | [MAP.md](MAP.md) |
| How does it work: services, data, flows, delivery guarantees, known defects? | C4 model in [architecture/](architecture/): `model.c4` for parts and relationships, `views.c4` for flows |
| Why is it built this way? | Decision records in [docs/adr/](docs/adr/). The discussion before a decision: [docs/rfc/](docs/rfc/) |
| Which abstraction levels are there? | [docs/abstraction-levels.md](docs/abstraction-levels.md) |
| What can be called: HTTP routes, socket events, gRPC methods? | Generated [OpenAPI](docs/reference/openapi.yaml) and [AsyncAPI](docs/reference/asyncapi.yaml) specs, and [game.proto](packages/game-protocol/proto/chess/game/v1/game.proto) |
| How do we change an event or API without breaking open tabs? | [docs/compatibility.md](docs/compatibility.md) |
| How should UI be reviewed? | [apps/frontend/CLAUDE.md](apps/frontend/CLAUDE.md) |
| What must always be true for bets, payouts, top-ups, clocks and reconnects? | [docs/domain-rules.md](docs/domain-rules.md) |
| Which states can a game, a bet and a payment be in? | [docs/state-machines.md](docs/state-machines.md) |
| How well must it work? | Non-functional requirements in [docs/nfr/](docs/nfr/) |
| What makes a document good? | [docs/standard.md](docs/standard.md), read it before writing one |
| What are we about to build? | Design documents in [docs/design/](docs/design/) |

If a document and the code differ, the code wins; fix the document. How to update each one: [MAP.md](MAP.md#documentation).

## Purpose and review stance

Educational pet project; the owner studies system design and DevOps.

- Criticize existing and proposed solutions: pros, cons, why it is needed, why not.
- Always give alternatives (patterns, tools, trade-offs).
- Judge everything at scale: thousands of concurrent players, open sockets and I/O ops per second. Think throughput, latency, contention, hot keys, fan-out, backpressure, failure modes, horizontal scaling.

## Secrets

- Never read or print `.env` files, Terraform state or `*.tfvars`, Secret values or Secret Manager versions (`gcloud secrets versions access`); use `.env.sample` / `.env.example` / `terraform.tfvars.example` (in `../chess-infra`).
