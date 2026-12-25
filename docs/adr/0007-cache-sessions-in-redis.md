---
question: Why are sign-in checks cached in Redis for 60 seconds?
status: accepted
date: 2026-12-23
levels: [application logic, database, data access layer]
depends-on: []
supersedes: []
---

# 0007. Cache sign-in checks in Redis for 60 seconds

Recorded on 2026-12-23 from [PR 16](https://github.com/chesss-org/chess/pull/16).

## Context and Problem Statement

A JWT stays valid until it expires, but a player can log out before that. So every protected request has to know whether the session still exists. Sessions live in Postgres. Where does the request look?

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
- Over option 3, because logout would not work until the token expires.

### Consequences

- Good: all core pods share the cache, so logout on one pod counts on all.
- Bad: a session removed in any other way, or one that expires, can stay valid for up to 60 seconds.
- Bad: a request that is reading Postgres while the player logs out can write the session back, so it stays valid for up to 60 seconds.
- Bad: each protected request still costs a Redis read.
- Bad: a refresh token carries the same claims as an access token, so the guard accepts it too, as long as the session exists. Option 3 has the same gap.
- Socket connections do not use the cache. They check Postgres once, on connect.

### Confirmation

`apps/backend/api/test/auth/auth.service.test.ts` and `apps/backend/api/test/token/jwt.guard.test.ts`.

## More Information

RFC: [0007](../rfc/0007-where-to-check-a-session.md), written after the decision.

Revisit when: we add "log out everywhere", bans or password changes. Each must delete the cached sessions too.
