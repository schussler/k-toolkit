# Agent Orchestration

## Available Agents

Located in this repo's `.claude/agents/` and invoked through the Agent tool by name
(`Agent(subagent_type: "planner", prompt: "...")`). They are generated from the neutral contracts in
`toolkit/agents/` by `node scripts/render/render.mjs`, which also writes the OpenCode versions; edit the contract,
never the generated file. Only the agents present there exist; `typescript-reviewer` is the JS/TS reviewer. The reviewers of each stack (`go-reviewer`,
`react-reviewer`, `vue-reviewer`, `database-reviewer`) come with their stack, and `rag-pipeline-reviewer` is optional: in an
installed project they exist only if `k-toolkit init --with` brought them. Any other stack-specific agent enters through
the catalog (`toolkit/catalog.json`): the `k-retro` proposes candidates from the external sources, and nothing is adopted
without the person's yes.

| Agent | Purpose | When to Use |
|-------|---------|-------------|
| planner | Implementation planning | Complex features, refactoring |
| architect | System design | Architectural decisions |
| code-architect | Implementation blueprint from existing patterns | Designing a feature in an existing codebase |
| tdd-guide | Test-driven development, driven by the session | The red/green/refactor cycle outside `k-task` |
| test-author | Failing tests written from the approved spec alone, with a clean context | In `k-task`, after the spec is approved and before the code it covers (per slice when there is more than one) |
| acceptance-verifier | Checks each acceptance criterion by running, with a clean context; never edits | In `k-task`, after the gates are green, once over the whole spec |
| code-reviewer | Code review | After writing code |
| security-reviewer | Security analysis | Before commits |
| silent-failure-hunter | Swallowed errors and bad fallbacks | Reviewing error paths |
| code-simplifier | Simplification without behaviour change | After a change works |
| type-design-analyzer | Type design and invariants | New or changed types |
| typescript-reviewer | TypeScript/JavaScript review: types, async, Node/web security | A diff that touches TypeScript or JavaScript |
| go-reviewer | Go review (stack `k-go`) | A diff that touches Go |
| react-reviewer | React review (stack `k-react`) | A diff that touches React components |
| vue-reviewer | Vue review (stack `k-vue`) | A diff that touches Vue |
| database-reviewer | PostgreSQL review (stack `k-postgres`) | A diff that writes SQL, migrations or schemas |
| rag-pipeline-reviewer | RAG pipeline review (optional) | A RAG system or vector store change |
| pr-test-analyzer | Test coverage quality of a PR | Before merging |
| refactor-cleaner | Dead code cleanup | Code maintenance |
| doc-updater | Documentation | Updating docs |
| docs-lookup | Current library docs via Context7 | Library/API questions |

For codebase exploration, use the built-in `Explore` subagent.

## When to Delegate

A subagent starts with none of your context and returns only a summary, and subagents can account for a large
part of what a session costs. Delegate when that buys something:

- the work is independent and can run while you do something else;
- the answer needs a sweep across many files and you only need the conclusion;
- you want a read that is not anchored on yours: a review, or one of the two clean-context roles below.

Do the work yourself when it fits in a handful of tool calls or when you already know where to look.

Which agents run at each step of a task is decided by the `k-task` skill, not by this rule:
`test-author` before the code it covers, `acceptance-verifier` with the reviewers after the gates are green. Outside the
skill, `planner` and `architect` fit a change that reshapes the system, and `code-reviewer` fits a code diff
before it is committed.

Agents carry no model of their own: they inherit the session's model and effort, which the person chooses.

## Parallel Task Execution

When the agents you decided to use are independent of each other, launch them in the same message so they run
concurrently. This is about how to launch agents, not a reason to launch more of them.

## Briefing a Clean-Context Agent

`test-author` and `acceptance-verifier` are worth what they cost only if they do not inherit your reasoning.
Their brief carries:

- `test-author`: the path of the approved spec. In a task with more than one slice, it is called at the start
  of each slice with the path of the spec and the slice's name, in the foreground, and the slice's code waits
  for it.
- `acceptance-verifier`: the path of the spec and the base ref of the diff. In a task without a spec, the base
  ref and the claim "no behaviour change". In a fix, the base ref and the claim "restores what `<doc> › <section>`
  describes"; in a small adjustment, the base ref and the edited section of the `implemented/` spec.

Leave out your plan, your summary of what was done and the conclusion you expect: an agent handed your
conclusion tends to return it confirmed. Read the diff an agent produced before relying on it
([verification.md](../../../toolkit/rules/verification.md), rule 9).

## Delegation Completion Contract

Applies to every agent at every depth (parent, child, grandchild):

1. **Your final message IS the deliverable.** Never end your turn with "waiting for background agents" — a spawned task is not a completed task. Ending your turn while children are running orphans their results (completed children cannot notify a parent whose turn has ended).
2. **If you delegate, you own collection.** Wait for results, integrate them, then return. Fire-and-forget delegation is forbidden.
3. **Decompose only when the work cannot fit in one context.** Do not re-delegate a task already sized for a single agent — depth is an outcome, not a plan.

> Rationale: observed failure mode — research agents followed "Parallel Task Execution" above, spawned children, and returned "waiting" as their final answer. All children completed successfully but their results were orphaned. The parallel rule without a completion contract produces zombie tasks.

## Multi-Perspective Analysis

For complex problems, use split role sub-agents:
- Factual reviewer
- Senior engineer
- Security expert
- Consistency reviewer
- Redundancy checker
