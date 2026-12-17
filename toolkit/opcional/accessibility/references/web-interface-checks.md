# Web interface checks — accessibility subset

> Rules copied from Vercel Labs' Web Interface Guidelines (`vercel-labs/web-interface-guidelines`, MIT, checked at
> `434b7f913646`), as distributed by Tech Leads Club (`tech-leads-club/agent-skills`, ref `dfcc75e`). License
> notice in [`../LICENSE.web-interface-guidelines`](../LICENSE.web-interface-guidelines). Only the rules about
> access and assistive technology live here; the engineering rules moved to the `k-react` skill, and the layout
> checks to `k-paper-to-code`. Use them as concrete web checks under the WCAG 2.2 criteria of
> [`../SKILL.md`](../SKILL.md); report each finding with `file:line`, the rule, who is affected and the fix.

## Accessibility

- Icon-only buttons need `aria-label`
- Form controls need `<label>` or `aria-label`
- Interactive elements need keyboard handlers (`onKeyDown`/`onKeyUp`)
- `<button>` for actions, `<a>`/`<Link>` for navigation (not `<div onClick>`)
- Images need `alt` (or `alt=""` if decorative)
- Decorative icons need `aria-hidden="true"`
- Async updates (toasts, validation) need `aria-live="polite"`
- Use semantic HTML (`<button>`, `<a>`, `<label>`, `<table>`) before ARIA
- Headings hierarchical `<h1>`–`<h6>`; include skip link for main content
- `scroll-margin-top` on heading anchors

## Focus States

- Interactive elements need visible focus: `focus-visible:ring-*` or equivalent
- Never `outline-none` / `outline: none` without focus replacement
- Use `:focus-visible` over `:focus` (avoid focus ring on click)
- Group focus with `:focus-within` for compound controls

## Forms (access)

- Inputs need `autocomplete` and meaningful `name`
- Use correct `type` (`email`, `tel`, `url`, `number`) and `inputmode`
- Never block paste (`onPaste` + `preventDefault`)
- Labels clickable (`htmlFor` or wrapping control)
- Checkboxes/radios: label + control share single hit target (no dead zones)
- Errors inline next to fields; focus first error on submit

## Motion

- Honor `prefers-reduced-motion` (provide reduced variant or disable)
- Animations interruptible—respond to user input mid-animation

## Touch & Interaction

- `touch-action: manipulation` (prevents double-tap zoom delay)
- `overscroll-behavior: contain` in modals/drawers/sheets
- During drag: disable text selection, `inert` on dragged elements
- `autoFocus` sparingly—desktop only, single primary input; avoid on mobile

## Anti-patterns (flag these)

- `user-scalable=no` or `maximum-scale=1` disabling zoom
- `onPaste` with `preventDefault`
- `outline-none` without focus-visible replacement
- `<div>` or `<span>` with click handlers (should be `<button>`)
- Form inputs without labels
- Icon buttons without `aria-label`
- `autoFocus` without clear justification
