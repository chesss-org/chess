---
question: How do we change an event or API without breaking open tabs?
---

# Compatibility rules

Every change must work with the previous version on the other side. Add the new thing, move everyone to it, and only then remove the old one.

What can be called today: the [OpenAPI](reference/openapi.yaml) and [AsyncAPI](reference/asyncapi.yaml) specs, and the `.proto` files.

## Who is still on the old version

| Old side | For how long |
| --- | --- |
| Open tab | No limit. After a deploy it reconnects and keeps its old code until the player reloads the page |
| core and game-svc pods | The minutes of a rollout, and again after a rollback |

So a new tab can also meet an old core. One push to `dev` updates all services at once, in no fixed order.

## Rules

"Script" is `pnpm compat`. It compares the code with `origin/dev` and runs in CI. Merge `dev` into your branch first, or its newer events look removed.

| Change | Rule | Checked by |
| --- | --- | --- |
| Remove or rename a route, event or gRPC method | Not while an old tab or pod may use it. Add a new one next to it | Script |
| Add a field to what a browser sends | Optional. Without it the server does what it did before | Script |
| Add a field to what the server sends | Allowed, old tabs ignore it. The new frontend must work without it, or ship after the backend is live | Script: the old fields stay. Review: the rest |
| Remove a field, make it optional, or change its type | Not in what the server sends. Add a new field and fill both. A field the browser sends may become optional or go away | Script |
| Add a value to a fixed list the server sends, such as `GameEnd` | Breaks: old tabs do not know the value. Send it in a new optional field, and an old value in the old one | Script |
| Add a route or event that the browser calls | Backend first. An old core ignores an unknown event and sends no error | Review |
| Give a payload to an event that had none, such as `rejoin` | Optional. The handler must accept `undefined`: `ValidationPipe` does not turn it into an object | Script: optional. Review: the handler |
| Change a meaning, a unit or a validation limit | Same as a type change: use a new field. Types do not show it | Review |
| Add a field to a gRPC message | Mark it `optional`. Otherwise a field that an old pod did not send reads as `0` or an empty string | Review |
| Remove a gRPC field | Reserve its number and name | Script |
| Change what is stored in Redis | Old and new pods read the same keys. Follow the same rules | Review |

If the server must treat old and new tabs differently, the new tab says so, and silence means an old tab. It never works the other way round, because old code cannot be changed.

## Order of a change

1. **Add.** The backend accepts and sends both old and new. Push it and wait until it is live.
2. **Move.** The frontend uses the new one. Mark the old one `@deprecated` in the contract.
3. **Remove.** Only when no open tab needs the old one, with a row in [Approved breaks](#approved-breaks).

Steps 1 and 2 are separate pushes. For stage they are also separate promotions: one promotion pull request can carry several pushes, and then both steps arrive together.

Gap: nothing shows which version open tabs run, and nothing makes them reload. Until something does, step 3 is a guess, and keeping the old event is the safe default.

## Examples

Both plans are drafts, so these show the rules, not decisions.

- [Several games at once](design/0002-several-games.md) adds `gameId` to events and an optional one to `rejoin`. Old tabs ignore the first and leave out the second, so `rejoin` without an id must keep opening a game.
- [Who gets lobby updates](rfc/0008-who-gets-lobby-updates.md):
  - Option 1 changes no types, so the script finds nothing. Whether a tab may miss updates is a question for review.
  - Options 2 and 3 change how updates arrive. Old tabs still need `lobby:added` and `lobby:removed`, so a new tab has to say that it uses the new way. Otherwise the server must keep sending everything to everyone, and nothing is saved.

## Approved breaks

The script lets a break pass if its name has a new row here. A row counts only in the pull request that adds it.

| Name | Why no open tab or running pod needs it |
| --- | --- |
