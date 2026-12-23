---
status: proposed
date: 2026-12-23
depends-on: []
supersedes: []
---

# 0009. Cache sign-in checks in Redis for 60 seconds

Recorded on 2026-12-23 from [PR 16](https://github.com/chesss-org/chess/pull/16). Becomes accepted when that PR merges.

## Context and Problem Statement

`AuthGuard` read the session from Postgres on every protected request. How do we take that load off Postgres and still let logout work?

## Decision Drivers

- Postgres load should not grow with every REST request
- Logout should take effect at once

## Considered Options

1. Read Postgres on every request
2. Cache the session in Redis for 60 seconds, and delete the entry on logout
3. Trust the JWT alone, with no session lookup

## Decision Outcome

Chosen: option 2.

- Over option 1, because each signed-in device now costs Postgres about one read a minute at most.
- Over option 3, because logout would not work until the token expires. Refresh tokens also carry the same claims as access tokens, so the guard could not tell them apart.

### Consequences

- Good: all core pods share the cache, so logout on one pod counts on all.
- Bad: a session removed in any other way, or one that expires, can stay valid for up to 60 seconds.
- Bad: a request that is reading Postgres while the player logs out can write the session back, so it stays valid for up to 60 seconds.
- Bad: each protected request still costs a Redis read.
- Socket connections do not use the cache. They check Postgres once, on connect.

### Confirmation

`apps/backend/api/test/auth/auth.service.test.ts` and `apps/backend/api/test/token/jwt.guard.test.ts`, as extended in PR 16.

## More Information

Revisit when: we add "log out everywhere", bans or password changes. Each must delete the cached sessions too.
