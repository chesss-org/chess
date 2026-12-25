---
question: What makes a document in this repo good?
---

# Documentation standard

| Rule | Checked by |
| --- | --- |
| A document answers one question, written as `question:` in its header. No two documents answer the same one | Script: the header and duplicates. Review: whether the text sticks to it |
| It has a known type with fixed sections. The types and when to write each: [MAP.md](../MAP.md#documentation) | Script |
| A decision record lists the [abstraction levels](abstraction-levels.md) it changes, from global to specific | Script: the names. Review: whether they fit |
| A fact lives in one document. Others link to it | Review |
| Documents do not contradict each other or the code | Review |
| Links work, and named files, events, env variables, commits and flows exist. Plans may name events that do not exist yet | Script |
| A limit is the same in its NFR and in the tool that measures it | Script |
| It says what is true now. Plans go to `docs/design/`, open choices to `docs/rfc/` | Review |
| A reason holds only for the chosen option. If the chosen option has the same problem, it is not a reason | Review |
| When code of a topic changes, someone reads its documents again and updates `reviewed` in [context.yaml](../context.yaml) | Script, only warns |

Script: `pnpm docs:check`, also in CI. Review: `/docs-review`, where Claude reads the documents next to the code. It can miss things and be wrong, so it only reports and never blocks a merge.

## Formats

We use an industry format where one fits, and our own where none does. A new kind of document gets a row here first.

| Document | Format | From |
| --- | --- | --- |
| [Architecture](architecture.md) | [arc42](https://arc42.org/overview), all twelve sections | Industry |
| Model and flows in `architecture/` | [C4](https://c4model.com/), written in LikeC4 | Industry |
| Decision records | [MADR](https://adr.github.io/madr) sections, plus our header fields `levels`, `depends-on` and `supersedes` and an `RFC:` line | Industry, extended |
| gRPC contract | Protocol Buffers | Industry |
| NFRs | Our sections, with categories from ISO/IEC 25010:2023 | Ours |
| RFCs | Problem, Proposal, Alternatives, Open questions | Ours |
| Design documents | Goal, Decisions, Requirements, Design, Plan | Ours |
| [Domain rules](domain-rules.md) | A rule with an id, its tests, and a `Gap:` where it does not hold | Ours |
| [State machines](state-machines.md) | Mermaid state diagrams, with a table of the states | Industry notation, our sections |
| [Compatibility rules](compatibility.md) | A table of changes: the rule, and what checks it | Ours |
| [context.yaml](../context.yaml) | Per topic: documents, flows, code, tests | Ours |
| [REST routes](reference/openapi.yaml) | [OpenAPI 3.1](https://spec.openapis.org/oas/v3.1.0), generated from the code | Industry |
| [Socket events](reference/asyncapi.yaml) | [AsyncAPI 3.0](https://www.asyncapi.com/docs/reference/specification/v3.0.0), generated from the code | Industry |
| `MAP.md` files | Generated from the code | Ours |

Cite a pull request rather than a commit: a squash or rebase removes commits.
