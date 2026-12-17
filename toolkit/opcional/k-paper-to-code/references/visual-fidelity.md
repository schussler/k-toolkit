# Visual fidelity: stages, checks and the per-cell report

The project's fidelity gate runs these stages per cell (screen, group, state, device, theme). Capture and
structural inspection run together on the same state.

## Stages

| Stage | What to observe | What fails |
| --- | --- | --- |
| Integrity | Recompute matrix, dependencies, approvals, files and hashes from the inventory | Changed reference, invalid approval, missing variant or consumer, impossible state without a reason |
| Structure | Map each Paper region and control to role, name, state, position relative to the crop, variant, token and component in code. Measure boxes, alignment, spacing, line breaks, typography, colors, borders, radii and hierarchy at runtime | Divergent property, missing or ambiguous target, swapped component, literal color instead of a token, lost visual relation. Wrappers and screen-reader-only content pass only with proven semantic equivalence |
| Pixels | In the project's browser tests, pin browser, OS, loaded fonts, 100% scale, one device pixel per CSS px, theme, width, height, data, date, time zone and locale. Stabilise images, animation and cursor. Compare the PNG with the approved crop without resizing | Dimension, text, crop or difference beyond the calibrated limit. Keep the backdrop and sheet context when they were drawn; an isolated modal needs a viewport that matches its approved crop |
| Execution | Visible focus and its return, keyboard, screen reader, zoom, reduced motion, touch, contrast, targets, local scroll, reachable content, intermediate widths on both sides of each breakpoint | Unreachable state, lost focus, clipping even under hidden overflow, broken action or functional flow |

An empty crop or an empty selection is never a pass.

## Calibration

- Exact equality for identity, tokens, variants, texts and states.
- For normalised measures and pixels, start from zero. Measure the same stable reference and implementation
  repeatedly, per pinned environment, in both themes and devices. Isolate sub-pixel rounding and glyph
  antialiasing with control pairs.
- Version the samples, the maximum observed noise, region, unit, reason and the minimum limit that absorbs only
  that noise, with its approval tied to the visual revision.
- Negative controls (1 px shift, radius, color, font and state swapped) must fail. If noise hides a control,
  stabilise the environment and block. No generic masks, no automatic tolerance tuning.

## Layout checks (structure and execution)

- Compare the same content and state at each approved width. Check the first mismatched region in reading
  order: outer bounds, reading order, column proportions and stacking first, then baselines, line breaks,
  controls and whitespace. Check what is visible above the fold.
- Keep secondary and initially hidden UI in the state the design shows.
- Budget the width of each container: padding, borders, intrinsic control sizes and every gap. A grid with N
  tracks pays N−1 gaps even when one item spans them all. Flexible children must be able to shrink and wrap; fix
  the oversized element instead of clipping the page.
- Compare document `scrollWidth` with `clientWidth` **and** inspect the bounds of visible controls inside their
  containers: hidden overflow can conceal unreachable content even when the widths match. Trace the first
  overflow to its cause (gap, minimum width, intrinsic size). Intentional local scroll passes when all content
  stays reachable.

## Text and content checks (structure)

Against the approved frame, not against taste:

- line breaks and wrapping of headings and labels match the design at each width; truncation (`truncate`,
  `line-clamp`, ellipsis) appears only where the design shows it, and flex children that truncate have a zero
  minimum width;
- numeric columns that the design aligns keep their alignment (tabular figures when the design uses them);
- minimum, maximum and long content, and the empty state, render as the approved states show; a state the design
  does not cover is a design gap, not an improvisation.

## Interaction path (execution)

Follow the keyboard path through the changed state and back. Focus stays visible and unobscured and returns where
the journey expects. Record viewport, state and reproduction steps. Without a runnable target, separate source
evidence from unverified behaviour. Depth on WCAG and assistive technology belongs to the `accessibility` skill
when installed; a screenshot never proves keyboard access.

## Per-cell report

For each cell key, revision and environment: expected and measured values, the differences, the steps, the
approved PNG, the capture and the diff map. Count expected, executed, failed, missing and not applicable.

Each finding is grounded: file and line, the rule or frame it breaks, the state and width, the first divergence,
the consequence for the user, how to reproduce it, the fix in the project's components and tokens, and what
stayed without proof. Any loss, error or unjustified divergence blocks the delivery. In CI without Paper Desktop,
only artefacts, drift, coverage, comparator tests and the match between evidence, code and revision are
validated; a static validation never counts as an executed browser run.
