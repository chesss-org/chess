---
status: accepted
date: 2026-12-23
depends-on: []
supersedes: []
---

# 0003. Judge a move by whether it leaves the king safe

Recorded on 2026-12-23 from [PR 14](https://github.com/chesss-org/chess/pull/14).

## Context and Problem Statement

Stalemate needs a reliable answer to "does this side have a legal move?". The old code cached sets of figures that might threaten the king. They went stale when the king moved, and missed discovered checks and pinned defenders. How should game-svc decide that a move is legal?

## Decision Drivers

- Mate and stalemate must be correct, because they end the game and settle the bet
- One rule is easier to read and test than several special cases
- Games already running must survive the rollout

## Considered Options

1. Repair the cached threat sets
2. Try the move and check whether the king is attacked after it
3. Use a library such as chess.js

## Decision Outcome

Chosen: option 2. A move is legal if the figure can make it and its own king is not attacked afterwards. A side without a legal move is mated if it is in check, and stalemated if not.

- Over the cached sets, because every move would have to keep them right.
- Over chess.js, because figure ids (`pawn5`, `R1`) would need mapping and the snapshot format would change.

### Consequences

- Good: pins, discovered checks, mate and stalemate all follow from one rule.
- Good: there is no cached threat state to go stale.
- Bad: it costs more CPU per move. The search stops at the first legal move, so only a real mate or stalemate tries everything.
- Bad: we maintain the rules ourselves. Threefold repetition, the 50-move rule and insufficient material are still missing; chess.js has them.
- Bad: snapshots keep two empty, unused fields so that pods of the previous version can still read them.

### Confirmation

`apps/backend/game-svc/test/game-entity/game-rules.test.ts` covers each rule and its refusals. Move counts also matched published perft values in five positions, but that check is not committed.

## More Information

Revisit when: the missing draw rules are needed, or move checking shows up in game-svc CPU profiles.
