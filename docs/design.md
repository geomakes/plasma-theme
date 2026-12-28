# Design

Plasma is flat and dense: dark surfaces, thin outlines and one accent colour. New screens should look as if they had
always been there. Before designing anything, open the closest existing screen and reuse its structure. See
[AGENTS.md](../AGENTS.md) for commands and shared rules.

## Rules

- Use the tokens in `src/styles/tokens.css`. Do not write hex colours, pixel font sizes or new radii in components.
- Every colour comes in a pair: `text-light-on-surface dark:text-dark-on-surface`. Check both schemes.
- The administrator can change the palette, the radius and the font. A component that only works with the defaults is
  broken.
- No glass, no page-wide gradients, no decorative glow beyond the existing ones, no shadow in the dark scheme.
- Motion explains a change of state. It stops under `prefers-reduced-motion`.
- Theme-owned classes, custom properties and data attributes use the `plasma` prefix; Tailwind utilities stay
  unprefixed. CSS is imported only from `src/theme.css`.
- Use real content. An empty screen says there is nothing yet; it does not show placeholder products, prices or
  metrics.

## Type

| Class | Use |
| --- | --- |
| `font-headline text-headline-lg`, `text-headline-md` | Page and section titles |
| `font-title text-title-md` | Card titles |
| `font-label text-label-lg`, `-md`, `-sm` | Buttons, field labels, table headers |
| `font-body text-body-md`, `text-body-sm` | Text and help |
| `font-mono text-mono-stat`, `-md`, `-sm` | Figures, addresses, identifiers, status |

Join classes with `cn` from `src/ui/cn.ts`. The SDK's own `cn` does not know the scale and drops the size when a colour
follows it. A new step has to be added to `TYPE_SCALE` in that file.

## Colour and space

| Role | Classes |
| --- | --- |
| Page | `bg-light-surface dark:bg-dark-surface` |
| Card | `bg-light-surface-container dark:bg-dark-surface-container` with the `outline` border |
| Main text, secondary text | `on-surface`, `on-surface-variant` |
| Accent as fill, accent as text | `primary`, `primary-text` |
| State | `success`, `warning`, `error` |
| Terminal, the same in both schemes | `terminal`, `on-terminal` |

Spacing: `xs` 4, `sm` 8, `md` 12, `lg` 16, `xl` 24, `2xl` 32 px. Radii: `rounded-sm` for controls, `rounded-md` for
editor cards, `rounded-lg` for page cards.

The Panel gives every `<p>` the page's text colour. Inside a surface with its own colours, such as the terminal, set the
colour explicitly.

## Components to reuse

- **Pages:** `ConfirmDialog`, `EmptyState`, `ErrorState`, `Skeleton`, `CopyButton` in `src/ui`. Toasts come from
  `@pterodactyl/sdk`.
- **Theme Editor:** `EditorCard`, `TextSetting`, `TextAreaSetting`, `SelectSetting`, `ToggleSetting`, `ColorSetting`,
  `SliderSetting`, `Segmented`, `ReorderList`, `CardAction`, `PanelEmpty`, `PanelError` in `src/editor/v2/kit.tsx`.
- **Upload panels:** follow `EggImagesPanel` and `LoginGalleryPanel`.
- **Icons:** use `Icon` from `src/icons.tsx` when the name is a Material Symbols name (mapped to `lucide-react`); add
  the entry to `SYMBOL_ICONS` when a name is missing. Static icon imports from `lucide-react` are also used.

## Every screen needs

- Loading, empty and error states, with a way to retry.
- Keyboard access, a visible focus ring, a label on every control and 4.5:1 contrast for text.
- A layout that works at 390 px without horizontal scrolling.
- Wording that says what happened and what to do next.
