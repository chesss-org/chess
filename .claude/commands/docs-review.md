---
description: Compare documents with the code and with each other, and report errors
argument-hint: "[topic from context.yaml|all, empty means topics that need a review]"
---

Target: $ARGUMENTS

1. Read `docs/standard.md`. Run `pnpm docs:check`. With no target, take the topics it lists as needing a review, plus the topics of documents changed since `origin/dev`. If there are none, say so and stop.
2. For each topic, read its documents, flows and code in `context.yaml`. Then check every rule marked "Review" in the standard:
   - Each claim against the code. Look for numbers, order of steps, names, "always", "never", "only".
   - Each claim against the other documents of the topic, the `MAP.md` of its packages and `.claude/`.
   - Each reason against the chosen option too, not only the rejected ones.
3. Report a table: `document | claim | what is true | evidence as file:line`. Leave out style and anything you could not prove. If a claim is wrong because the code has a bug, say so.
4. Do not edit yet. After approval, fix the documents, never the code, and set `reviewed` of each checked topic to today.
