---
question: Which security findings may the code have?
status: accepted
date: 2026-12-24
category: security
---

# NFR-0003: No known insecure code

## Requirement

Players trust the app with accounts and money, so code with a known insecure pattern, such as SQL injection or a committed secret, does not reach `dev` or `main`.

## Acceptance criteria

- Semgrep reports 0 findings of severity `ERROR` in the code, Dockerfiles and workflows. Files in `test/` folders are skipped. The rules are the registry packs named in the `semgrep` script of [package.json](../../package.json) and our own in [.semgrep/](../../.semgrep/chess.yaml), because no pack covers NestJS.
- `pnpm audit` reports 0 dependency vulnerabilities of severity `high` or `critical`, development dependencies included.
- A false positive is ignored at its line with `nosemgrep: <rule-id>` and a reason, never by switching off a rule for the whole repo.

The first scan on 2026-12-24 had 39 findings: 9 errors, all expired tokens in the Postman collection and now removed, and 30 warnings. Warnings do not count, because many are advice or need context to judge.

## How we check it

CI job "NFR-0003 No known insecure code" in [semgrep.yml](../../.github/workflows/semgrep.yml) runs on every pull request, on pushes to `dev` and `main`, and every Monday on `main`, because the rules and the vulnerability database are updated outside this repo. It runs the audit first, then Semgrep, even when the audit fails. Run the same checks locally with `pnpm audit --audit-level high` and `pnpm semgrep`, which needs Docker.

GitHub rulesets on `dev` and `main` require this check, so a failed one blocks the merge. On `main` nobody can bypass it. On `dev` repository admins can, so that the owner can still push directly. The checks do not find logic errors such as a missing ownership check.
