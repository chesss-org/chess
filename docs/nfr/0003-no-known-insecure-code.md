---
question: Which security findings may the code have?
status: proposed
date: 2026-12-24
category: security
---

# NFR-0003: No known insecure code

## Requirement

Players trust the app with accounts and money, so code with a known insecure pattern, such as SQL injection or a committed secret, does not reach `dev` or `main`.

## Acceptance criteria

- Semgrep reports 0 findings of severity `ERROR` in the code, Dockerfiles and workflows. Files in `test/` folders are skipped.
- A false positive is ignored at its line with `nosemgrep: <rule-id>` and a reason, never by switching off a rule for the whole repo.

The limit is a proposal. The first scan on 2026-12-24 had 39 findings: 9 errors, all expired tokens in the Postman collection and now removed, and 30 warnings. Warnings do not count, because many are advice or need context to judge.

## How we check it

CI job "NFR-0003 No known insecure code" in [semgrep.yml](../../.github/workflows/semgrep.yml) runs on every pull request, on pushes to `dev` and `main`, and every Monday on `main`, because the rules are updated outside this repo. Run the same scan locally with `pnpm semgrep`, which needs Docker.

A failed check does not block the merge button, because `dev` and `main` have no branch protection. The scan also does not find vulnerable dependencies, or logic errors such as a missing ownership check.
