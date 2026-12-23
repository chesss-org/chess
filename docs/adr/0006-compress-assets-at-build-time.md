---
status: accepted
date: 2026-12-23
depends-on: []
supersedes: []
---

# 0006. Compress frontend assets at build time

Recorded on 2026-12-23 from [PR 11](https://github.com/chesss-org/chess/pull/11).

## Context and Problem Statement

Neither Fastify nor the gateway compressed responses, so the first load of the lobby was 169.7 KB. Where should compression happen?

## Decision Drivers

- A smaller first load
- No CPU cost per request
- No new component to run

## Considered Options

1. Write brotli and gzip copies during `vite build`, and let Fastify serve them
2. Compress each response in Fastify with `@fastify/compress`
3. Compress at the cluster gateway
4. Put a CDN in front

## Decision Outcome

Chosen: option 1, because the assets change only on a build, so compressing them once is enough.

- Over options 2 and 3, because both spend CPU on requests for the same result.
- Over a CDN, because it is another component to run. It would also cut latency, which this does not.

### Consequences

- Good: the first load drops to 43.0 KB with brotli.
- Good: slow, strong compression is affordable, because it runs once per build.
- Bad: the image carries up to three copies of each text file, and the build takes slightly longer.
- Bad: API responses are still not compressed.

### Confirmation

No automated test. In the browser's network tab, the main JS file must show `content-encoding: br`.

## More Information

Revisit when: players far from the cluster load slowly, or a CDN is added for another reason.
