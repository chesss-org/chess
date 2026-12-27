---
question: What is chess, and how is it built as a whole?
---

# Architecture

The starting point for anyone new to the project. It follows the [arc42](https://arc42.org/overview) template: twelve sections, from goals to details. Each section gives the short answer and links to the document that extends it.

## 1. Introduction & Goals

Chess is an online chess app. Players meet in a lobby and play with a clock, signed in or anonymous. Signed-in players can top up a balance with Stripe and bet on a game. It is also an educational project: its owner studies system design and DevOps on it, so every design is judged as if thousands of people played at once.

| Quality goal | Meaning | Details |
| --- | --- | --- |
| Correct money | A bet or a top-up is never lost or counted twice | [Domain rules](domain-rules.md) |
| Fast moves | The opponent sees a move at once, also under load | [NFR-0002](nfr/0002-fast-moves-under-load.md) |
| Security | No known insecure code | [NFR-0003](nfr/0003-no-known-insecure-code.md) |
| Fast start | The lobby opens quickly on a first visit | [NFR-0001](nfr/0001-fast-first-load.md) |

| Who | Needs from the architecture |
| --- | --- |
| Player | A fair clock, safe money, a game that survives a lost connection |
| Owner | Clear trade-offs to learn from, and a system that can grow |
| Claude, as a developer | A path from the big picture to the right file |

## 2. Constraints

- One repository for all apps and packages, TypeScript in all of them.
- Kubernetes manifests and Terraform live in two other repositories, `chess-gitops` and `chess-infra`. So a code change and its new env variable cannot ship in one step.
- Old browser tabs and old pods run next to new ones during a rollout, so changes to a contract must be backward compatible: [compatibility rules](compatibility.md).

## 3. Context & Scope

| Neighbour | What crosses the border |
| --- | --- |
| Player | Pages and REST over HTTPS, game events over Socket.IO |
| Stripe | We create a checkout session, Stripe reports the payment with a webhook |
| Google | Sign-in with OAuth |
| SendGrid | Verification mail. Not in use yet: sending is switched off |

Diagram: view `context` in [views.c4](../architecture/views.c4).

## 4. Solution Strategy

| Goal | Approach | Decision |
| --- | --- | --- |
| Scale the game apart from the rest | The game engine is its own service | [0001](adr/0001-split-game-svc-from-api.md) |
| Fast moves | Live games stay in Redis. A move does not touch Postgres | |
| Correct money | Balances stay in Postgres. Bets are taken when a game starts, top-ups are credited once | [0004](adr/0004-hold-bets-at-game-start.md), [0003](adr/0003-credit-stripe-session-once.md) |
| No lost results | The end of a game and its event are saved together, and the event is delivered until it is handled or set aside as dead | |
| Fast start | A small single-page app, sent compressed | |

## 5. Building Block View

| Building block | Responsible for | Inside |
| --- | --- | --- |
| frontend | Everything the player sees | [Map](../apps/frontend/MAP.md) |
| core (package `api`) | REST, sockets, sign-in, payments, bets, game history | [Map](../apps/backend/api/MAP.md) |
| game-svc | Game rules, clocks, live games | [Map](../apps/backend/game-svc/MAP.md) |
| Postgres | Users, balances, payments, held bets, finished games. Only core uses it | |
| Redis | Live games, read views, the event stream, socket messages between pods, cache | |

Diagrams: views `containers`, `frontendComponents`, `coreComponents` and `gameSvcComponents` in [views.c4](../architecture/views.c4). Shared packages: [MAP.md](../MAP.md).

## 6. Runtime View

The main path of a game:

1. The browser opens a socket to core and gets the lobby.
2. A second player joins. core holds both bets and tells game-svc to start the game.
3. Each move goes from the browser through core to game-svc, which checks it, saves it in Redis and sends it to both players.
4. The game ends by a move, a player's choice or the clock. core reads the event, saves the game and settles the bets.

Step by step, one flow each: the dynamic views in [views.c4](../architecture/views.c4).

## 7. Deployment View

- [ci.yml](../.github/workflows/ci.yml) builds the images on every push to `dev` and writes their tags into `chess-gitops`. From there Argo CD rolls them out to the `chess-dev` environment.
- Merging the promotion pull request in `chess-gitops` rolls the same images out to `chess-stage`.
- core and game-svc can run as several pods. Pods of core share sockets through Redis, and one game-svc pod at a time watches the clocks.

## 8. Crosscutting Concepts

| Concept | Where |
| --- | --- |
| Rules that must always hold for bets, clocks and reconnects | [Domain rules](domain-rules.md) |
| States of a game, a bet and a payment | [State machines](state-machines.md) |
| What can be called | [OpenAPI](reference/openapi.yaml) for REST routes, [AsyncAPI](reference/asyncapi.yaml) for socket events, [game.proto](../packages/game-protocol/proto/chess/game/v1/game.proto) for gRPC |
| Logging, telemetry, health checks, event streams | [backend-kit](../packages/backend-kit/MAP.md) |
| Look and components of the interface | [ui](../packages/ui/MAP.md) |
| How documents are written | [Standard](standard.md), [abstraction levels](abstraction-levels.md) |

## 9. Architectural Decisions

Decision records are in [docs/adr/](adr/). `pnpm adr` lists them with their status and the abstraction levels they change. Choices that are still open are in [docs/rfc/](rfc/), planned work is in [docs/design/](design/).

## 10. Quality Requirements

The goals of section 1 with measurable limits and the way each is checked: [docs/nfr/](nfr/). All current limits are proposals.

## 11. Risks & Technical Debt

| Risk | Details |
| --- | --- |
| Players can lose or gain money in known cases | Lines marked `Gap:` in the [domain rules](domain-rules.md) |
| core reaches its limit first under load. Lobby changes go to every open lobby page and to tabs opened before the lobby room, so a full lobby is still expensive | [NFR-0002](nfr/0002-fast-moves-under-load.md), [ADR 0008](adr/0008-subscribe-on-the-lobby-page.md) |
| All live games depend on one Redis | [ADR 0006](adr/0006-choose-ids-by-who-creates-them.md) on what a data loss means for ids |
| A paid top-up can stay uncredited, and nothing detects it | [ADR 0003](adr/0003-credit-stripe-session-once.md) |

## 12. Glossary

| Term | Meaning |
| --- | --- |
| core | The service built from the package `api`. In Kubernetes and telemetry it is called core |
| Lobby | The list of games that wait for an opponent |
| Live game | A game in Redis. It has a short number, the live id |
| Match | The same game for history. It has a UUID, the match id, which never repeats |
| Held bet | A bet taken from the balance while its game runs |
| `balance`, `winningBalance` | Money a player can bet, and money won, which cannot be bet yet |
| Read view | A copy of game data that game-svc writes for core to read |
| Dead stream | Where an event goes after too many failed deliveries |
| Increment | Time a player gets for each move |
