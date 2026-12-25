---
question: Where do we check a session?
status: accepted
date: 2026-12-24
---

# RFC-0007: Where do we check a session?

Written on 2026-12-24, after the decision of 2026-12-23 in [ADR 0007](../adr/0007-cache-sessions-in-redis.md). [PR 16](https://github.com/chesss-org/chess/pull/16) compared the cache with the JWT alone.

## Problem

A JWT stays valid until it expires, but a player can log out before that. So each protected request must know if the session still exists. Reading Postgres each time makes its load grow with every request.

## Proposal

Option 2: cache the session in Redis for 60 seconds, and delete the entry on logout.

## Alternatives

| Option | Good | Bad |
| --- | --- | --- |
| 1. Postgres on every request | Always right | One read per request |
| 2. Redis cache for 60 seconds | At most about one Postgres read per device per minute. Logout works on all pods | A session removed in another way stays valid for up to 60 seconds. One Redis read per request |
| 3. JWT alone | No lookup at all | Logout has no effect until the token expires |

A variant of option 3 is a very short access token, so a logout takes effect within minutes. It needs refresh tokens that differ from access tokens, which they do not today.

## Open questions

- Is a gap of up to 60 seconds acceptable for a ban or "log out everywhere"? Neither exists yet.
- Should refresh and access tokens carry different claims?
