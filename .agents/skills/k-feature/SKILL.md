---
name: k-feature
description: Guided feature development that understands the existing code before writing new code — discovery, exploration, clarifying questions, architecture, implementation, quality review and summary. Use when the person asks for a guided feature build outside the k-task; the k-task stays the default path for a code change.
license: MIT
metadata:
  origin: ECC
---

# Feature development

A structured feature-development workflow that emphasizes understanding existing code before writing new code.
How to call a subagent in each harness: [`references/claude.md`](references/claude.md) and
[`references/opencode.md`](references/opencode.md).

## Phases

### 1. Discovery

- read the feature request carefully
- identify requirements, constraints, and acceptance criteria
- ask clarifying questions if the request is ambiguous

### 2. Codebase Exploration

- delegate the analysis of the relevant existing code to a read-only exploration subagent when the harness
  offers one; otherwise explore with the read and search tools yourself
- trace execution paths and architecture layers
- understand integration points and conventions

### 3. Clarifying Questions

- present findings from exploration
- ask targeted design and edge-case questions
- wait for user response before proceeding

### 4. Architecture Design

- use the `code-architect` agent to design the feature
- provide the implementation blueprint
- wait for approval before implementing

### 5. Implementation

- implement the feature following the approved design
- prefer TDD where appropriate (`k-tdd`)
- keep commits small and focused, with the gates of the **Portões de verificação** table in `AGENTS.md` green

### 6. Quality Review

- use the `code-reviewer` agent to review the implementation
- address critical and important issues
- verify test coverage

### 7. Summary

- summarize what was built
- list follow-up items or limitations
- provide testing instructions
