---
question: When do we credit a top-up?
status: accepted
date: 2026-12-24
---

# RFC-0003: When do we credit a top-up?

Written on 2026-12-24, after the decision of 2026-12-23 in [ADR 0003](../adr/0003-credit-stripe-session-once.md). [PR 15](https://github.com/chesss-org/chess/pull/15) lists no alternatives; they were added in the ADR.

## Problem

A player pays on Stripe's page. Stripe tells us by webhook, which can arrive late, twice, or on two core pods at once. What triggers the credit, and what stops a second one?

## Proposal

The webhook triggers the credit. A unique `Payment.stripeSessionId`, saved in the same transaction as the balance, stops a second one.

## Alternatives

| Option | Good | Bad |
| --- | --- | --- |
| Trigger: webhook | Works when the player closes the tab | If every delivery fails, the player is never credited |
| Trigger: success page | The balance is right as soon as the player returns | A closed tab means no credit, and the browser cannot be trusted |
| Trigger: a job that asks Stripe | Finds every paid session in the end | The player waits for the next run |
| Repeat: unique session id | Commits together with the balance | Covers only one credit per session |
| Repeat: table of event ids | Works for every event type | Two events about one session would credit twice |
| Repeat: key in Redis | Fast, no schema change | Cannot commit together with Postgres, so a crash can lose or repeat a credit |

The webhook and the job fit together: the webhook is fast, the job catches what it missed. Only the webhook is built.

## Open questions

- Do we add the job? Without it, nothing detects a paid top-up that was never credited.
- What happens to the balance after a refund or a dispute?
