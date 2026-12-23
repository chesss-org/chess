---
status: accepted
date: 2026-12-23
depends-on: []
supersedes: []
---

# 0004. Credit each Stripe session once with a unique key

Recorded on 2026-12-23 from [PR 15](https://github.com/chesss-org/chess/pull/15). The PR does not list alternatives; options 2 and 3 were added while writing this record.

## Context and Problem Statement

Stripe delivers webhooks at least once, and each delivery used to credit the balance again. How do we make a repeated or simultaneous delivery harmless?

## Decision Drivers

- A top-up must be credited exactly once
- Two core pods can receive the same event at the same moment

## Considered Options

1. Unique `Payment.stripeSessionId`, saved in the same transaction as the balance change
2. A table of processed Stripe event ids
3. A Redis lock or "already seen" key per session

## Decision Outcome

Chosen: option 1. A repeat breaks the unique constraint, the whole transaction rolls back, and the webhook still answers 200.

- Over event ids, because the session is what the player paid for, and it needs no extra table.
- Over Redis, because a key there cannot commit together with the balance in Postgres.

### Consequences

- Good: Postgres enforces the rule, however many pods run.
- Good: a crash before the commit leaves nothing behind, so the next delivery can credit it.
- Bad: it protects only top-ups. Refunds or subscriptions would need their own key.
- Bad: payments saved before this change have no session id, so a late repeat of one of those would still credit twice.

### Confirmation

`apps/backend/api/test/payments/payments.int-test.ts` sends the same session twice, one after the other and at the same time.

## More Information

Revisit when: another Stripe event type starts to move money.
