# chess_frontend

Single-page app for the chess app: Vite + TypeScript + Lit web components + `@preact/signals-core`, served by a small Fastify server. UI components come from `@chess/ui` (Lit, Tailwind 4 tokens). It talks to core over REST (`fetch`) and Socket.IO.

See [MAP.md](MAP.md) for layers, routes, view models and the socket event contract. Workspace-wide rules, the cross-repo contract and shared agents/commands are in [../CLAUDE.md](../CLAUDE.md).

## Purpose and review stance

Educational pet project; the owner studies system design. Criticize solutions with pros, cons and alternatives. Judge UI changes against thousands of concurrent players: reconnect storms, duplicate socket listeners, re-render cost, request fan-out on page load, bundle size.

## Commands

```bash
pnpm --filter frontend dev                   # Fastify :3000 + Vite middleware (HMR) + dev proxy /api, /socket.io -> core (CORE_URL, default http://localhost:9200)
pnpm turbo run build --filter=frontend       # vite build -> dist/
pnpm --filter frontend start                 # Fastify serving dist/ (what the image runs)
pnpm turbo run typecheck --filter=frontend   # tsc (src) + tsc -p server
pnpm turbo run lint --filter=frontend        # eslint (typescript-eslint + prettier + layer rules)
pnpm turbo run test:unit --filter=frontend   # node --test on src/**/*.test.ts (type stripping, no jest/vitest)
```

Env, build time only (`.env.local`, see `.env.example`): `VITE_API_HOST` (default `/api`), `VITE_WS_HOST` (default empty = same origin). The defaults are what every env uses: the gateway routes `/api` and `/socket.io` to core, and in local dev the Fastify server proxies them, so `pnpm dev` needs no `.env.local` and no CORS. Server env (runtime): `PORT` (3000), `HOST` (`0.0.0.0`, `localhost` in dev), `CORE_URL` (dev proxy target only).

## Layers (`src/`)

| Layer | May import | Owns |
| --- | --- | --- |
| `config/` | nothing | the only reader of `import.meta.env`; validates once, frozen object |
| `data/` | `@chess/contract`, `socket.io-client` | the only place with `fetch`, `localStorage`, `io()`: repositories, token/anon stores, `GameSocket` |
| `vm/` | `data` (types), `@chess/contract`, signals | plain TS classes exposing `ReadonlySignal`s and methods; no DOM, no lit, no config; dependencies come through the constructor |
| `view/` | `vm`, `@chess/ui`, lit, signals | Lit components that render and forward events to their VM; router; navigation and `location.href` redirects |
| `main.ts` | everything | composition root: config -> data -> `AppVm` -> `<app-shell>` |

Enforced by ESLint in `eslint.config.mjs`: `eslint-plugin-boundaries` for imports (`boundaries/dependencies`, elements `config`, `data`, `vm`, `view`, `root` = `src/*.ts`; default disallow, last matching policy wins; `vm` may import `data` only with `import type`), `no-restricted-globals` and `no-restricted-syntax` for globals and `import.meta.env`. No exceptions and no `eslint-disable`. `max-classes-per-file: 1`.

## File roles (`src/`)

Every file is `main.ts`, `vite-env.d.ts` or `<kebab-name>.<role>.ts`; a file without a role fails `boundaries/dependencies` (`ROLE_SUFFIXES` in `eslint.config.mjs`).

| Role | Layer | What |
| --- | --- | --- |
| `.config` | `config/` | env parsing (`app.config.ts`) |
| `.transport` | `data/` | wire clients: `Http` (`http.transport.ts`), `GameSocket` (`game-socket.transport.ts`) |
| `.repository` | `data/` | REST resources over `Http` |
| `.store` | `data/` | `localStorage` state |
| `.vm` | `vm/` | view models |
| `.model` | `vm/` | UI-only types and pure logic (`profile.model.ts`, `game/moves.model.ts`) |
| `.view` / `.page` | `view/` | Lit elements; `.page` is a routed page; `base.view.ts` is the `View` base class |
| `.router` | `view/` | `app.router.ts` |
| `.util` | any | stateless helpers |
| `.test` / `.fake` | `vm/` | `node --test` files and test doubles; only tests import them |

## Toolchain facts that bite

- Node >= 24: `server/*.ts` and the unit tests run with Node's type stripping, so the code is `erasableSyntaxOnly` (no enums, no parameter properties, no namespaces) and relative imports carry `.ts` extensions (`allowImportingTsExtensions`). Vite accepts the same imports.
- `@chess/contract` is CommonJS: Vite pre-bundles it (`optimizeDeps.include`); the dev server forces re-optimization on start, and `turbo.json` makes `dev` interruptible so a contract rebuild restarts it.
- Lit without decorators: `static properties` + `declare` fields, defaults set in the constructor (`useDefineForClassFields` would shadow Lit accessors).
- App views render to light DOM (`View` base class in `view/base.view.ts`) so Tailwind utilities apply; `@chess/ui` components use shadow DOM. Utility classes never cross a shadow root: style the host element, slotted content, `::part()` (`[&::part(body)]:p-0`) or the `--chess-radius` / `--chess-row-cursor` custom properties. Cell templates passed to `chess-table` render inside its shadow root, so use `@chess/ui` elements or plain text there.
- `SignalWatcher` (`@lit-labs/preact-signals`) re-renders a view when a signal it read during render changes. Exactly one copy of `@preact/signals-core` must be installed, or views stop reacting.
- Inputs and sliders emit the native `input` event with `host.value` already updated: `@input=${(e) => (this.x = (e.target as ChessInput).value)}`.
- Everything Vite bundles is a devDependency; `dependencies` are only what `server/main.ts` needs in production (`fastify`, `@fastify/static`), so `pnpm deploy --prod` gives a small image. Vite, `@fastify/middie` and `@fastify/http-proxy` are loaded with `import()` only under `--dev`.

## Conventions

- Socket event names (`Game`, `Lobby`, `User`, `Emit`), socket payloads and REST types come from `@chess/contract`; never redefine wire types. UI-only types (`Profile`, `GameRow`, `LobbyGame`, `Selection`) live in `vm/`; the anon-games storage shape lives in `data/anon-games.store.ts`.
- `GameSocket.on()` returns an unsubscribe for exactly that handler; every VM that subscribes has `dispose()`, called by the view that created it (`app-game-page` on disconnect).
- VMs never navigate: they return a result or the next path, the view calls `navigate()`.
- Auth tokens in `localStorage` (`accessToken`, `refreshToken`); anonymous players get `anon-token` and their finished games are kept in `anon-games`. On every token change `SessionVm` reconnects the socket with the new identity.
- Chess piece sprites are CSS classes in `src/view/game/pieces.css`, keyed by figure name without its digit (`pawn`, `R`, `K`, `B`, `Q`, `Kn`) plus side (`w`/`b`).
- Custom elements: `chess-*` from `@chess/ui`, `app-*` for views. One element per file.
- No code comments. Prettier: single quotes, trailing commas.
