# Backend architecture

Source of truth for structure and flows: the LikeC4 model in [architecture/](../architecture). Every block between `<!-- likec4 view=… -->` and `<!-- /likec4 -->` is generated; edit the model, then run:

```bash
node architecture/gen-docs.mjs
```

`npx likec4@1.62.0 start architecture` opens the interactive model. Hand-written diagrams (game rules, error mapping) are marked as such.

## 1. System and services

<!-- likec4 view=context -->
```mermaid
---
title: "System context"
---
flowchart TB
  n_player(["Player"])
  n_chess["Chess"]
  n_thirdParty["Third-party services"]
  n_player -->|"uses"| n_chess
  n_chess -->|"redirect to Checkout, exchange code, read email +2"| n_thirdParty
  n_thirdParty -.->|"webhook checkout.session.completed"| n_chess
  classDef c_green fill:#15803d,stroke:#14532d,color:#f0fdf4
  class n_player c_green
  classDef c_primary fill:#3b82f6,stroke:#1d4ed8,color:#eff6ff
  class n_chess c_primary
  classDef c_gray fill:#737373,stroke:#404040,color:#fafafa
  class n_thirdParty c_gray
```
<!-- /likec4 -->

<!-- likec4 view=containers -->
```mermaid
---
title: "Containers"
---
flowchart TB
  n_player(["Player"])
  subgraph n_chess["Chess"]
    n_chess_frontend("frontend<br/><i>Vite, Lit, signals, Fastify :3000</i>")
    n_chess_core["core<br/><i>NestJS, package api, :9200</i>"]
    n_chess_gameSvc["game-svc<br/><i>NestJS gRPC :50051, health :9300</i>"]
    n_chess_postgres[("Postgres<br/><i>Prisma 7, pg adapter</i>")]
    n_chess_redis[("Redis<br/><i>Redis 8, AOF, keys under hash tag {chess}</i>")]
  end
  n_thirdParty["Third-party services"]
  n_chess_frontend -->|"login, refresh, OAuth, signup, profile, games, invoices, rename +2"| n_chess_core
  n_chess_core -->|"game commands"| n_chess_gameSvc
  n_chess_core -->|"find, create, create, rotate, check on every request +5"| n_chess_postgres
  n_chess_core -->|"fetchSockets, cross-pod rooms, read +1"| n_chess_redis
  n_chess_redis -.->|"deliver to local sockets, XREADGROUP group history"| n_chess_core
  n_chess_gameSvc -.->|"snapshot CAS, lobby, active, deadlines +4"| n_chess_redis
  n_player -->|"uses"| n_chess_frontend
  n_chess_frontend -->|"redirect to Checkout"| n_thirdParty
  n_chess_core -->|"exchange code, read email, create Checkout session +1"| n_thirdParty
  n_thirdParty -.->|"webhook checkout.session.completed"| n_chess_core
  classDef c_green fill:#15803d,stroke:#14532d,color:#f0fdf4
  class n_player c_green
  classDef c_primary fill:#3b82f6,stroke:#1d4ed8,color:#eff6ff
  class n_chess_frontend,n_chess_core,n_chess_gameSvc c_primary
  classDef c_amber fill:#b45309,stroke:#78350f,color:#fffbeb
  class n_chess_postgres,n_chess_redis c_amber
  classDef c_gray fill:#737373,stroke:#404040,color:#fafafa
  class n_thirdParty c_gray
```
<!-- /likec4 -->

| Unit | Code | Role | State |
| --- | --- | --- | --- |
| frontend | `apps/frontend` | Vite + Lit SPA, served by Fastify on :3000 | none |
| core (package `api`) | `apps/backend/api` | REST, Socket.IO gateway (`/game`, websocket only), auth, Stripe, game history | Postgres (Prisma), Redis |
| game-svc | `apps/backend/game-svc` | Game engine behind gRPC `chess.game.v1.GameCommands` on :50051, health on :9300 | Redis only |

### Shared packages

<!-- likec4 view=packages -->
```mermaid
---
title: "Apps and shared packages"
---
flowchart TB
  subgraph n_chess["Chess"]
    n_chess_frontend("frontend<br/><i>Vite, Lit, signals, Fastify :3000</i>")
    n_chess_core["core<br/><i>NestJS, package api, :9200</i>"]
    n_chess_gameSvc["game-svc<br/><i>NestJS gRPC :50051, health :9300</i>"]
  end
  subgraph n_libs["Shared packages"]
    n_libs_ui[["@chess/ui"]]
    n_libs_gameProtocol[["@chess/game-protocol"]]
    n_libs_backendKit[["@chess/backend-kit"]]
    n_libs_contract[["@chess/contract"]]
  end
  n_chess_frontend -.->|"types"| n_libs_contract
  n_chess_frontend -.->|"components"| n_libs_ui
  n_chess_core -.->|"types"| n_libs_contract
  n_chess_core -.->|"gRPC client, views, rooms"| n_libs_gameProtocol
  n_chess_core -.->|"logger, otel, redis, health, EventStream"| n_libs_backendKit
  n_chess_gameSvc -.->|"socket events"| n_libs_contract
  n_chess_gameSvc -.->|"gRPC server, views, rooms"| n_libs_gameProtocol
  n_chess_gameSvc -.->|"logger, otel, redis, health"| n_libs_backendKit
  n_libs_gameProtocol -.->|"payload types"| n_libs_contract
  classDef c_primary fill:#3b82f6,stroke:#1d4ed8,color:#eff6ff
  class n_chess_frontend,n_chess_core,n_chess_gameSvc c_primary
  classDef c_slate fill:#64748b,stroke:#334155,color:#f8fafc
  class n_libs_ui,n_libs_gameProtocol,n_libs_backendKit,n_libs_contract c_slate
```
<!-- /likec4 -->

### Third-party services

Stripe, Google OAuth and SendGrid appear as one box, **Third-party services**, in every other view; this view opens it. Each element in the model carries the same facts as metadata (`calledBy`, `config`, `ifDown`).

<!-- likec4 view=thirdPartyServices -->
```mermaid
---
title: "Third-party services"
---
flowchart LR
  n_chess_core_auth["Auth<br/><i>JWT HS256, bcrypt, googleapis</i>"]
  n_chess_frontend("frontend<br/><i>Vite, Lit, signals, Fastify :3000</i>")
  subgraph n_thirdParty["Third-party services"]
    n_thirdParty_stripe["Stripe<br/><i>stripe SDK, HTTPS, signed webhooks</i>"]
    n_thirdParty_google["Google OAuth<br/><i>OAuth 2.0 authorization code, HTTPS</i>"]
    n_thirdParty_sendgrid["SendGrid<br/><i>SendGrid Mail API</i>"]
  end
  n_chess_core_payments["Payments<br/><i>stripe SDK</i>"]
  n_thirdParty_stripe -.->|"webhook checkout.session.completed"| n_chess_core_payments
  n_chess_core_auth -->|"exchange code, read email"| n_thirdParty_google
  n_chess_core_auth -->|"verification mail"| n_thirdParty_sendgrid
  n_chess_core_payments -->|"create Checkout session"| n_thirdParty_stripe
  n_chess_frontend -->|"redirect to Checkout"| n_thirdParty_stripe
  classDef c_sky fill:#0284c7,stroke:#075985,color:#f0f9ff
  class n_chess_core_auth,n_chess_core_payments c_sky
  classDef c_primary fill:#3b82f6,stroke:#1d4ed8,color:#eff6ff
  class n_chess_frontend c_primary
  classDef c_gray fill:#737373,stroke:#404040,color:#fafafa
  class n_thirdParty_stripe,n_thirdParty_google,n_thirdParty_sendgrid c_gray
```
<!-- /likec4 -->

| Service | Used for | Called by | Config (env / Secret keys) | If it is down |
| --- | --- | --- | --- | --- |
| Stripe | Balance top-up: core creates a Checkout session, the player pays on Stripe, the webhook credits the balance | `core.payments`; frontend redirects the player | `STRIPE_KEY`, `STRIPE_SECRET`, `STRIPE_WEBHOOK_SECRET`, `STRIPE_CHECKOUT_SESSION_SUCCESS_URL`, `STRIPE_CHECKOUT_SESSION_CANCEL_URL` | Top-up fails; games and login keep working |
| Google OAuth | Sign-in with Google: consent link, code exchange, email lookup | `core.auth`; the player is redirected to Google for consent | `GOOGLE_CLIENT_ID`, `GOOGLE_SECRET`, `GOOGLE_REDIRECT_URL` | Google sign-in fails; email login keeps working |
| SendGrid | Verification mail on signup. Not implemented: sending is commented out and the API returns the code instead | `core.auth` (disabled) | none | Nothing today; once enabled, signup cannot be confirmed |

The Stripe webhook is not idempotent (see Known defects). Step by step: Google OAuth and Balance top-up in section 5.

### Delivery guarantees between services

The model stores these as relationship metadata; the table is the summary.

| Path | Mechanism | Guarantee | Recovery |
| --- | --- | --- | --- |
| core -> game-svc commands | gRPC unary, retry only on `UNAVAILABLE` | at-most-once, commands not idempotent | caller gets an error |
| game-svc -> browsers | redis-emitter -> Redis pub/sub -> `RedisIoAdapter` on every core pod | at-most-once | client sends `rejoin` |
| game-svc -> core history | Redis Stream `{chess}:events`, written in the same Lua script as the snapshot (outbox) | at-least-once, dead letter after 5 deliveries | idempotent save on unique `Game.matchId` |
| Stripe -> core webhook | HTTPS | at-least-once | **none: a retry credits twice** |

### gRPC error mapping (hand-written)

```mermaid
flowchart LR
  E[HttpException in game-svc] --> F[HttpToGrpcFilter]
  F -- "400 INVALID_ARGUMENT<br/>403 PERMISSION_DENIED<br/>404 NOT_FOUND<br/>409 ABORTED<br/>5xx INTERNAL<br/>+ x-http-error-bin trailer" --> C[GameClient.fromGrpcError]
  C -- "same HttpException" --> G[GameGateway -> socket ack]
  C -- "transport failure" --> U[GameServiceUnavailableError 503]
```

## 2. Components

<!-- likec4 view=frontendComponents -->
```mermaid
---
title: "frontend components"
---
flowchart LR
  n_player(["Player"])
  subgraph n_chess_frontend["frontend"]
    n_chess_frontend_pages["Views and router<br/><i>Lit web components</i>"]
    n_chess_frontend_vms["View models<br/><i>@preact/signals-core</i>"]
    n_chess_frontend_http["REST repositories<br/><i>fetch, Bearer token</i>"]
    n_chess_frontend_gameSocket["GameSocket<br/><i>socket.io-client, websocket only</i>"]
  end
  subgraph n_chess_core["core"]
    n_chess_core_auth["Auth<br/><i>JWT HS256, bcrypt, googleapis</i>"]
    n_chess_core_user["User"]
    n_chess_core_payments["Payments<br/><i>stripe SDK</i>"]
    n_chess_core_gateway["GameGateway<br/><i>Socket.IO namespace /game</i>"]
  end
  n_thirdParty["Third-party services"]
  n_chess_frontend_pages -->|"binds to signals"| n_chess_frontend_vms
  n_chess_frontend_vms -->|"calls"| n_chess_frontend_http
  n_chess_frontend_vms -->|"emits, subscribes"| n_chess_frontend_gameSocket
  n_chess_frontend_http -->|"login, refresh, OAuth, signup"| n_chess_core_auth
  n_chess_frontend_http -->|"profile, games, invoices, rename"| n_chess_core_user
  n_chess_frontend_http -->|"checkout session"| n_chess_core_payments
  n_chess_frontend_gameSocket -->|"create, join, move, chat, draw, rejoin"| n_chess_core_gateway
  n_chess_core_auth -->|"exchange code, read email, verification mail"| n_thirdParty
  n_chess_core_payments -->|"create Checkout session"| n_thirdParty
  n_thirdParty -.->|"webhook checkout.session.completed"| n_chess_core_payments
  n_player -->|"uses"| n_chess_frontend
  n_chess_frontend -->|"redirect to Checkout"| n_thirdParty
  classDef c_green fill:#15803d,stroke:#14532d,color:#f0fdf4
  class n_player c_green
  classDef c_sky fill:#0284c7,stroke:#075985,color:#f0f9ff
  class n_chess_frontend_pages,n_chess_frontend_vms,n_chess_frontend_http,n_chess_frontend_gameSocket,n_chess_core_auth,n_chess_core_user,n_chess_core_payments,n_chess_core_gateway c_sky
  classDef c_gray fill:#737373,stroke:#404040,color:#fafafa
  class n_thirdParty c_gray
```
<!-- /likec4 -->

<!-- likec4 view=coreComponents -->
```mermaid
---
title: "core components"
---
flowchart LR
  n_thirdParty["Third-party services"]
  n_chess_frontend("frontend<br/><i>Vite, Lit, signals, Fastify :3000</i>")
  subgraph n_chess_core["core"]
    n_chess_core_payments["Payments<br/><i>stripe SDK</i>"]
    n_chess_core_gateway["GameGateway<br/><i>Socket.IO namespace /game</i>"]
    n_chess_core_history["Game history"]
    n_chess_core_auth["Auth<br/><i>JWT HS256, bcrypt, googleapis</i>"]
    n_chess_core_gameClient["GameClient<br/><i>gRPC client, round_robin</i>"]
    n_chess_core_gameRead["GameReadModel"]
    n_chess_core_user["User"]
  end
  n_chess_gameSvc["game-svc<br/><i>NestJS gRPC :50051, health :9300</i>"]
  n_thirdParty -.->|"webhook checkout.session.completed"| n_chess_core_payments
  n_chess_frontend -->|"login, refresh, OAuth, signup"| n_chess_core_auth
  n_chess_frontend -->|"profile, games, invoices, rename"| n_chess_core_user
  n_chess_frontend -->|"checkout session"| n_chess_core_payments
  n_chess_frontend -->|"create, join, move, chat, draw, rejoin"| n_chess_core_gateway
  n_chess_core_gateway -->|"checkoutUserSession on connect"| n_chess_core_auth
  n_chess_core_payments -->|"topUpBalance"| n_chess_core_user
  n_chess_core_history -->|"UserCache.invalidate"| n_chess_core_user
  n_chess_core_gateway -->|"game commands"| n_chess_core_gameClient
  n_chess_core_gateway -->|"lobby, active game on connect"| n_chess_core_gameRead
  n_chess_core_auth -->|"exchange code, read email, verification mail"| n_thirdParty
  n_chess_core_payments -->|"create Checkout session"| n_thirdParty
  n_chess_core_gameClient -->|"game commands"| n_chess_gameSvc
  classDef c_gray fill:#737373,stroke:#404040,color:#fafafa
  class n_thirdParty c_gray
  classDef c_primary fill:#3b82f6,stroke:#1d4ed8,color:#eff6ff
  class n_chess_frontend,n_chess_gameSvc c_primary
  classDef c_sky fill:#0284c7,stroke:#075985,color:#f0f9ff
  class n_chess_core_payments,n_chess_core_gateway,n_chess_core_history,n_chess_core_auth,n_chess_core_gameClient,n_chess_core_gameRead,n_chess_core_user c_sky
```
<!-- /likec4 -->

<!-- likec4 view=coreStorage -->
```mermaid
---
title: "core storage access"
---
flowchart LR
  subgraph n_chess_core["core"]
    n_chess_core_user["User"]
    n_chess_core_gateway["GameGateway<br/><i>Socket.IO namespace /game</i>"]
    n_chess_core_gameRead["GameReadModel"]
    n_chess_core_auth["Auth<br/><i>JWT HS256, bcrypt, googleapis</i>"]
    n_chess_core_payments["Payments<br/><i>stripe SDK</i>"]
    n_chess_core_history["Game history"]
  end
  n_chess_redis[("Redis<br/><i>Redis 8, AOF, keys under hash tag {chess}</i>")]
  n_chess_postgres[("Postgres<br/><i>Prisma 7, pg adapter</i>")]
  n_chess_core_user -->|"cache GET responses"| n_chess_redis
  n_chess_core_gateway -->|"fetchSockets, cross-pod rooms"| n_chess_redis
  n_chess_redis -.->|"deliver to local sockets"| n_chess_core_gateway
  n_chess_core_gameRead -->|"read"| n_chess_redis
  n_chess_redis -.->|"XREADGROUP group history"| n_chess_core_history
  n_chess_core_user -->|"profile, rename, balance"| n_chess_postgres
  n_chess_core_gateway -->|"IsBalanceEnough: balance >= bet"| n_chess_postgres
  n_chess_core_history -->|"Serializable tx: Game, UserInGame, settle bet: winner winningBalance += bet, loser balance -= bet"| n_chess_postgres
  n_chess_core_auth -->|"find, create, create, rotate, check on every request"| n_chess_postgres
  n_chess_core_payments -->|"insert with balance increment"| n_chess_postgres
  classDef c_sky fill:#0284c7,stroke:#075985,color:#f0f9ff
  class n_chess_core_user,n_chess_core_gateway,n_chess_core_gameRead,n_chess_core_auth,n_chess_core_payments,n_chess_core_history c_sky
  classDef c_amber fill:#b45309,stroke:#78350f,color:#fffbeb
  class n_chess_redis,n_chess_postgres c_amber
```
<!-- /likec4 -->

<!-- likec4 view=gameSvcComponents -->
```mermaid
---
title: "game-svc components"
---
flowchart TB
  n_chess_core["core<br/><i>NestJS, package api, :9200</i>"]
  subgraph n_chess_gameSvc["game-svc"]
    n_chess_gameSvc_grpc["gRPC transport<br/><i>chess.game.v1.GameCommands</i>"]
    n_chess_gameSvc_clock["GameClock"]
    n_chess_gameSvc_commands["GameCommandHandler"]
    n_chess_gameSvc_service["GameService"]
    n_chess_gameSvc_domain["Game aggregate<br/><i>custom engine</i>"]
    n_chess_gameSvc_repository["GameRepository<br/><i>Lua SAVE_GAME</i>"]
    n_chess_gameSvc_publisher["SocketEventPublisher<br/><i>@socket.io/redis-emitter</i>"]
    n_chess_gameSvc_adapter["GameAdapter"]
    n_chess_gameSvc_projections["Read-model projections"]
  end
  n_chess_redis[("Redis<br/><i>Redis 8, AOF, keys under hash tag {chess}</i>")]
  n_chess_core -->|"game commands"| n_chess_gameSvc_grpc
  n_chess_gameSvc_grpc -->|"dispatch"| n_chess_gameSvc_commands
  n_chess_gameSvc_commands -->|"call"| n_chess_gameSvc_service
  n_chess_gameSvc_service -->|"mutate"| n_chess_gameSvc_domain
  n_chess_gameSvc_service -->|"create, update(CAS)"| n_chess_gameSvc_repository
  n_chess_gameSvc_service -->|"publish events"| n_chess_gameSvc_publisher
  n_chess_gameSvc_service -->|"map to DTOs"| n_chess_gameSvc_adapter
  n_chess_gameSvc_clock -->|"endByTimeout"| n_chess_gameSvc_service
  n_chess_gameSvc_repository -->|"lobbyView inside SAVE_GAME"| n_chess_gameSvc_projections
  n_chess_gameSvc_clock -->|"dueDeadlines"| n_chess_gameSvc_repository
  n_chess_core -->|"fetchSockets, cross-pod rooms, read +1"| n_chess_redis
  n_chess_gameSvc_repository -.->|"snapshot CAS, lobby, active, deadlines +2"| n_chess_redis
  n_chess_gameSvc_publisher -.->|"PUBLISH socket events"| n_chess_redis
  n_chess_gameSvc_clock -->|"acquire, renew"| n_chess_redis
  n_chess_redis -.->|"deliver to local sockets, XREADGROUP group history"| n_chess_core
  classDef c_primary fill:#3b82f6,stroke:#1d4ed8,color:#eff6ff
  class n_chess_core c_primary
  classDef c_sky fill:#0284c7,stroke:#075985,color:#f0f9ff
  class n_chess_gameSvc_grpc,n_chess_gameSvc_clock,n_chess_gameSvc_commands,n_chess_gameSvc_service,n_chess_gameSvc_domain,n_chess_gameSvc_repository,n_chess_gameSvc_publisher,n_chess_gameSvc_adapter,n_chess_gameSvc_projections c_sky
  classDef c_amber fill:#b45309,stroke:#78350f,color:#fffbeb
  class n_chess_redis c_amber
```
<!-- /likec4 -->

## 3. Data

<!-- likec4 view=redisData -->
```mermaid
---
title: "Redis: who reads and writes what"
---
flowchart LR
  n_chess_core["core<br/><i>NestJS, package api, :9200</i>"]
  n_chess_gameSvc["game-svc<br/><i>NestJS gRPC :50051, health :9300</i>"]
  subgraph n_chess_redis["Redis"]
    n_chess_redis_readViews[("read views")]
    n_chess_redis_socketBus[("socket bus<br/><i>pub/sub</i>")]
    n_chess_redis_cache[("HTTP cache<br/><i>Keyv</i>")]
    n_chess_redis_gameState[("game state")]
    n_chess_redis_indexes[("indexes")]
    n_chess_redis_events[("event stream<br/><i>Redis Streams</i>")]
    n_chess_redis_lease[("clock lease")]
  end
  n_chess_core -->|"read"| n_chess_redis_readViews
  n_chess_core -->|"fetchSockets, cross-pod rooms"| n_chess_redis_socketBus
  n_chess_core -->|"cache GET responses"| n_chess_redis_cache
  n_chess_gameSvc -->|"snapshot CAS"| n_chess_redis_gameState
  n_chess_gameSvc -->|"lobby, active, deadlines"| n_chess_redis_indexes
  n_chess_gameSvc -->|"lobby and user views"| n_chess_redis_readViews
  n_chess_gameSvc -.->|"XADD game.v1.ended"| n_chess_redis_events
  n_chess_gameSvc -.->|"PUBLISH socket events"| n_chess_redis_socketBus
  n_chess_gameSvc -->|"acquire, renew"| n_chess_redis_lease
  n_chess_redis_events -.->|"XREADGROUP group history"| n_chess_core
  n_chess_redis_socketBus -.->|"deliver to local sockets"| n_chess_core
  classDef c_primary fill:#3b82f6,stroke:#1d4ed8,color:#eff6ff
  class n_chess_core,n_chess_gameSvc c_primary
  classDef c_amber fill:#b45309,stroke:#78350f,color:#fffbeb
  class n_chess_redis_readViews,n_chess_redis_socketBus,n_chess_redis_cache,n_chess_redis_gameState,n_chess_redis_indexes,n_chess_redis_events,n_chess_redis_lease c_amber
```
<!-- /likec4 -->

All Redis keys share the `{chess}` hash tag, so in Redis Cluster they sit in one slot. That lets one Lua script update snapshot, indexes, views and outbox atomically; the cost is one hot shard.

<!-- likec4 view=postgresData -->
```mermaid
---
title: "Postgres: who reads and writes what"
---
flowchart TB
  n_chess_core["core<br/><i>NestJS, package api, :9200</i>"]
  subgraph n_chess_postgres["Postgres"]
    n_chess_postgres_users[("users")]
    n_chess_postgres_sessions[("sessions")]
    n_chess_postgres_payments[("payments")]
    n_chess_postgres_games[("game history")]
  end
  n_chess_core -->|"find, create, profile, rename, balance +2"| n_chess_postgres_users
  n_chess_core -->|"create, rotate, check on every request"| n_chess_postgres_sessions
  n_chess_core -->|"insert with balance increment"| n_chess_postgres_payments
  n_chess_core -->|"Serializable tx: Game, UserInGame"| n_chess_postgres_games
  classDef c_primary fill:#3b82f6,stroke:#1d4ed8,color:#eff6ff
  class n_chess_core c_primary
  classDef c_amber fill:#b45309,stroke:#78350f,color:#fffbeb
  class n_chess_postgres_users,n_chess_postgres_sessions,n_chess_postgres_payments,n_chess_postgres_games c_amber
```
<!-- /likec4 -->

## 4. Game rules (hand-written)

### Lifecycle

```mermaid
stateDiagram-v2
  [*] --> lobby: create (side w/b/rand, time, timeIncrement, bet)
  lobby --> cancelled: CancelLobby / creator's last socket disconnects / creator creates another game
  lobby --> active: join (opposite side, clock starts)
  active --> ended: mate
  active --> ended: surrender
  active --> ended: leave (playerLeave)
  active --> ended: draw accepted
  active --> ended: timeout (GameClock leader)
  ended --> [*]: snapshot expires after 600 s
  cancelled --> [*]
```

### Move validation (`GameProcess.makeTurn`)

```mermaid
flowchart TD
  A[Move figure to cell] --> B{game active,<br/>player's turn,<br/>time left?}
  B -- no --> X1[409]
  B -- yes --> C{verifyFigureMove}
  C -- illegal --> X2[409 Can't move this figure in cell]
  C -- ok --> D{own king in check<br/>after the move?}
  D -- yes --> X3[409 Still check]
  D -- no --> E[capture if any, updateBoard]
  E --> F[setShah / setMate on opponent]
  F --> G[mover time = remaining + timeIncrement<br/>turnStartedAt = now<br/>append move, switch side]
  G --> H{mate?}
  H -- yes --> I[endGame reason mate]
  H -- no --> J[moved event -> game:board-update]
```

- Custom engine, no chess library. White moves first. Figure ids: `pawn1..8`, `R1/R2`, `K1/K2` (knights), `B1/B2`, `Q`, `Kn` (king).
- Clock: no ticking. The server stores `turnStartedAt`; the client counts down from `{w, b, running, serverNow}`. `deadline = turnStartedAt + remaining` sits in the `deadlines` zset, and the clock leader ends overdue games; the side to move loses.
- `AddTime` gives the opponent `timeIncrement` more.
- Draw only by agreement: `proposeDraw` -> `acceptDraw` or `rejectDraw`.
- Disconnect does not end an active game; the opponent gets `game:opponent-disconnected`. There is no abandon timer.
- Bets: `IsBalanceEnough` checks `balance >= bet` on create and join. Nothing is held; settlement happens when history is saved.
- Not implemented: castling, en passant, promotion, stalemate, threefold repetition, 50-move rule, insufficient material, rating.

## 5. Flows

<!-- likec4 view=socketConnect -->
```mermaid
---
title: "Socket connect"
---
sequenceDiagram
  autonumber
  participant n_chess_frontend_gameSocket as frontend / GameSocket
  participant n_chess_core_gateway as core / GameGateway
  participant n_chess_core_auth as core / Auth
  participant n_chess_postgres_sessions as Postgres / sessions
  participant n_chess_core_gameRead as core / GameReadModel
  participant n_chess_redis_readViews as Redis / read views
  n_chess_frontend_gameSocket->>n_chess_core_gateway: connect /game ?Authorization=<access JWT>
  n_chess_core_gateway->>n_chess_core_auth: checkoutUserSession(id, deviceId)
  Note over n_chess_core_gateway,n_chess_core_auth: Defect: reads payload.userId, user JWT carries id. Invalid or missing token gives an anonymous client with a random id in [0, 100000)
  n_chess_core_auth->>n_chess_postgres_sessions: find session
  n_chess_core_gateway->>n_chess_frontend_gameSocket: user:anon-token (anonymous only)
  n_chess_core_gateway->>n_chess_core_gameRead: userGame(userId)
  n_chess_core_gameRead->>n_chess_redis_readViews: HGET view:user:<id>
  n_chess_core_gateway->>n_chess_frontend_gameSocket: game:pending-one {gameId} (if in a game)
  n_chess_core_gateway->>n_chess_core_gameRead: lobby()
  n_chess_core_gameRead->>n_chess_redis_readViews: HGETALL view:lobby
  n_chess_core_gateway->>n_chess_frontend_gameSocket: lobby:update
```
<!-- /likec4 -->

<!-- likec4 view=rejoin -->
```mermaid
---
title: "Reconnect with rejoin"
---
sequenceDiagram
  autonumber
  participant n_chess_frontend_gameSocket as frontend / GameSocket
  participant n_chess_core_gateway as core / GameGateway
  participant n_chess_core_gameClient as core / GameClient
  participant n_chess_gameSvc_grpc as game-svc / gRPC transport
  participant n_chess_redis_gameState as Redis / game state
  participant n_chess_redis_socketBus as Redis / socket bus
  n_chess_frontend_gameSocket->>n_chess_core_gateway: rejoin
  n_chess_core_gateway->>n_chess_core_gameClient: pendingGame
  n_chess_core_gameClient->>n_chess_gameSvc_grpc: Pending(client)
  n_chess_gameSvc_grpc->>n_chess_redis_gameState: load snapshot
  n_chess_gameSvc_grpc->>n_chess_core_gameClient: PendingGame or 404
  n_chess_core_gateway->>n_chess_frontend_gameSocket: game:init-data (board, side, clock)
  n_chess_core_gateway->>n_chess_redis_socketBus: game:player-reconnected to game:<id>
```
<!-- /likec4 -->

<!-- likec4 view=createGame -->
```mermaid
---
title: "Create a game"
---
sequenceDiagram
  autonumber
  participant n_chess_frontend_gameSocket as frontend / GameSocket
  participant n_chess_core_gateway as core / GameGateway
  participant n_chess_postgres_users as Postgres / users
  participant n_chess_core_gameClient as core / GameClient
  participant n_chess_gameSvc_grpc as game-svc / gRPC transport
  participant n_chess_gameSvc_commands as game-svc / GameCommandHandler
  participant n_chess_gameSvc_service as game-svc / GameService
  participant n_chess_gameSvc_repository as game-svc / GameRepository
  participant n_chess_redis_gameState as Redis / game state
  participant n_chess_gameSvc_publisher as game-svc / SocketEventPublisher
  participant n_chess_redis_socketBus as Redis / socket bus
  n_chess_frontend_gameSocket->>n_chess_core_gateway: create {side, time, timeIncrement, bet}
  n_chess_core_gateway->>n_chess_postgres_users: IsBalanceEnough (bet > 0 needs auth and balance)
  n_chess_core_gateway->>n_chess_core_gameClient: createGame
  n_chess_core_gameClient->>n_chess_gameSvc_grpc: Create, deadline now + 5 s
  n_chess_gameSvc_grpc->>n_chess_gameSvc_commands: handle(create)
  n_chess_gameSvc_commands->>n_chess_gameSvc_service: createGame
  n_chess_gameSvc_service->>n_chess_gameSvc_repository: nextId (INCR game:seq), create
  n_chess_gameSvc_repository->>n_chess_redis_gameState: Lua SAVE_GAME: snapshot, lobby index, views
  n_chess_gameSvc_service->>n_chess_gameSvc_publisher: created
  n_chess_gameSvc_publisher-)n_chess_redis_socketBus: socketsJoin game:<id>, lobby:added to all
  n_chess_gameSvc_grpc->>n_chess_core_gameClient: {id, matchId}
  n_chess_core_gateway->>n_chess_frontend_gameSocket: ack {id}
```
<!-- /likec4 -->

<!-- likec4 view=joinGame -->
```mermaid
---
title: "Join a game"
---
sequenceDiagram
  autonumber
  participant n_chess_frontend_gameSocket as frontend / GameSocket
  participant n_chess_core_gateway as core / GameGateway
  participant n_chess_postgres_users as Postgres / users
  participant n_chess_core_gameClient as core / GameClient
  participant n_chess_gameSvc_grpc as game-svc / gRPC transport
  participant n_chess_gameSvc_service as game-svc / GameService
  participant n_chess_gameSvc_domain as game-svc / Game aggregate
  participant n_chess_gameSvc_repository as game-svc / GameRepository
  participant n_chess_redis_indexes as Redis / indexes
  participant n_chess_gameSvc_publisher as game-svc / SocketEventPublisher
  participant n_chess_redis_socketBus as Redis / socket bus
  n_chess_frontend_gameSocket->>n_chess_core_gateway: join {gameId}
  n_chess_core_gateway->>n_chess_postgres_users: IsBalanceEnough
  n_chess_core_gateway->>n_chess_core_gameClient: joinGame
  n_chess_core_gameClient->>n_chess_gameSvc_grpc: Join
  n_chess_gameSvc_grpc->>n_chess_gameSvc_service: connectToGame
  n_chess_gameSvc_service->>n_chess_gameSvc_domain: addPlayer (opposite side), start (turnStartedAt = now)
  Note over n_chess_gameSvc_service,n_chess_gameSvc_domain: 404 if not in lobby, 409 if already a player
  n_chess_gameSvc_service->>n_chess_gameSvc_repository: update (CAS)
  n_chess_gameSvc_repository->>n_chess_redis_indexes: lobby -> active, add deadline
  n_chess_gameSvc_service->>n_chess_gameSvc_publisher: started
  n_chess_gameSvc_publisher-)n_chess_redis_socketBus: game:init-data per player, lobby:removed to all
  n_chess_redis_socketBus-)n_chess_core_gateway: deliver
  n_chess_core_gateway->>n_chess_frontend_gameSocket: game:init-data
```
<!-- /likec4 -->

<!-- likec4 view=makeMove -->
```mermaid
---
title: "Make a move"
---
sequenceDiagram
  autonumber
  participant n_chess_frontend_gameSocket as frontend / GameSocket
  participant n_chess_core_gateway as core / GameGateway
  participant n_chess_core_gameClient as core / GameClient
  participant n_chess_gameSvc_grpc as game-svc / gRPC transport
  participant n_chess_gameSvc_commands as game-svc / GameCommandHandler
  participant n_chess_gameSvc_service as game-svc / GameService
  participant n_chess_gameSvc_domain as game-svc / Game aggregate
  participant n_chess_gameSvc_repository as game-svc / GameRepository
  participant n_chess_redis_gameState as Redis / game state
  participant n_chess_redis_indexes as Redis / indexes
  participant n_chess_gameSvc_publisher as game-svc / SocketEventPublisher
  participant n_chess_redis_socketBus as Redis / socket bus
  n_chess_frontend_gameSocket->>n_chess_core_gateway: move {gameId, figure, cell}
  n_chess_core_gateway->>n_chess_core_gameClient: move
  n_chess_core_gameClient->>n_chess_gameSvc_grpc: Move
  n_chess_gameSvc_grpc->>n_chess_gameSvc_commands: requirePlayer (403 otherwise)
  n_chess_gameSvc_commands->>n_chess_gameSvc_service: makeTurn
  n_chess_gameSvc_service->>n_chess_gameSvc_domain: Game.makeTurn -> GameProcess.makeTurn
  Note over n_chess_gameSvc_service,n_chess_gameSvc_domain: 409 if not active, not your turn, time over, illegal move or own king stays in check
  n_chess_gameSvc_service->>n_chess_gameSvc_repository: update (CAS on version, up to 10 attempts)
  n_chess_gameSvc_repository->>n_chess_redis_gameState: snapshot, version + 1
  n_chess_gameSvc_repository->>n_chess_redis_indexes: move deadline
  n_chess_gameSvc_service->>n_chess_gameSvc_publisher: moved
  n_chess_gameSvc_publisher-)n_chess_redis_socketBus: game:board-update to game:<id>
  n_chess_redis_socketBus-)n_chess_core_gateway: deliver on every core pod
  n_chess_core_gateway->>n_chess_frontend_gameSocket: game:board-update {effect, update, clock}
```
<!-- /likec4 -->

<!-- likec4 view=clockTimeout -->
```mermaid
---
title: "Timeout by the clock leader"
---
sequenceDiagram
  autonumber
  participant n_chess_gameSvc_clock as game-svc / GameClock
  participant n_chess_redis_lease as Redis / clock lease
  participant n_chess_gameSvc_repository as game-svc / GameRepository
  participant n_chess_redis_indexes as Redis / indexes
  participant n_chess_gameSvc_service as game-svc / GameService
  participant n_chess_gameSvc_domain as game-svc / Game aggregate
  participant n_chess_gameSvc_publisher as game-svc / SocketEventPublisher
  participant n_chess_redis_socketBus as Redis / socket bus
  n_chess_gameSvc_clock->>n_chess_redis_lease: SET NX PX 3000 or renew
  n_chess_gameSvc_clock->>n_chess_gameSvc_repository: dueDeadlines(now), limit 100
  n_chess_gameSvc_repository->>n_chess_redis_indexes: ZRANGEBYSCORE deadlines
  n_chess_gameSvc_clock->>n_chess_gameSvc_service: endByTimeout(id)
  n_chess_gameSvc_service->>n_chess_gameSvc_domain: isTimeOver ? endByTimeout
  Note over n_chess_gameSvc_service,n_chess_gameSvc_domain: The side to move loses
  n_chess_gameSvc_service->>n_chess_gameSvc_repository: update (CAS), status ended
  n_chess_gameSvc_service->>n_chess_gameSvc_publisher: ended(timeout)
  n_chess_gameSvc_publisher-)n_chess_redis_socketBus: game:end to each user:<id>
```
<!-- /likec4 -->

<!-- likec4 view=gameEnd -->
```mermaid
---
title: "Game end and history"
---
sequenceDiagram
  autonumber
  participant n_chess_gameSvc_service as game-svc / GameService
  participant n_chess_gameSvc_repository as game-svc / GameRepository
  participant n_chess_redis_indexes as Redis / indexes
  participant n_chess_redis_readViews as Redis / read views
  participant n_chess_redis_gameState as Redis / game state
  participant n_chess_redis_events as Redis / event stream
  participant n_chess_gameSvc_publisher as game-svc / SocketEventPublisher
  participant n_chess_redis_socketBus as Redis / socket bus
  participant n_chess_core_history as core / Game history
  participant n_chess_postgres_games as Postgres / game history
  participant n_chess_postgres_users as Postgres / users
  participant n_chess_core_user as core / User
  n_chess_gameSvc_service->>n_chess_gameSvc_repository: update: status ended
  n_chess_gameSvc_repository->>n_chess_redis_indexes: remove active and deadline
  n_chess_gameSvc_repository->>n_chess_redis_readViews: delete user views
  n_chess_gameSvc_repository->>n_chess_redis_gameState: EXPIRE 600 s
  n_chess_gameSvc_repository-)n_chess_redis_events: XADD game.v1.ended (same Lua script)
  n_chess_gameSvc_service->>n_chess_gameSvc_publisher: ended
  n_chess_gameSvc_publisher-)n_chess_redis_socketBus: game:end (not on mate)
  n_chess_redis_events-)n_chess_core_history: XREADGROUP group history
  n_chess_core_history->>n_chess_postgres_games: Serializable tx: Game, UserInGame
  Note over n_chess_core_history,n_chess_postgres_games: Skipped when a player is anonymous. P2002 on matchId means duplicate
  n_chess_core_history->>n_chess_postgres_users: settle bet
  n_chess_core_history->>n_chess_core_user: UserCache.invalidate(both players)
  n_chess_core_history->>n_chess_redis_events: XACK
```
<!-- /likec4 -->

<!-- likec4 view=login -->
```mermaid
---
title: "Login and token refresh"
---
sequenceDiagram
  autonumber
  participant n_chess_frontend_http as frontend / REST repositories
  participant n_chess_core_auth as core / Auth
  participant n_chess_postgres_users as Postgres / users
  participant n_chess_postgres_sessions as Postgres / sessions
  n_chess_frontend_http->>n_chess_core_auth: POST /auth/login/email or /name
  n_chess_core_auth->>n_chess_postgres_users: find user, bcrypt compare
  n_chess_core_auth->>n_chess_postgres_sessions: create session (user, deviceId, refresh)
  n_chess_core_auth->>n_chess_frontend_http: access + refresh (HS256, payload id + deviceId)
  n_chess_frontend_http->>n_chess_core_auth: PUT /auth/use-refresh
  n_chess_core_auth->>n_chess_postgres_sessions: find by refresh, delete, create new
  n_chess_core_auth->>n_chess_frontend_http: new pair
```
<!-- /likec4 -->

<!-- likec4 view=googleOAuth -->
```mermaid
---
title: "Google OAuth"
---
sequenceDiagram
  autonumber
  participant n_chess_frontend_http as frontend / REST repositories
  participant n_chess_core_auth as core / Auth
  participant n_player as Player
  participant n_thirdParty_google as Google OAuth
  participant n_chess_postgres_users as Postgres / users
  participant n_chess_postgres_sessions as Postgres / sessions
  n_chess_frontend_http->>n_chess_core_auth: GET /auth/google/oauth/link
  n_player->>n_thirdParty_google: consent
  n_chess_frontend_http->>n_chess_core_auth: POST /auth/google/oauth {code}
  n_chess_core_auth->>n_thirdParty_google: exchange code, read email
  n_chess_core_auth->>n_chess_postgres_users: find by email
  n_chess_core_auth->>n_chess_postgres_sessions: new user: pre-confirmed Confirmation. Existing: session google-<id>
  n_chess_core_auth->>n_chess_frontend_http: user:created (then POST /user/signup) or user:authorized + tokens
```
<!-- /likec4 -->

<!-- likec4 view=topUp -->
```mermaid
---
title: "Balance top-up with Stripe"
---
sequenceDiagram
  autonumber
  participant n_chess_frontend_http as frontend / REST repositories
  participant n_chess_core_payments as core / Payments
  participant n_thirdParty_stripe as Stripe
  participant n_player as Player
  participant n_chess_postgres_payments as Postgres / payments
  participant n_chess_core_user as core / User
  n_chess_frontend_http->>n_chess_core_payments: GET /payments/checkout-session
  n_chess_core_payments->>n_thirdParty_stripe: create Checkout session (fixed price, metadata.clientId)
  n_chess_core_payments->>n_chess_frontend_http: {url}
  n_player->>n_thirdParty_stripe: pay
  n_thirdParty_stripe-)n_chess_core_payments: webhook checkout.session.completed
  Note over n_thirdParty_stripe,n_chess_core_payments: Defect: no dedupe on event or session id, a retry credits twice
  n_chess_core_payments->>n_thirdParty_stripe: retrieve session, payment_status paid
  n_chess_core_payments->>n_chess_postgres_payments: tx: balance += amount_total, Payment row
  n_chess_core_payments->>n_chess_core_user: UserCache.invalidate
```
<!-- /likec4 -->

## 6. Known defects

Tagged `#defect` in the model.

| Where | Problem | Effect | Fix direction |
| --- | --- | --- | --- |
| `ConnectionPatchProvider.withToken` | reads `payload.userId`, user JWT carries `id` | logged-in sockets may be treated as anonymous | read `id`, add a test |
| anonymous ids | random 0..100000 share the space with real user ids | an anonymous client can land in a real user's `user:<id>` room | separate namespace, e.g. `anon:<uuid>` |
| Stripe webhook | no dedupe on event or session id | a retried webhook credits twice | unique `Payment.sessionId`, treat P2002 as success |
| settlement | winner gains `winningBalance`, loser loses `balance`, no escrow | the loser can spend the bet mid-game, balance can go negative | hold the bet at start, settle from the hold |
| `AuthGuard` | DB lookup per request, 400 instead of 401 | Postgres load grows with traffic, clients can't tell expiry from a bad request | cache the session, return 401 |
| game end | no abandon timer | a disconnected player blocks the opponent until the clock runs out | grace timeout if needed |
