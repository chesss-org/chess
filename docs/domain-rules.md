---
question: What must always be true for bets, payouts, top-ups, clocks and reconnects?
---

# Domain rules

Each rule names the tests that protect it. `Gap:` marks where the code breaks the rule or no test covers it. The reasons are in the decision records: [0003](adr/0003-credit-stripe-session-once.md) for top-ups, [0004](adr/0004-hold-bets-at-game-start.md) and [0005](adr/0005-return-stuck-bets-with-a-sweep.md) for bets.

## Bets

- **BET-1** Only a signed-in player whose balance covers the bet can list or join a game with a bet.
  - Test: [listing](../apps/backend/api/test/gateway/checkBalanceForBet.guard.test.ts) `should deny access if the client is not authorized`, `should deny access if the client has insufficient balance`
  - Test: [joining](../apps/backend/api/test/gateway/bets.int-test.ts) `should refuse an anonymous player in a game with a bet`, `should refuse a player whose balance is below the bet`
- **BET-2** When a game starts, the bet leaves both balances, or neither.
  - Test: [bets](../apps/backend/api/test/gateway/bets.int-test.ts) `should hold both bets during the game and pay the winner`, `should refuse the join when the creator has spent the bet`
- **BET-3** If the game does not start, both bets go back.
  - Test: [bets](../apps/backend/api/test/gateway/bets.int-test.ts) `should return both bets when the game service refuses the join`
- **BET-4** Bets stay held while their game runs. If the game is lost, they go back once.
  - Test: [bets](../apps/backend/api/test/gateway/bets.int-test.ts) `should keep the bets of a running game`, `should keep the bets held when the join timed out but the game started`, `should return the bets of a lost game on the second sweep`
  - Gap: if a join times out and the game starts just after core looked, the bets go back while the game runs.
- **BET-5** A bet never makes a balance negative.
  - Test: [bets](../apps/backend/api/test/gateway/bets.int-test.ts) `should not let one balance cover two games and go negative`
  - Gap: if bets went back before the result is settled, the loser is charged even if the money is already spent. No test covers it.

## Invites and rematches

- **INV-1** A private game is never listed. Only someone with its link can join it, and only while its creator is online.
  - Test: [storage](../apps/backend/game-svc/test/game/game.repository.int-test.ts) `should keep a private game out of the lists and drop its link when it starts`
  - Test: [joining](../apps/backend/api/test/gateway/invite.int-test.ts) `should join right after the connection, without waiting for anything else`
- **INV-2** A private game and a rematch have no bet.
  - Test: [game service](../apps/backend/game-svc/test/game/game.service.test.ts) `should refuse a bet`, `should offer a game first and start it when the opponent agrees`
- **INV-3** A rematch needs both players, and the sides swap.
  - Test: [game service](../apps/backend/game-svc/test/game/game.service.test.ts) `should offer a game first and start it when the opponent agrees`, `should not accept an offer that was taken back`
- **INV-4** A game that waits is cancelled when its creator leaves the waiting page.
  - Test: [game page](../apps/frontend/src/vm/game/game.vm.test.ts) `cancels the game when its creator stops waiting`, `offers a rematch, and takes it back when the player leaves`

## Payouts

- **PAY-1** The winner gets their own bet back in `balance` and the opponent's bet in `winningBalance`. The loser loses exactly the bet.
  - Test: [bets](../apps/backend/api/test/gateway/bets.int-test.ts) `should hold both bets during the game and pay the winner`
- **PAY-2** After a draw both players get their bets back.
  - Test: [bets](../apps/backend/api/test/gateway/bets.int-test.ts) `should return both bets after a draw`
- **PAY-3** A draw by agreement needs both players.
  - Test: [game service](../apps/backend/game-svc/test/game/game.service.test.ts) `acceptDraw without a proposal should conflict`
  - Gap: a player can accept their own offer, so a losing player can force a draw and get the bet back.
- **PAY-4** A game ends once and pays once, even if both players end it together or the event is delivered twice.
  - Test: [game end](../apps/backend/game-svc/test/game/game.repository.int-test.ts) `should end a game exactly once under concurrent surrenders`
  - Test: [settlement](../apps/backend/api/test/game-history/game-history.model.int-test.ts) `should report a redelivered match as duplicate and not charge twice`
- **PAY-5** Every finished game with a bet is settled. The end of the game and its event are saved together.
  - Test: [game end](../apps/backend/game-svc/test/game/game.repository.int-test.ts) `should write game.ended to the event stream atomically when a game ends, and clean indexes`
  - Test: [retries](../packages/backend-kit/test/messaging/event-stream.int-test.ts) `should recover after one failure without dead-lettering`
  - Gap: an event that keeps failing goes to the dead stream, and the winner is not paid until someone replays it.

## Top-ups

- **TOP-1** A Stripe session is credited once.
  - Test: [webhook](../apps/backend/api/test/payments/payments.int-test.ts) `should credit a session once when Stripe repeats the webhook`, `should credit a session once when two webhooks arrive together`
- **TOP-2** Only a paid session is credited, and only when Stripe's signature is valid.
  - Test: [payments service](../apps/backend/api/test/payments/payments.service.test.ts) `Incompleted payment error`, `construct event from webhook is failed`

## Rating

- **RAT-1** A game changes ratings only if both players are signed in and both have moved. The winner gains exactly what the loser loses.
  - Test: [rating](../apps/backend/api/test/game-history/rating.model.test.ts) `should not rate a game that ended before both sides moved`
  - Test: [history](../apps/backend/api/test/game-history/game-history.model.int-test.ts) `should not rate a game without moves`
- **RAT-2** A game is rated once, even if its event is delivered twice.
  - Test: [history](../apps/backend/api/test/game-history/game-history.model.int-test.ts) `should rate a played game once and remember the change`
- **RAT-3** The leaderboard shows only players with a rated game.
  - Test: [leaderboard](../apps/backend/api/test/leaderboard/leaderboard.model.int-test.ts) `should list rated players from the best, without newcomers`

Gap: nothing stops a player from winning against their own second account.

## Clocks

- **CLK-1** Only the clock of the player to move runs.
  - Test: [game](../apps/backend/game-svc/test/game-entity/game.entity.test.ts) `should run only the active player clock`
- **CLK-2** A move costs the time spent on it and adds the increment. A refused move changes no clock.
  - Test: [game](../apps/backend/game-svc/test/game-entity/game.entity.test.ts) `should charge the mover, add increment and switch the clock`, `should not touch clocks when the move is illegal`
- **CLK-3** The server decides when time is over, and refuses a later move.
  - Test: [game](../apps/backend/game-svc/test/game-entity/game.entity.test.ts) `should reject a move after the flag fell`
- **CLK-4** When time is over, the player to move loses, even if nobody is connected. One game-svc pod at a time checks this, and another takes over if it stops.
  - Test: [clock](../apps/backend/game-svc/test/game/game.clock.int-test.ts) `should end games whose deadline passed and write the outbox once`, `should elect exactly one leader`, `should take over when the leader stops renewing`
- **CLK-5** Giving time only ever adds to the opponent's clock.
  - Test: [game service](../apps/backend/game-svc/test/game/game.service.test.ts) `addTimeToAnotherPlayer should add increment to the opponent`
  - Gap: the server accepts a negative increment when a game is listed. "Give time" then takes time from the opponent.

## Reconnects

- **REC-1** Losing the connection does not end a running game. The opponent is told, and the clock keeps running.
  - Test: [gateway](../apps/backend/api/test/gateway/game.gateway.test.ts) `should warn the opponent of an active game without sending a command`
- **REC-2** A listed game is cancelled when its creator's last tab closes, but not when a core pod shuts down. A game with an invite link stays, for up to 24 hours.
  - Test: [gateway](../apps/backend/api/test/gateway/game.gateway.test.ts) `should cancel the lobby game when the last socket leaves`, `should keep games when the user has another tab open`, `should not touch games while the pod shuts down`
  - Test: [invite](../apps/backend/api/test/gateway/game.gateway.test.ts) `should send the invite link again to a returning creator, and keep the game when they leave`
- **REC-3** A returning player, signed in or anonymous, finds every running game of theirs with its board, side and clock.
  - Test: [gateway](../apps/backend/api/test/gateway/game.gateway.test.ts) `should send an anonymous token and the active game without a command`
  - Test: [game state](../apps/backend/contract-tests/test/grpc.int-test.ts) `should carry the pending game with init data, and null without one`
  - Test: [anonymous id](../apps/backend/api/test/gateway/connection.provider.test.ts) `keeps the id of a returning anonymous player`
  - Test: [connection](../apps/backend/api/test/gateway/connection.int-test.ts) `anonymous connection without temp token - return pending game`
  - Test: [several games](../apps/backend/contract-tests/test/grpc.int-test.ts) `should resume the asked game, only for its players and only while it runs`
- **REC-4** An anonymous player never gets the id of a real user.
  - Test: [anonymous id](../apps/backend/api/test/gateway/connection.provider.test.ts) `replaces an old anonymous id that may belong to a real user`
- **REC-5** A player can be in several running games at once, and can start another while fewer than 5 run. Tournament games do not count.
  - Test: [game service](../apps/backend/game-svc/test/game/game.service.test.ts) `should let a player create and play a second game`, `should limit how many games a player can run`
  - Test: [game state](../apps/backend/game-svc/test/game/game.repository.int-test.ts) `should keep the other game of a player when one ends`
  - Gap: two requests at the same moment can exceed the limit by one.

## Tournaments

- **TRN-1** Only signed-in players who joined and have the tournament page open are paired.
  - Test: [tournaments](../apps/backend/api/test/tournaments/tournaments.int-test.ts) `should pair only players who joined and have the page open`, `should take tournament:wait from a signed-in player`
- **TRN-2** A player has at most one running game in a tournament.
  - Test: [tournaments](../apps/backend/api/test/tournaments/tournaments.int-test.ts) `should pair waiting players, each into one game`, `should claim both players or neither`
  - Test: [game service](../apps/backend/game-svc/test/game/game.service.test.ts) `should not start the same game twice`
- **TRN-3** A game gives its points once: 2 for a win, 1 for a draw.
  - Test: [tournaments](../apps/backend/api/test/tournaments/tournaments.int-test.ts) `should score a win and a draw once, and then pair the players again`
  - Gap: a result that arrives after the player was freed gives no points.
- **TRN-4** A player whose game is lost can play again.
  - Test: [tournaments](../apps/backend/api/test/tournaments/tournaments.int-test.ts) `should free players whose game is gone on the second sweep only`
