# @chess/ui

Design system for the chess frontend: Tailwind 4 entry CSS with the design tokens, and generic, app-agnostic Lit web components (`chess-*`), browsable in Storybook. Owned by the frontend team. Consumed by `apps/frontend`.

Source-only package: no library build. Vite in `apps/frontend` compiles it from `src/`.

## Layout

```
src/
├── index.ts               public API ("."): component classes, prop types, icon templates; importing it registers every element
├── define.ts              customElements.define guard (Storybook HMR re-runs modules)
├── styles.css             Tailwind entry ("./styles.css"): tailwindcss, tokens, @source src/, dark variant, base layer
├── theme/tokens.css       @theme static: colors, text sizes, radii, border widths, shadows (HeroUI defaults); dark values under .dark
└── components/<Name>/     <Name>.ts + <Name>.stories.ts
.storybook/                web-components-vite framework, @tailwindcss/vite, dark by default (toolbar toggle)
```

Elements: `chess-button`, `chess-button-group`, `chess-card`, `chess-chip`, `chess-dropdown`, `chess-input`, `chess-loader`, `chess-notification`, `chess-notification-stack`, `chess-slider`, `chess-spinner`, `chess-table`, `chess-user`. Icons are Lit templates: `githubIcon`, `googleIcon`.

## Rules

- Nothing app-specific here: no routing, requests, sockets, view models. Those stay in `apps/frontend`.
- Components use shadow DOM and their own `static styles` built only from token custom properties (`var(--color-primary)`, `var(--radius-medium)`, ...); they inherit through shadow roots. No Tailwind utility classes inside a component template. Consumers style the host, slotted content, `::part(...)` and the documented custom properties (`--chess-radius`, `--chess-row-cursor`).
- Content passed as data and rendered inside a shadow root (`chess-table` cells) gets only that component's styles: pass `chess-*` elements or text.
- Form-like components (`chess-input`, `chess-slider`) set `this.value` from the inner control and let the composed native `input` event reach the host.
- Lit without decorators: `static properties`, `declare` fields, defaults in the constructor. Register with `define('chess-x', ChessX)` at the bottom of the file.
- `"sideEffects": true`: component modules register elements on import; tree-shaking must not drop them.
- `lit` and `tailwindcss` are peer dependencies so the app has exactly one copy of each.
- No visual drift: changing a token or component style changes the app. Check the story and the app.
- Story-only utility classes are excluded from the app CSS (`@source not` in `styles.css`); `.storybook/preview.css` scans stories for Storybook.
- No code comments. Prettier: single quotes, trailing commas.

## Adding a component

1. `src/components/<Name>/<Name>.ts`: a `LitElement` with generic properties, token-based styles, `define('chess-<name>', ...)`.
2. `src/components/<Name>/<Name>.stories.ts` with the main variants (`title: 'Components/<Name>'`, `render` with `html`).
3. Export the class and its prop types from `src/index.ts`.
4. Use `<chess-<name>>` in the app (the app imports `@chess/ui` once in `app.view.ts`).

## Scripts

```bash
pnpm --filter @chess/ui storybook         # dev server on :6006
pnpm --filter @chess/ui build-storybook   # static build to storybook-static/ (turbo task build-storybook, cached; not part of build)
pnpm --filter @chess/ui typecheck
pnpm --filter @chess/ui lint
```
