---
question: Which states can a game, a bet and a payment be in, and what moves them?
---

# State machines

What the code does today. What it must do is in the [domain rules](domain-rules.md), the full flows are in `architecture/views.c4`.

`pnpm docs:check` compares this page with the code: the game states, the methods that change them, the end reasons, the files that move a bet or a payment, and the Stripe events. It cannot check the state an arrow starts from, or the text.

## Game

Stored as `status` in Redis, one snapshot per game. An arrow is a method of `Game` in [game.entity.ts](../apps/backend/game-svc/src/domain/game/entities/game/game.entity.ts).

```mermaid
stateDiagram-v2
  [*] --> lobby: constructor
  lobby --> active: start
  lobby --> cancelled: cancel
  active --> ended: endGame
  active --> ended: endGameByDraw
```

| State | Meaning | Leaves it when |
| --- | --- | --- |
| `lobby` | Waits for a second player, no clock. Listed, unless it is private | Someone joins, or the creator lists or joins another game, leaves the waiting page or closes the last tab. Closing does not cancel a game with an invite link. Redis deletes a private game after 24 hours, a listed one has no time limit |
| `active` | Two players, one clock runs | One of the end reasons below |
| `ended` | Has a result. Redis deletes it 10 minutes after its last change | Never |
| `cancelled` | Never started. Deleted like an ended game | Never |

The methods do not check the current state. Their callers in [game.service.ts](../apps/backend/game-svc/src/game/game.service.ts) do, inside `update`, which runs again when another command changed the game first. So a new caller must check it too.

### End reasons

| Reason | Winner | Moved by |
| --- | --- | --- |
| `mate` | The player who moved | A move |
| `stalemate` | Nobody | A move |
| `draw` | Nobody | Accepting a draw offer |
| `surrender` | The opponent | Resigning |
| `playerLeave` | The opponent | Leaving a running game |
| `timeout` | The opponent | The clock, which checks every second |

Until the clock's next check, a game whose time is over is still `active`. Moves are refused, but resigning, giving time and accepting a draw still work.

### Draw offer

A running game also keeps one flag per side, `draw.w` and `draw.b`.

- An offer sets the flag of its side. A second offer from the same side is refused.
- Rejecting clears both flags. Either player can do it.
- Accepting needs any flag, even the player's own: the gap in [PAY-3](domain-rules.md#payouts).
- A move does not clear the flags, so an old offer can be accepted many moves later.

## Bet

No status is stored. The state follows from the game and from `HeldBet` rows in Postgres, one per player, written by [bets.model.ts](../apps/backend/api/src/bets/bets.model.ts).

```mermaid
stateDiagram-v2
  [*] --> listed: game listed
  listed --> [*]: game cancelled
  listed --> held: join
  held --> listed: join failed
  held --> settled: result saved
  held --> returned: sweep
  returned --> settled: late result
```

| State | `HeldBet` rows | Money |
| --- | --- | --- |
| `listed` | None | Still in the creator's balance, and free to spend |
| `held` | One per player | Out of both balances |
| `settled` | None | Paid out by the result: [PAY-1 and PAY-2](domain-rules.md#payouts) |
| `returned` | None | Back in both balances |

- **Join, join failed**: [join.service.ts](../apps/backend/api/src/gateway/join.service.ts) holds the bets before it asks game-svc to start the game. So a bet can be `held` while its game is still in `lobby`.
- **Result saved**: [game-history.model.ts](../apps/backend/api/src/game-history/game-history.model.ts) removes the rows and pays in one transaction.
- **Sweep**: [stuck-bets.service.ts](../apps/backend/api/src/bets/stuck-bets.service.ts) returns a bet that two sweeps in a row, 60 seconds apart, found without a running game.
- **Late result**: the sweep does not know that a result is still on its way. The result is then applied to balances that already got the bet back: the gap in [BET-5](domain-rules.md#bets).

## Payment

Stripe keeps the state of a top-up. Our database learns only about the last one: a `Payment` row means `credited`.

```mermaid
stateDiagram-v2
  [*] --> open: checkout started
  open --> expired: 24 hours
  open --> processing: slow payment method
  open --> paid: player pays
  processing --> paid: money arrives
  processing --> failed: bank refuses
  paid --> credited: webhook
```

| State | In Stripe | In our database |
| --- | --- | --- |
| `open` | Session waits for the player | Nothing |
| `expired` | Session closed without a payment | Nothing |
| `processing` | Session complete, `payment_status` is `unpaid` | Nothing |
| `failed` | Session complete, `payment_status` stays `unpaid` | Nothing |
| `paid` | `payment_status` is `paid` | Nothing |
| `credited` | Same as `paid` | `Payment` row, balance raised |

- **Checkout started**: [stripe.service.ts](../apps/backend/api/src/infrastructure/stripe/stripe.service.ts) creates the session.
- **Webhook**: on `checkout.session.completed`, [payments.service.ts](../apps/backend/api/src/payments/payments.service.ts) reads the session again and credits it only if it is paid. [user.model.ts](../apps/backend/api/src/user/user.model.ts) writes the row and the balance in one transaction. A repeat changes nothing: [TOP-1](domain-rules.md#top-ups).
- **Stuck in `paid`**: core handles no other event. A slow payment is refused with a 400, and only a [retry by Stripe](https://docs.stripe.com/webhooks#automatic-retries), for up to three days, can credit it later. After that the player has paid and gets nothing. This needs a slow payment method to be turned on in the Stripe dashboard.
