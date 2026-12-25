---
question: Why is a top-up credited from the webhook, once per session?
status: accepted
date: 2026-12-23
levels: [system, application logic, data access layer, schema]
depends-on: []
supersedes: []
---

# 0003. Credit top-ups from the Stripe webhook, once per session

Recorded on 2026-12-23 from [PR 15](https://github.com/chesss-org/chess/pull/15). The PR does not list alternatives; they were added while writing this record.

## Context and Problem Statement

A player pays on Stripe's page, outside our system. Stripe reports the payment with a webhook, which can arrive late, twice, or on two core pods at the same moment. When do we add the money to the balance, and how do we add it exactly once?

## Decision Drivers

- Paid money is credited, and credited once
- The browser cannot be trusted to report a payment
- It must hold with any number of core pods

## Considered Options

Where the credit comes from:

1. The Stripe webhook
2. The success page the player returns to
3. A job that asks Stripe for paid sessions

How a repeat is recognised:

1. A unique `Payment.stripeSessionId`, saved together with the balance
2. A table of processed Stripe event ids
3. A key in Redis

## Decision Outcome

Chosen: the webhook, with a unique session id.

- Over the success page, because a player can close the tab after paying.
- Over a job alone, because the credit would wait for the next run. A job is still a good addition, see below.
- Over event ids, because the session is what the player paid for. Two different events about one session must still credit once.
- Over Redis, because a key there cannot commit together with the balance in Postgres. A crash between the two would lose or repeat the credit.

### How the money moves

1. A signed-in player asks for a checkout session. core creates it at a fixed price and puts the user id in its metadata.
2. The player pays on Stripe.
3. Stripe calls the webhook. core checks the signature, then reads the session from Stripe again and requires `payment_status` to be `paid`.
4. One Postgres transaction adds `amount_total` to `User.balance` and inserts the `Payment` row.
5. If the session id already exists, the transaction rolls back and the webhook answers 200, so Stripe stops sending it.

Amounts are integers in cents.

### When something fails

| Failure | Result |
| --- | --- |
| The same event arrives twice, or on two pods at once | The second insert breaks the unique key. One credit |
| core dies before the commit | Nothing is saved, Stripe gets no 200 and sends it again |
| core dies after the commit, before the 200 | Stripe sends it again, the repeat changes nothing |
| Postgres or the Stripe API is down | The webhook fails, Stripe sends it again |
| Every delivery fails until Stripe gives up, after [up to three days](https://docs.stripe.com/webhooks) | The player paid and is not credited. Nothing detects it |
| The payment is refunded or disputed | The balance keeps the money. Not implemented |

### Consequences

- Good: Postgres enforces the rule, so no lock or leader is needed.
- Good: the `Payment` row and the balance cannot disagree about a top-up.
- Bad: the handler calls Stripe inside the webhook, so a slow Stripe API makes the webhook slow.
- Bad: payment methods that settle later are not properly supported. Their final event, `checkout.session.async_payment_succeeded`, is ignored, so the credit depends on Stripe repeating the first event after the money arrives.
- Bad: payments saved before this change have no session id, so a late repeat of one of those would credit twice.

At scale this path is not a bottleneck: a top-up is one short transaction that touches one user's row.

### Confirmation

`apps/backend/api/test/payments/payments.int-test.ts` sends the same session twice, one after the other and at the same time.

## More Information

RFC: [0003](../rfc/0003-when-to-credit-a-top-up.md), written after the decision.

Next step worth taking: a periodic job that lists paid sessions in Stripe and credits the missing ones. The unique key already makes it safe to run next to the webhook.

Revisit when: refunds, subscriptions or delayed payment methods are added.
