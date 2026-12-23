---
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

By hand for now: run `pnpm turbo run build --filter=frontend` and `pnpm --filter frontend start`, open the lobby with the browser cache disabled, and read the transfer sizes and `content-encoding` in the network tab. Nothing in CI fails when the limit is exceeded.
