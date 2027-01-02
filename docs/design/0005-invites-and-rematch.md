---
question: How does a player invite a friend by link, and play the same opponent again?
status: draft
date: 2027-01-01
---

# Design 0005: Invites and rematch

## Goal

A player brings a friend with one link, and two players go on playing without meeting in the lobby again. Danylo asked for it on 2027-01-01.

## Decisions

- [ADR 0001](../adr/0001-split-game-svc-from-api.md) and [0002](../adr/0002-commands-over-grpc.md): game-svc owns both kinds of game, core checks who may join.
- [ADR 0004](../adr/0004-hold-bets-at-game-start.md): a bet is held when the game starts. These games have none, see below.
- [Design 0002](0002-several-games.md): a player can have several running games, and one that waits. An invite or a rematch counts as the waiting one, and as a running one after it starts.

## Requirements

- [INV-1 to INV-4](../domain-rules.md#invites-and-rematches)
- [NFR-0001](../nfr/0001-fast-first-load.md): the waiting and result views load with the board, not with the lobby.
- [NFR-0002](../nfr/0002-fast-moves-under-load.md): a move in a public game does no extra work.
- [Compatibility](../compatibility.md): only additions.

## Design

Both are a game with `private: true` in its config. It is saved like any other game, but it is not in the lobby, and while it runs it is not among the live games.

| Part | How it works |
| --- | --- |
| Invite | `create` with `private`. The creator gets `game:invite` with the id and a key, now and after every reconnect. The link carries both, and `join` with the key starts the game |
| Key | The random match id of the game. It is in Redis under `view:invite:<id>` for 24 hours or until the game starts |
| Rematch | The first `rematch` creates a private game for that one opponent, who gets `game:rematch`. The same command from the opponent joins it |
| Leaving | `cancel` when the creator leaves the waiting page, or the player who offered leaves the result |
| Refusal | `game:join-refused` with the reason, for every kind of join |

A link opens the page before the socket is connected, so the page joins on connect. Core now finds out who the player is before it confirms the connection. Otherwise that first `join` would come from nobody.

### Choices

| Choice | Instead of | Why, and what it costs |
| --- | --- | --- |
| No bets | The same bet as in the first game | Opening a link or pressing one button must not take money. A bet would need a page that shows the amount and asks |
| The friend joins as soon as the page opens | A "Join" button | One step less. A messenger that runs the page for a preview would take the place, but previews normally do not run scripts |
| An invite survives a lost connection | Cancelling, as for listed games | A phone closes the socket while its owner sends the link |
| The creator must be online when the friend joins | Starting anyway | The clock starts at once. It costs one request to all core processes per join by link |
| A rematch is a new game waiting for one player | Two flags on the finished game | Disconnecting, leaving and joining another game already cancel a waiting game |

### Limits

- A rematch needs the finished game, which Redis keeps for 10 minutes.
- A tournament game has no rematch: the tournament picks the next opponent.
- A player with five running games cannot create an invite or start a rematch.
- If both players offer in the same instant, two offers exist. Each player sees the other's, and one more press starts the game.
- These games change ratings like any other, so two accounts can trade rating points more easily than through the lobby.
- Anyone who knows or guesses the id of a running private game can watch it.

## Plan

1. Built, not live yet: both parts, with tests next to the code.
2. Release game-svc, then core, then the frontend. An old game-svc ignores `private` and lists the game for everyone.
