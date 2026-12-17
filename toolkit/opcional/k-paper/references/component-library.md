# Library reuse and impact analysis

The library grows by use. Reuse comes first; a new piece needs authorisation; a shared change needs an impact
analysis and authorisation before it touches the central source.

## Reuse before creating

Search for semantic equivalents and existing variants at four levels before drawing anything new:

| Level | Examples |
| --- | --- |
| Primitives | button, icon, field, badge, checkbox, radio |
| Composites | date input, picker, card, field group |
| Patterns | modal, confirmation, table, filters, messages, empty, loading |
| Structures | header, navigation, form, responsive list |

Use `find_nodes` by component and by style, `get_jsx_component` for the definition and the project's manifest
for the code mapping. Pass the existing variant or property before overriding inside an instance.

## Proposing something new

A new component, pattern or structural variant is a proposal, not an edit. Present:

- the need (which screen and state require it);
- the reuse attempts and why each one does not fit;
- the destination in code (existing file and component, or the new one).

Wait for the person's explicit authorisation before adding it to the Components page. The project's own rules
for new dependencies and new code components still apply on top of this.

## Linking definitions to code

Record in the project's manifest, per Paper definition: code file, export, properties and states. Check the
code API, its uses and its appearance before `set_component_link`. Do not force a link between incompatible
shapes: record a composite mapping (for example, a card drawn in Paper that is a variant of a radio item in
code) and give it a test. Component showcases carry the applicable interactive states (hover, visible focus,
pressed, disabled) next to the screen frames.

## Impact analysis before any shared mutation

Compute the transitive dependency set in both directions before changing a token, a component definition or a
Foundations item.

**In Paper:**

- tokens and aliases, JSX definitions, slots, instances, properties and overrides, on every page;
- `find_nodes` by component and by style, cross-checked with the tree and with `var()` usage;
- resolve indirect references and paginated results. Equal color values do not prove a token is used.

**In the repository:**

- exports, re-exports, imports and wrappers up to the routes and states that consume them, including CSS,
  palette copies and calls without a direct import; reuse the project's test-selection graph where it exists;
- compare both sets with the manifest. A dynamic dependency or a screen without a reference is a gap to close
  before declaring the impact known.

**Present** the definition, the reason, and the affected screens, instances, variants and consumers. Wait for
explicit authorisation before changing the central source. Then propagate, check each dependent (overrides
included), repair the composition, reorganise each touched page and present the affected set again for final
approval. Screens reached by a shared change become part of the task even without a direct diff;
`k-paper-to-code` verifies them with the same graph.
