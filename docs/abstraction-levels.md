---
question: Which abstraction levels does this project have?
---

# Abstraction levels

From global to specific. Every [decision record](adr/) names the levels it changes in its header, for example `levels: [database, data access layer, schema]`. The script accepts only the names in this table.

| Level | What it is about | Example in chess |
| --- | --- | --- |
| **product** | What a player can do, and the rules of the game and the money | When a bet leaves the balance |
| **system** | Chess as one box, and the outside systems it talks to | Stripe reports a payment |
| **service** | The programs we run, and which one is responsible for what | game-svc owns the clocks |
| **deployment** | How services run: images, number of pods, rollout, scaling | Old and new pods run side by side |
| **contract** | What crosses a border between programs: routes, events, gRPC methods, ids | `game.proto` |
| **application logic** | The steps inside one service, and what happens when a step fails | Hold the bets, then start the game |
| **database** | Which store holds which data, and what that store guarantees | Live games in Redis, balances in Postgres |
| **data access layer** | How code reads and writes a store: queries, transactions, scripts, caching | Both bets are taken in one transaction |
| **schema** | The shape of stored data: tables, columns, keys, constraints | `Payment.stripeSessionId` is unique |

A decision touches a level if it chooses something there. Only mentioning a level does not count. List the levels in the order of the table.

The first three match the [C4 model](https://c4model.com/abstractions): product adds its people and goals, system is its system, and service is its container. C4 components lie inside application logic and the data access layer.

If a decision fits no level, add the level here first.
