---
question: How do tournaments work?
status: draft
date: 2027-01-01
---

# Design 0006: Tournaments

## Goal

Players meet at a set time and play one opponent after another for points. Danylo asked for tournaments on 2027-01-01.

## Decisions

- [ADR 0001](../adr/0001-split-game-svc-from-api.md) and [0002](../adr/0002-commands-over-grpc.md): core owns tournaments in Postgres, game-svc plays their games.
- [ADR 0006](../adr/0006-choose-ids-by-who-creates-them.md): core creates the match id, so it knows the game before game-svc answers.
- [Design 0002](0002-several-games.md): a tournament game can start while other games of the player run.
- Rules: [TRN-1 to TRN-4](../domain-rules.md#tournaments).

## Requirements

- [NFR-0002](../nfr/0002-fast-moves-under-load.md): a move in a tournament costs the same as any other.
- [NFR-0001](../nfr/0001-fast-first-load.md): the pages load when they are opened.
- [Compatibility](../compatibility.md): only additions.

## Design

The format is an arena. A signed-in player sets a clock, a start and a length. Others join at any time before the end, up to 256 players. A win gives 2 points, a draw 1. Tournament games have no bet and change the rating as usual.

| Step | How it works |
| --- | --- |
| Wait | An open tournament page sends `tournament:wait` every 5 s. Core keeps the time in a Redis sorted set. A player not heard from for 10 s is not paired |
| Pair | Every 3 s one core process per tournament takes the free waiting players, sorted by points, and pairs neighbours. Two players meet again at once only if no other game of the tournament runs |
| Start | Core writes the match id to both player rows in one statement, then calls `Start` in game-svc. Both browsers get `game:init-data` with `tournamentId` and open the board |
| Score | A second consumer group, `tournaments`, reads `game.v1.ended`, adds the points and clears the match id |
| Repair | Every 60 s core looks for players whose match id has no running game, and frees them on the second sighting |
| Show | The page asks for the standings every 5 s. All viewers share one answer, cached for 2 s |

No game starts after the end. Games that run at the end still count.

### Choices

| Choice | Instead of | Why, and what it costs |
| --- | --- | --- |
| Arena | Swiss or knockout | Nobody waits for the slowest game of a round, late players fit in, and it works with any number of players. It rewards playing fast |
| The page repeats that it waits | Reading open sockets with `fetchSockets` | One cheap Redis write per player, and a closed laptop drops out on its own. A player who leaves can still be paired for up to 10 s |
| A Redis lock per tournament and tick | One elected leader | Processes share the tournaments. The lock only saves work: the statement that takes both players is what prevents double pairs |
| Asking for standings | Pushing them over sockets | One result would mean one message per viewer. The cost is up to 7 s of delay |
| State from the start and end time | A status column | No job has to change it on time |

### At scale

- 10,000 waiting players are about 2,000 Redis writes and 2,000 cached reads per second.
- Pairs start one after another, about 10 ms each. A full tournament starts within about 2 s (an estimate, not measured).
- Player rows stay forever. The sweep finds running games by an index on the match id.

### Known gaps

- If the result of a game arrives more than one to two minutes late, the player is already free and the game gives no points.
- Nothing stops a player from winning against their own second account. So a tournament must not pay money yet.

## Plan

1. Built, not live yet: all parts, with tests next to the code.
2. Release: the database migration, game-svc, core, then the frontend. An old game-svc does not know `Start`: players who were paired then wait up to two minutes.
