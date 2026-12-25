---
question: How small must the first load of the lobby be?
status: proposed
date: 2026-12-23
category: performance efficiency
---

# NFR-0001: Fast first load

## Requirement

The lobby loads quickly on a first visit, so every text asset is sent compressed.

## Acceptance criteria

- With an empty cache, the HTML, JS and CSS of the lobby add up to at most 50 KB (50,000 bytes) as sent to a browser that accepts brotli. API and socket traffic is not counted.
- Every HTML, JS and CSS response is compressed when the browser accepts brotli or gzip.

The 50 KB limit is a proposal. The lobby measured 43.5 KB on 2026-12-23, down from 169.7 KB before [PR 11](https://github.com/chesss-org/chess/pull/11).

## How we check it

The `NFR-0001 Fast first load` job in [CI](../../.github/workflows/ci.yml) opens the lobby of the production build with Lighthouse and fails above the limit in [lighthouserc.yml](../../apps/frontend/lighthouserc.yml). The full report is attached to the run as `lighthouse-report`. To run it locally: `pnpm turbo run build --filter=frontend`, then `pnpm --filter frontend lighthouse`.

- The job counts every file the lobby downloads, with response headers. Today that is only HTML, JS and CSS; an image or a font would count too.
- Uncompressed JS or CSS breaks the limit. Compression of the HTML and the gzip fallback are not checked.
