---
name: k-ui-design
description: "Design new screens, substantial layout changes or visual reference implementations using project tokens and components. For isolated fixes check the affected layout and keyboard path directly."
---

# k-ui-design

Adapted from `frontend-design` by Paul Bakaus (Impeccable, Apache-2.0), itself based on Anthropic's
`frontend-design` skill (Apache-2.0), as distributed by Tech Leads Club (`tech-leads-club/agent-skills`, ref
`dfcc75e`). License notice in [`LICENSE.upstream`](LICENSE.upstream). **Changed:** the upstream asks for a bold,
distinctive aesthetic and forbids common fonts; this version starts from what the project already has and never
imposes a style, font or palette. The craft guidance and the references are kept.

## Start from what exists

Before choosing anything visual, find out what the project already decided:

1. **Design system and components.** A component library, a `ui/` folder, Storybook, a Figma file named in the
   docs. Reuse its components and variants before writing new markup.
2. **Tokens.** CSS custom properties, a Tailwind or theme config, design-token JSON. Use the tokens for color,
   space, radius, type and motion; do not hard-code values that a token already names.
3. **Brand.** Logo, brand colors, type families, tone of voice, in the docs or in existing screens.
4. **Neighbouring screens.** The screen you build sits next to others: match their density, alignment and
   interaction patterns.

What exists wins over taste, including over the guidance below. If the existing system makes a choice the
references call weak (a generic font, a pure-black text color), follow the system and mention the trade-off in
one line; changing the system is the person's decision, not a side effect of a component.

## Match the task

For a supplied reference, inspect each width before styling. Map visible regions to the actual
markup. Match the outer bounds, reading order, column proportions and stacking first, then
align baselines, line breaks, controls and whitespace. Check what appears above the fold.
Keep secondary and initially hidden UI in its intended state. Avoid adding a new visual theme.

For a new composition, start with the user's primary action and group supporting information
around it. Reuse the product's visual language. If none exists, choose a coherent direction
based on audience and content. Ask only when a missing decision would materially change it.

Budget the available width inside each container. Include padding, borders, intrinsic control
sizes and every gap. A grid with N tracks pays for N−1 gaps even when one item spans them all.
For a stacked layout start with one track and enable columns and spans only when they fit.
Let flexible children shrink and wrap. Fix the oversized element instead of clipping the page.

## Craft guidance

These apply inside the system you found. Each links to a reference with the detail.

- **Typography** ([reference](references/typography.md)): a modular scale with clear steps, weight and size
  for hierarchy, comfortable line length and height. Use the project's families.
- **Color and contrast** ([reference](references/color-and-contrast.md)): every color has a role; text meets
  WCAG contrast; color is never the only carrier of meaning; dark mode is designed, not inverted.
- **Layout and space** ([reference](references/spatial-design.md)): spacing from the scale, grouping by
  proximity, rhythm instead of the same padding everywhere; containers only where they help.
- **Motion** ([reference](references/motion-design.md)): motion explains a change of state; transform and
  opacity rather than layout properties; respect `prefers-reduced-motion`.
- **Interaction** ([reference](references/interaction-design.md)): every state designed (hover, focus,
  active, disabled, loading, error, empty); visible focus; touch targets of at least 44×44 px; one primary action
  per view.
- **Responsive** ([reference](references/responsive-design.md)): mobile-first, container queries for
  components, adapt the interface instead of shrinking or hiding it.
- **UX writing** ([reference](references/ux-writing.md)): specific verb + object labels, errors that say what
  happened and what to do, empty states that teach.

## Check the result

For a new screen, layout change or visual reference, identify the main task and what should
draw attention first. Render realistic content at a narrow and a wide project width. Inspect
both screenshots beside the reference or a neighbouring screen at matching scale. Compare
reading order, type emphasis, shared edges, spacing within and between groups, and density.
Remove competing decoration. Stress long labels and check for clipping and unintended scroll.

Exercise the changed journey by keyboard. Check visible focus, accessible names and feedback,
including pending, empty, error and recovery states where applicable. Fix observed defects and
repeat the same view and action. For a local copy or token edit, check the affected region
and likely failure (such as wrapping or contrast). Skip visual work for invisible changes.

Report widths, states and observed results. Name missing evidence when a browser, reference,
data or assistive technology was unavailable. A screenshot cannot prove keyboard access.
