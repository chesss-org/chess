---
description: Plan and implement a feature across backend and frontend
argument-hint: "<feature description>"
---

Feature: $ARGUMENTS

1. Find the topic in `context.yaml` and read what it lists. If it is not there, read the root `MAP.md`, then the `MAP.md` of each package involved. Read `packages/contract/MAP.md` too if the contract changes.
2. If a decision that is costly to reverse is still open, write an RFC in `docs/rfc/` with at least one alternative and stop for approval. Once accepted, record it in `docs/adr/`.
3. If the task needs a decision or touches several packages, write a design document in `docs/design/`: link the decisions and NFRs, then the design (backend, contract, frontend) and the plan with a test for each step. Otherwise write a short plan in the chat. Wait for approval.
4. After approval: `backend-engineer` for backend work, then `frontend-engineer` for frontend work using the backend's reported contract changes. Run them in parallel only if there is no contract change.
5. Run `contract-checker`, then `verifier` with `--affected`.
6. Set the design document to `done`. Report files changed per package and check results. Do not commit.
