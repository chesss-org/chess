---
status: proposed
date: 2026-12-24
category: security
---

# NFR-0003: No known insecure code

## Requirement

Code with a known insecure pattern does not get merged.

## Acceptance criteria

- Semgrep reports 0 findings.

## How we check it

The [Semgrep workflow](../../.github/workflows/semgrep.yml).
