---
question: What makes a document in this repo good?
---

# Documentation standard

| Rule | Checked by |
| --- | --- |
| A document answers one question, written as `question:` in its header. No two documents answer the same one | Script: the header and duplicates. Review: whether the text sticks to it |
| It has a known type with fixed sections. The types and when to write each: [MAP.md](../MAP.md#documentation) | Script |
| A fact lives in one document. Others link to it | Review |
| Documents do not contradict each other or the code | Review |
| Links work, and named files, events, env variables, commits and flows exist. Plans may name events that do not exist yet | Script |
| A limit is the same in its NFR and in the tool that measures it | Script |
| It says what is true now. Plans go to `docs/design/`, open choices to `docs/rfc/` | Review |
| A reason holds only for the chosen option. If the chosen option has the same problem, it is not a reason | Review |
| When code of a topic changes, someone reads its documents again and updates `reviewed` in [context.yaml](../context.yaml) | Script, only warns |

Script: `pnpm docs:check`, also in CI. Review: `/docs-review`, where Claude reads the documents next to the code. It can miss things and be wrong, so it only reports and never blocks a merge.

Cite a pull request rather than a commit: a squash or rebase removes commits.
