---
name: k-retro
description: End-of-session retrospective on the project's AI toolset (skills, agents, rules, hooks, MCPs). Starts from the friction observed in the session, consults toolkit/catalog.json before anything else, and only then proposes candidates from three external sources with license, ref, attribution and conflict per item; adopts nothing without approval and never overwrites a customization. Use at the end of a substantive session.
---

# Toolset retrospective

**Input (optional):** a focus area named by the person, e.g. "rules" or "the code-reviewer agent".

A short, honest review of how the project's AI toolset served *this* session, so the toolbox improves over
time instead of drifting. Keep it grounded in what actually happened: cite specific tools and files, and do not
invent praise.

## 1. The friction observed: four questions

1. **Did you use the toolset?** Which skills, agents, rules, hooks and MCPs you actually used (invoked vs.
   passively followed). Be honest about what was **written but not runnable** in this harness (an agent you
   could not call by name, a skill that did not load).
2. **Benefit, or in the way?** Both, usually. Concrete wins ("the guard hook blocked a piped test run that
   would have read green") and concrete friction (noise, stale or generic content, token cost, a mandate that
   could not be executed).
3. **How long did the session wait on gates?** Sum the gate runs (the logs, or `node scripts/gates/gates-time.mjs`
   when the table has no measured duration). When a gate "na iteração" goes over the 3-minute budget, or the
   full round dominates the session, propose the adjustment with the measurement beside it.
4. **What would you change?** Prioritized. Prefer changes that *prevent a recurrence* of something that bit
   you in this session.

Everything below starts from the answer to question 4. A retro with no friction to fix says so and stops.

## 2. A missing tool? `toolkit/catalog.json` first

When the answer is "we lacked a tool for X", search `toolkit/catalog.json` by **description and adaptation**,
not only by `id`, before looking anywhere else:

| What the catalog says | What the retro proposes |
| --- | --- |
| `padrao` item that covers X | Use it: name the item and where it lives. The gap was discovery, not a missing tool. |
| `stack` item that covers X | Install it with the `k-toolkit` installer (`--with <id>`). |
| `candidato` that covers X | Promote it: the entry already has source, ref and license; say why the trigger in its `motivo` now holds. |
| `rejeitado` that covers X | Repeat the `motivo`; propose it again only if the reason no longer holds, and say why. |
| Nothing | Go to step 3, and say the catalog was checked. |

## 3. Only then: the three external sources

Look for candidates in these sources, in this order, and nowhere else unless the person asks:

1. Tech Leads Club — `tech-leads-club/agent-skills` (<https://github.com/tech-leads-club/agent-skills>)
2. Matt Pocock — `mattpocock/skills` (<https://github.com/mattpocock/skills>)
3. ECC — `affaan-m/ECC` (<https://github.com/affaan-m/ECC>)

Each candidate in the proposal carries, one line per field:

- **Source and path:** repository and path of the item inside it.
- **Ref:** the commit SHA read, never a branch name.
- **License:** the one read from the repository (or the item's own notice); "não confirmada" when there is
  none, and then the item can only enter the catalog as `candidato`, with no content copied.
- **Attribution:** the line the catalog entry will carry.
- **Conflict:** overlap with an existing `k-*` item or agent, a name clash, or a harness it does not support.
- **Why it helps:** the friction from step 1 it removes.

Keep the list short: at most three candidates, best first.

## 4. Approval and customization

- **Adopt nothing without an explicit yes from the person in the session.** The proposal is the deliverable;
  copying waits for the answer.
- **Adopting** means: the content copied into the library (`.agents/skills/<id>/`, or the stack folder for a
  stack item) and an entry in `toolkit/catalog.json` with `origem`, `licenca`, `atribuicao` and `adaptacao`, with
  the catalog gate green.
- **Never overwrite a customization.** If an item already in the toolkit came from the same source with local
  adaptations (its `adaptacao` in the catalog says what changed), propose the upstream changes as a diff to
  review, not a replacement.

## 5. Act, don't log

There is no standing log doc. Each finding is either applied now or deferred:

1. **Applied now → the toolset itself.** A hard-won lesson becomes a rule in `toolkit/rules/` or a fix in the
   skill or agent contract that misled you. Small fixes go in directly; reclassifying, deleting a rule or
   adopting an item waits for the person's yes.
2. **Deferred → the planned backlog** of the project (`docs/planned/backlog.md`, or the toolset backlog when the
   project has one), one line per item, with what is missing.
3. **The reasoning → the commit message.** The three answers go in the body of the `chore(toolset): …` commit;
   git keeps them.

## Guardrails

- This is judgment, not a checklist: "it mostly stayed out of the way, one rule was stale" is a good outcome.
- If nothing changed since the last retro, say so and stop.
- **Invoked in a session that did no work?** Say so in the first line. Then retro the **range**:
  `git log --grep='chore(toolset)' -1` gives the last retro, and `<last>..HEAD` is what has not been reviewed.
  Read the commit bodies in that range. Label the result as **archaeology**: it can see a defect class in the
  history, and cannot see the friction that left no commit.
