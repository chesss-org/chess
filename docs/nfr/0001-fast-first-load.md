---
question: How small and how fast must the first load of the lobby be?
status: accepted
date: 2026-12-23
category: performance efficiency
---

# NFR-0001: Fast first load

## Requirement

The lobby loads quickly on a first visit, also on a slow phone, so every text asset is sent compressed.

## Acceptance criteria

- With an empty cache, the HTML, JS and CSS of the lobby add up to at most 50 KB (50,000 bytes) as sent to a browser that accepts brotli. API and socket traffic is not counted.
- The largest element of the lobby is painted (Largest Contentful Paint) within 2,500 ms, as the median of 3 Lighthouse runs. Lighthouse simulates a mid-range phone on slow 4G: 150 ms round trip, 1.6 Mbps, a CPU 4 times slower.
- Every HTML, JS and CSS response is compressed when the browser accepts brotli or gzip.

The lobby measured 43.5 KB on 2026-12-23, down from 169.7 KB before [PR 11](https://github.com/chesss-org/chess/pull/11). It measured 47.9 KB on 2027-01-01, with the font, after the sign-in, profile, payment and board views moved to files that load when opened.

The 2,500 ms limit is the "good" threshold of [Core Web Vitals](https://web.dev/articles/lcp). Five CI runs on 2026-12-27 measured 1,259 to 1,880 ms, one Lighthouse run each. The spread comes from the runner, so a tighter limit would fail at random.

## How we check it

The `NFR-0001 Fast first load` job in [CI](../../.github/workflows/ci.yml) opens the lobby of the production build with Lighthouse and fails above a limit in [lighthouserc.yml](../../apps/frontend/lighthouserc.yml). The full report is attached to the run as `lighthouse-report`. To run it locally: `pnpm turbo run build --filter=frontend`, then `pnpm --filter frontend lighthouse`.

- The job counts every file the lobby downloads, with response headers. Today that is HTML, JS, CSS and one font of 3 KB; an image would count too.
- Uncompressed JS or CSS breaks the limit. Compression of the HTML and the gzip fallback are not checked.
- The job runs only the frontend, without core. So the time covers the page and its create-game form, not the list of open games, and it excludes the real distance to the server.
