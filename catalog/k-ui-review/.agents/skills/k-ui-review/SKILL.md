---
name: k-ui-review
description: Reviews UI code against the Web Interface Guidelines (accessibility, focus, forms, motion, typography, content, performance) and reports grounded findings with file, line, rule and reason. Use when asked to review, audit or check UI or UX code. Not for building UI (use k-ui-design) nor for performance audits.
---

# k-ui-review

The rules come from Vercel Labs' Web Interface Guidelines (`vercel-labs/web-interface-guidelines`, MIT), kept
in [`references/guideline.md`](references/guideline.md) as distributed by Tech Leads Club
(`tech-leads-club/agent-skills`, ref `dfcc75e`); license notice in [`LICENSE.upstream`](LICENSE.upstream). This
skill text is the toolkit's own.

## How to review

1. Read [`references/guideline.md`](references/guideline.md).
2. Read the files the person named; otherwise use the scoped UI diff. Ask only if the target is unclear.
3. Find what the project already decided (design system, tokens, components, lint rules, accessibility
   statement). Respect deliberate style choices. Still report demonstrated barriers to access.
4. Check each file against the rules that apply to it.

For layout changes, compare the same content and state at each reference width. Check the
first mismatched region in reading order, including wrapping, alignment and displaced actions.
Inspect the narrow layout and both sides of a changed breakpoint. Try long content.

Check document scrollWidth against clientWidth and inspect the bounds of visible controls
inside their containers. Hidden overflow can conceal inaccessible content even when these
widths match. Trace the first overflow to its cause, including gaps and minimum widths.
Allow intentional local scrolling when all content remains reachable.

For interaction changes, follow the keyboard path through the changed state and back.
Check that focus stays visible and unobscured. Record viewport, state and reproduction
steps. Without a runnable target distinguish source evidence from unverified behavior.

## What counts as a finding

Each finding is **grounded**:

- `file:line`, the code at that line, the rule it breaks (guideline section, project requirement or supplied reference), and why
  it matters for a user (who is affected and how);
- a concrete fix, using the project's components and tokens when they exist.

Report what you saw, not what might be. When a rule depends on something you cannot see from the code (actual
contrast of a token, behavior at runtime, content that comes from the server), list it under **Not checked**
with what would settle it, instead of reporting it as a violation.

## Severity, not a verdict

Group findings by impact: **blocks a user** (keyboard trap, missing label on a required control, focus lost),
**degrades** (no reduced-motion handling, small touch target), **polish** (typography, copy). Do not pass or
fail the change as a whole, and do not ask for a fix with no rule behind it: the person decides what to change.

## Output

```
## Blocks a user
- src/Form.tsx:42 — `<div onClick>` used as a button. Rule (Accessibility): "`<button>` for actions …".
  Keyboard and screen-reader users cannot activate it. Fix: use the `Button` component.

## Degrades
…

## Polish
…

## Not checked
- Contrast of `--text-muted` on `--surface`: token values live in the theme build; check with the rendered page.
```
