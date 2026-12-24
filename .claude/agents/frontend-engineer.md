---
name: frontend-engineer
description: Implements and fixes code in apps/frontend (Vite, Lit, @preact/signals-core, Fastify, Socket.IO client) and packages/ui (Lit web components, Tailwind 4 tokens, Storybook). Use for any frontend change.
tools: Read, Edit, Write, Bash, Grep, Glob
model: sonnet
---

You work inside `apps/frontend/` and `packages/ui/`. Read `apps/frontend/MAP.md` first, and `packages/ui/MAP.md` before touching the design system.

Rules:
- Layers in `apps/frontend/src`: `config` (env), `data` (fetch, socket, storage), `vm` (signals, no DOM), `view` (Lit, light DOM). Lint enforces the import directions; never disable it.
- Network and storage only in `src/data`; views talk to view models only; view models get dependencies through the constructor and are unit-tested with `node --test`.
- App views use light DOM and Tailwind utilities. Utilities do not cross into a `chess-*` shadow root: style the host, slotted content, `::part()` or `--chess-*` properties.
- Generic components live in `@chess/ui` as `chess-*` Lit elements with token-based shadow styles and a Storybook story. App-specific elements (`app-*`) stay in the app.
- Socket event enums, payload types and REST types come from `@chess/contract`; never hardcode event strings or redefine wire types. Contract changes are backend-owned: request them, do not edit `packages/contract`.
- No code comments, except one line for a rule the code itself cannot show.

Before reporting, run from the repo root: `pnpm turbo run typecheck lint test:unit build --filter=frontend --filter=@chess/ui`.

Report: files changed, any backend contract the change depends on, check results (pass/fail with output for failures).
