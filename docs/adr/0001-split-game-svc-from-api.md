---
question: Why is the game engine its own service?
status: accepted
date: 2026-10-10
levels: [service, deployment]
depends-on: []
supersedes: []
---

# 0001. Split game-svc out of api

Recorded retrospectively on 2026-12-22 from commit `31ac9f4`. Git shows what was decided, not why. Danylo gave the reason on 2026-12-24.

## Context and Problem Statement

One backend held REST, sockets, game history, game rules, clocks and live game state. Should the game engine become its own service?

## Decision Drivers

- Scaling: the game engine must scale separately from REST, sockets and history

## Considered Options

1. Keep one service with internal modules
2. Move the game engine into its own service, game-svc

## Decision Outcome

Chosen: option 2, because game-svc can then get more pods without scaling the rest.

api keeps REST, the Socket.IO gateway, game history and Postgres. game-svc owns the rules, clocks and live game state in Redis.

### Consequences

- Good: each service has its own image, dependencies and rollout, and the game model is private to game-svc. The first version shared one image; this came with `48752f0` (2026-11-14).
- Bad: every game command now crosses the network and can fail halfway.
- Bad: old and new versions of the two services run side by side during a rollout, so their contract must stay compatible.
- Bad: Redis is still shared: api reads the views that game-svc writes.

### Confirmation

`apps/backend/api` and `apps/backend/game-svc` build separate images in `ci.yml`.

## More Information

RFC: [0001](../rfc/0001-where-the-game-engine-lives.md), written after the decision.

Revisit when: TODO.
