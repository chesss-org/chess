# Frontend map

Vite SPA, Lit + signals, served by Fastify. Every page is client-rendered: `index.html` loads `src/main.ts`, which wires the layers and hands `AppVm` to `<app-shell>`. Backend: `config.apiHost` (REST, default `/api`) and `config.wsHost` (Socket.IO namespace `/game`, default same origin).

## Runtime topology

```
browser ── /api/*, /socket.io ──> gateway (k8s) ──> core           (frontend pods never see API or socket traffic)
        └─ everything else ─────> gateway ──> frontend (Fastify: dist/, SPA fallback)

local dev: browser ──> Fastify :3000 ── /api/* (prefix stripped), /socket.io (ws) ──> core :9200
                                    └─ rest ──> Vite middleware (HMR on :24678)
```

## Composition (`src/main.ts`)

```
config ──> Http ──> AuthRepository, UserRepository, PaymentsRepository
           TokenStore, AnonGamesStore, GameSocket(wsHost)
AppVm
├─ NotificationsVm     toasts, auto-dismiss after 3 s
├─ SessionVm           profile (load + refresh retry), socket identity and status, signIn/signOut
├─ LobbyVm             lobby list, pending game, create, leave
├─ AuthVm              login, Google OAuth, signup steps -> SessionVm.signIn
├─ ProfileVm           rename, Stripe checkout URL
└─ game() -> GameVm    one per /game visit, disposed on leave
   ├─ BoardVm          board, selection + move hints (moves.model.ts), strikes, shah/mate
   ├─ ClockVm          anchor + projection at 10 Hz, mm:ss computed (repaints at most 1/s)
   └─ ChatVm
```

## Views and routes (`src/view/`)

`app-shell` (`app.view.ts`) shows `chess-loader` until the session is ready, a "Connection lost" + Retry screen when the socket fails, else notifications, `app-navbar` and the page for `router.route`.

| Route | Element | What it does |
| --- | --- | --- |
| `/` | `app-lobby-page` -> `app-game-list`, `app-create-game` | lobby table (click to join), time/increment/bet sliders, W/B/Rand |
| `/game?action=join\|rejoin&id=` | `app-game-page` -> `app-chat`, `app-board`, `app-side-panel` (`app-timers`) | emits `join`/`rejoin`, waits for `game:init-data` |
| `/authorization` | `app-login-page` | login by email or name, Google OAuth button |
| `/authorization/google?code=` | `app-google-callback-page` | OAuth callback -> login or complete signup |
| `/authorization/signup` | `app-signup-page` | request verification code |
| `/authorization/signup/confirm-code?email=&code=` | `app-confirm-code-page` | submit code |
| `/authorization/signup/complete-signup?email=` | `app-complete-signup-page` | choose name + password -> tokens |
| `/authorization/signup/mail-sent` | inline | placeholder |
| `/user` | `app-profile-page` -> `app-balance`, `app-change-name`, `app-games-table`, `app-invoices` | profile, W/L/D, balance + Stripe top-up, rename, games, invoices, logout |
| `/user/payment?success=` | `app-payment-page` | Stripe redirect target |

`app.router.ts` is a History API router: a `route` signal, `navigate()`, and a document click handler that turns same-origin `<a>` clicks (also inside shadow roots, via `composedPath`) into `pushState`. `/game` and `/authorization/google` are `keyed` on the query, so a new query mounts a fresh page and VM.

## Directory guide

```
index.html               <html class="dark">, <app-shell>, styles + main entry
vite.config.ts           @tailwindcss/vite, optimizeDeps @chess/contract
server/main.ts           Fastify: dist/ + immutable /assets cache + SPA fallback; --dev: Vite middleware + http-proxy
server/config.ts         PORT, HOST, CORE_URL, --dev
public/login.svg         login page illustration
src/main.ts              composition root
src/styles.css           @import @chess/ui/styles.css + pieces.css, @source for src/
src/config/app.config.ts VITE_API_HOST, VITE_WS_HOST
src/data/                http.transport.ts (Failable<T>), *.repository.ts, token.store.ts, anon-games.store.ts, game-socket.transport.ts, device.util.ts
src/vm/                  *.vm.ts (app, session, auth, lobby, notifications, profile), profile.model.ts, format.util.ts, game/*, *.test.ts, game-channel.fake.ts (tests)
src/view/                base.view.ts, app.router.ts, app/navbar/pending-game, lobby/, game/, auth/, profile/, payment/
```

## REST calls (`src/data/`)

| Method | Backend |
| --- | --- |
| `AuthRepository.login` | `POST /auth/login/{email\|name}` (picks by regex) |
| `AuthRepository.logout` | `DELETE /auth/logout` |
| `AuthRepository.refresh` | `PUT /auth/use-refresh` |
| `AuthRepository.sendVerificationMail` | `POST /auth/send-verification-mail` |
| `AuthRepository.verifyEmail` | `PATCH /auth/verify-email` |
| `AuthRepository.googleLink` / `googleLogin` | `GET /auth/google/oauth/link`, `POST /auth/google/oauth` |
| `UserRepository.profile` / `games` / `invoices` | `GET /user`, `GET /user/games`, `GET /user/payment/history` (`SessionVm` refreshes tokens once on failure) |
| `UserRepository.signup` | `POST /user/signup` |
| `UserRepository.rename` | `PATCH /user` |
| `PaymentsRepository.checkout` | `GET /payments/checkout-session` |

## Socket contract

Enums, payload types and the `ServerToClientEvents`/`ClientToServerEvents` maps live in `@chess/contract` (`packages/contract/src/socket`); `GameChannel` in `data/game-socket.transport.ts` is typed with them. `Emit` = client -> server (`create`, `join`, `rejoin`, `move`, `chat-message`, `add_time`, `surrender`, `draw_propose`, `draw_reject`, `draw_accept`, `leave`), always `volatile`. `Game`/`Lobby`/`User` = server -> client. Connection: `io(wsHost + '/game', { transports: ['websocket'], query: { Authorization: <access | anon-token> } })`, reconnection 5 attempts.

Figure ids come from the backend: `K1/K2` are **knights** and `Kn` is the **king**.

## Client storage

`localStorage`: `accessToken`, `refreshToken`, `anon-token` (anonymous socket identity), `anon-games` (finished games of an anonymous player, used for W/L/D).
