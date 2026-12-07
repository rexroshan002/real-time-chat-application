# Transitions.dev --- Design System Notes

> Reverse-engineered from `https://transitions.dev/library.html` on
> 2026-12-07. This is a practical design specification inspired by the
> observed site, not a claim that every token below is an official
> published design token.
>
> **Evidence labels:** **Observed** = directly exposed by the page or
> branding extraction. **Recommended** = implementation values proposed
> to reproduce the visual language where exact values were not exposed.

## 1. Design direction

-   **Positioning:** premium developer-tool interface; quiet, precise,
    motion-led, editorial rather than decorative.
-   **Visual character:** monochrome foundation, restrained blue link
    accent, compact controls, generous whitespace, fine borders, rounded
    interactive surfaces.
-   **Core principle:** motion is the product. Keep the surrounding UI
    calm so transitions and component previews receive attention.
-   **Density:** information-rich library grid, but each item remains
    visually self-contained with a short title, one-line motion
    description, live preview, and remix/action affordance.
-   **Avoid:** excessive gradients, large shadows, loud color blocks,
    oversized marketing typography, and animation on every element.

## 2. Color system

### Light theme

  -------------------------------------------------------------------------
  Token                                         Value Usage
  --------------------- ----------------------------- ---------------------
  `--background`                            `#FDFDFD` Main page canvas
                                                      (**Observed**)

  `--surface`                               `#FFFFFF` Inputs and elevated
                                                      controls
                                                      (**Observed**)

  `--text-primary`                          `#0D0D0D` Main text
                                                      (**Observed**)

  `--brand-primary`                         `#17181C` Primary controls /
                                                      brand ink
                                                      (**Observed**)

  `--text-secondary`                        `#626262` Recommended muted
                                                      text

  `--text-tertiary`                         `#8A8A8A` Recommended metadata

  `--border`                                `#DCDCDC` Input border
                                                      (**Observed**)

  `--surface-subtle`                        `#F9F9F9` Secondary control
                                                      background
                                                      (**Observed**)

  `--accent`                                `#0053E3` Links (**Observed**)

  `--accent-soft`                           `#E9F2FD` Pale blue support
                                                      surface
                                                      (**Observed**)

  `--focus-ring`                 `rgba(0,83,227,.28)` Recommended keyboard
                                                      focus

  `--shadow-soft`         `0 1px 2px rgba(0,0,0,.08)` Recommended subtle
                                                      elevation
  -------------------------------------------------------------------------

### Dark theme

The page advertises both light and dark themes. The HTML metadata
exposes `#070707` as the dark theme browser color. The remaining values
below are **recommended dark-theme counterparts**, not verified official
site tokens.

  --------------------------------------------------------------------------
  Token                                          Value Usage
  --------------------- ------------------------------ ---------------------
  `--background`                             `#070707` Main canvas
                                                       (**Observed
                                                       theme-color**)

  `--surface`                                `#111214` Cards / panels
                                                       (**Recommended**)

  `--surface-raised`                         `#191A1D` Menus, dialogs, hover
                                                       surfaces
                                                       (**Recommended**)

  `--surface-subtle`                         `#202124` Secondary controls
                                                       (**Recommended**)

  `--text-primary`                           `#F5F5F5` Main text
                                                       (**Recommended**)

  `--text-secondary`                         `#A1A1AA` Supporting text
                                                       (**Recommended**)

  `--text-tertiary`                          `#73737C` Metadata
                                                       (**Recommended**)

  `--border`                                 `#292A2E` Fine separators
                                                       (**Recommended**)

  `--accent`                                 `#7AA7FF` Links / active accent
                                                       (**Recommended**)

  `--accent-soft`              `rgba(122,167,255,.14)` Selected / focus
                                                       surfaces
                                                       (**Recommended**)

  `--focus-ring`               `rgba(122,167,255,.38)` Keyboard focus
                                                       (**Recommended**)

  `--shadow-soft`         `0 8px 28px rgba(0,0,0,.32)` Overlay elevation
                                                       (**Recommended**)
  --------------------------------------------------------------------------

### Theme behavior

-   Provide explicit **Light / Dark / System** selection; the reference
    exposes all three.
-   Use semantic CSS variables; never hardcode theme colors inside
    components.
-   Keep the accent restrained. Most of the interface should remain
    neutral.
-   Preserve contrast for muted text and disabled controls; do not
    simply lower opacity until text becomes unreadable.
-   Animate theme changes with a short color transition (roughly
    160--220ms), but avoid animating large shadows or expensive filters.
-   Respect `prefers-color-scheme` when System is selected and persist a
    user override.

## 3. Typography

**Observed fonts:** `Saans` for headings; `Inter` for body/UI. Branding
extraction reported a compact 13px body size and a 36px / 44px heading
scale. Treat these as page-level extracted values, not a complete type
scale.

### Font stacks

``` css
:root {
  --font-body: "Inter", -apple-system, BlinkMacSystemFont, "Segoe UI",
    Roboto, Helvetica, Arial, sans-serif;
  --font-heading: "Saans", "Inter", -apple-system, BlinkMacSystemFont,
    "Segoe UI", Roboto, Helvetica, Arial, sans-serif;
  --font-mono: "SFMono-Regular", Consolas, "Liberation Mono", monospace;
}
```

### Recommended type scale

  Role                        Size / line height     Weight
  ---------------------- ----------------------- ----------
  Display / page title     36--44px / 1.08--1.15        600
  Section heading                 22--28px / 1.2        600
  Card title                      14--16px / 1.3   550--600
  Body                       13--14px / 1.5--1.6        400
  UI label                       12--13px / 1.35        500
  Metadata / helper               11--12px / 1.4        400
  Code                           12--13px / 1.55        400

-   Use Saans for display and section headings; use Inter for
    navigation, descriptions, labels, and controls.
-   Prefer sentence case and concise labels.
-   Use weight and contrast, not lots of font sizes, to establish
    hierarchy.
-   Keep line lengths short in cards; descriptions should generally fit
    one line and truncate gracefully.
-   Use tabular numerals for counters, prices, and rapidly changing
    numeric values.

## 4. Layout and spacing

-   **Spacing base:** 4px (**Observed**).
-   **Corner-radius reference:** 24px general extracted radius; inputs
    12px; primary pill buttons 26px.
-   Use a centered, fluid content container with a comfortable maximum
    width. Keep desktop gutters generous and reduce them progressively
    on tablet/mobile.
-   Main library layout: compact top navigation, title/filter row, then
    a responsive grid of preview cards.
-   Keep consistent card heights where possible so the grid feels
    deliberate.
-   Use 1px borders and low-contrast surfaces to define regions. Avoid
    heavy outlines.
-   Separate navigation, filters, and content through spacing before
    adding more dividers.
-   Responsive behavior: collapse navigation into a menu; allow filter
    chips to horizontally scroll; reduce grid columns; keep previews
    touch-friendly.

### Spacing tokens

``` css
:root {
  --space-1: 4px;
  --space-2: 8px;
  --space-3: 12px;
  --space-4: 16px;
  --space-5: 20px;
  --space-6: 24px;
  --space-8: 32px;
  --space-10: 40px;
  --space-12: 48px;
  --radius-control: 12px;
  --radius-card: 16px; /* recommended; extracted general radius is 24px */
  --radius-pill: 999px;
}
```

## 5. UI components and interaction patterns

### Navigation

-   Minimal horizontal header with brand mark/wordmark, primary product
    navigation, search shortcut, and one emphasized conversion action.
-   Use quiet nav pills; active state should be clear without a
    saturated block.
-   Dropdown menus should originate from their trigger and morph/scale
    from the trigger's position.
-   Mobile: compact menu button and a clean, full-width menu surface.

### Filters and sorting

-   Compact segmented tabs/chips for categories (the page uses All,
    Essential, AI Agents, Effects, Texts, Pro).
-   Selected filter: subtle filled surface and stronger text; inactive
    filters stay quiet.
-   Sort control is secondary and should not compete with the title.
-   Changes should update content without a jarring full-page
    transition.

### Preview cards

-   Card anatomy: preview stage → title → one-line explanation → small
    action/remix link.
-   Keep the preview stage visually distinct but not overly boxed in.
-   Provide a clear hover/focus state and an obvious click target.
-   Premium-only items can use a small understated badge, not a large
    banner.
-   Avoid making every card lift dramatically; reserve motion for the
    preview itself and deliberate hover interactions.

### Buttons

-   Primary: dark ink with white text in light mode; light text on a
    raised dark surface in dark mode. Pill geometry.
-   Secondary: neutral surface or text button, low visual weight.
-   Icon buttons: consistent square hit area, clear accessible name,
    subtle hover background.
-   Press feedback: small scale/opacity change, quick and restrained.

### Inputs

-   Light mode reference: white fill, `#DCDCDC` border, 12px radius, no
    shadow.
-   Focus: visible accent ring; keep focus treatment consistent across
    keyboard and pointer.
-   Error: concise inline message plus a brief, localized shake; never
    use motion as the only error signal.

### Overlays

-   Menus, tooltips, dialogs, and panels should use origin-aware
    transitions.
-   Dialogs: fade + slight scale; backdrop fades separately.
-   Tooltips: short delay on entry, fast exit; avoid trapping pointer
    movement.
-   Toasts: rise slightly while fading in; stack predictably and dismiss
    accessibly.

## 6. Motion design language

The library showcases a broad but coherent motion vocabulary:

  -----------------------------------------------------------------------
  Pattern                 Observed example        Recommended use
  ----------------------- ----------------------- -----------------------
  Spring resize           Card resize             Dynamic cards, content
                                                  expansion

  3D number roll          Number pop-in, spinning Counters, metrics
                          counter                 

  Spring pop-in           Notification badge      Alerts and status
                                                  indicators

  Blur / cross-fade       Text states swap,       Content replacement
                          streaming text          

  Origin-aware scale      Menu dropdown, modal    Menus and dialogs

  Panel reveal            Panel reveal            Drawers and contextual
                                                  panels

  Liquid / gooey morph    Gooey plus menu         Rare expressive action
                                                  menus

  Directional slide       Page side-by-side       Navigation between
                                                  related views

  Scale + blur            Icon swap               State-changing icons

  Blur + rotate           Success check           Completion feedback

  Distance-based lift     Avatar group hover      Grouped avatars

  Spring fan-out          Card stack hover        Layered cards

  Cubic-bezier shake      Error state shake       Validation feedback

  Per-word dissolve       Input clear with        Destructive text
                          dissolve                clearing

  Pulse → cross-fade      Skeleton loader and     Loading completion
                          reveal                  

  Staggered rise          Texts reveal            Headings / short
                                                  content groups

  Sliding indicator       Tabs sliding            Tabs and segmented
                                                  controls

  Masked gradient sweep   Shimmer text            Loading / AI activity

  Delayed tooltip travel  Tooltip open/close      Contextual help

  Perspective tilt        3D tilt                 Optional tactile
                                                  preview

  Height + icon morph     Accordion               Disclosure components

  Fade + blur + scale     Toast open/close        Notifications

  SVG stroke draw         Checkbox check          Selection / completion

  Particle burst          Like button / confetti  Rare celebration
                                                  moments

  Magnetic snap           Magnetic slider         Discrete range
                                                  selection

  Smoke / dissolve        Delete with smoky       Special destructive
                          dissolve                showcase only
  -----------------------------------------------------------------------

### Motion principles

1.  **State continuity:** transform the existing object between states
    instead of replacing it abruptly.
2.  **Spatial origin:** menus and popovers should expand from the
    control that opened them.
3.  **Hierarchy:** animate the most meaningful element first; stagger
    secondary elements only when it improves comprehension.
4.  **Spring with restraint:** use spring motion for physical objects,
    cards, toggles, and draggable surfaces. Use simple easing for
    opacity and color.
5.  **Short by default:** most UI transitions should feel immediate.
    Recommended ranges: 120--180ms for micro feedback, 180--280ms for
    controls/menus, 280--420ms for larger panels or page transitions.
6.  **Avoid motion noise:** no perpetual decorative animation in normal
    resting states.
7.  **Performance:** prefer `transform` and `opacity`; avoid animating
    layout, large blur filters, `mask-position`, or expensive paint
    properties on every frame.
8.  **Reduced motion:** honor `prefers-reduced-motion`; remove spatial
    travel and spring overshoot while preserving state clarity.
9.  **Input-aware:** hover effects only where hover exists; provide
    equivalent pressed/focus states for touch and keyboard.
10. **Motion communicates meaning:** success, error, loading, and
    navigation should each have distinct but consistent motion
    signatures.

### Easing guidance

``` css
:root {
  --ease-standard: cubic-bezier(.2, .8, .2, 1);
  --ease-enter: cubic-bezier(.16, 1, .3, 1);
  --ease-exit: cubic-bezier(.4, 0, 1, 1);
  --ease-emphasized: cubic-bezier(.22, 1, .36, 1);
}
```

Use springs for interactions that imply mass or elasticity; use the
easing tokens above for conventional CSS transitions. Tune durations to
distance and hierarchy rather than applying one global duration.

## 7. Motion graphics and visual effects

-   **Shimmer:** masked gradient sweep across text or a loading surface;
    keep contrast subtle.
-   **Blur dissolve:** use a small blur range for text replacement, not
    as a persistent layer effect.
-   **3D transforms:** subtle perspective, low rotation angles, and
    cursor glare only in opt-in showcase cards.
-   **Particles/confetti:** reserve for explicit celebratory success;
    keep particle count and lifetime low.
-   **Gooey morph:** use sparingly for a cohesive cluster of related
    actions.
-   **SVG path drawing:** excellent for checkmarks and simple icon state
    transitions.
-   **Skeletons:** pulse softly, then cross-fade to content; do not
    flash.
-   **Avoid expensive filters:** do not animate blur/displacement chains
    or mask positions on large surfaces. Pre-render static effects and
    animate composited layers instead.

## 8. Accessibility and quality bar

-   WCAG AA contrast for body text and controls.
-   Visible keyboard focus in both themes.
-   All icon-only controls need accessible names.
-   Motion must not be the only source of meaning.
-   Reduced-motion mode must be tested, not merely declared.
-   Use semantic buttons/links and preserve logical focus order in
    menus/dialogs.
-   Avoid hover-only functionality.
-   Keep touch targets comfortably usable (recommended 40--44px minimum
    for primary controls).
-   Ensure animations do not block interaction or delay critical
    feedback.

## 9. Suggested CSS theme foundation

``` css
:root,
[data-theme="light"] {
  color-scheme: light;
  --bg: #fdfdfd;
  --surface: #ffffff;
  --surface-subtle: #f9f9f9;
  --text: #0d0d0d;
  --text-muted: #626262;
  --text-faint: #8a8a8a;
  --border: #dcdcdc;
  --brand: #17181c;
  --accent: #0053e3;
  --accent-soft: #e9f2fd;
}

[data-theme="dark"] {
  color-scheme: dark;
  --bg: #070707;
  --surface: #111214;
  --surface-subtle: #202124;
  --text: #f5f5f5;
  --text-muted: #a1a1aa;
  --text-faint: #73737c;
  --border: #292a2e;
  --brand: #f5f5f5;
  --accent: #7aa7ff;
  --accent-soft: rgba(122, 167, 255, .14);
}

html {
  background: var(--bg);
  color: var(--text);
  font-family: var(--font-body);
  transition: background-color 180ms ease, color 180ms ease;
}

button,
input,
select,
textarea {
  font: inherit;
}

:focus-visible {
  outline: 2px solid var(--accent);
  outline-offset: 2px;
}

@media (prefers-reduced-motion: reduce) {
  *,
  *::before,
  *::after {
    scroll-behavior: auto !important;
    animation-duration: .01ms !important;
    animation-iteration-count: 1 !important;
    transition-duration: .01ms !important;
  }
}
```

## 10. Practical implementation checklist

-   [ ] Load Saans and Inter with robust system fallbacks.
-   [ ] Build light, dark, and system theme modes from semantic
    variables.
-   [ ] Keep the page mostly monochrome; use blue only for
    links/focus/selected accents.
-   [ ] Use 4px spacing increments and consistent corner radii.
-   [ ] Build compact navigation, filter chips, sort control, preview
    cards, and remix actions.
-   [ ] Make every preview interactive but keep the surrounding chrome
    quiet.
-   [ ] Use transforms/opacity for performant transitions.
-   [ ] Use origin-aware menu/dialog motion and meaningful state morphs.
-   [ ] Add reduced-motion behavior and keyboard-accessible equivalents.
-   [ ] Test both themes at desktop, tablet, and mobile widths.
-   [ ] Check contrast, focus, hover, pressed, loading, error, and
    success states.

## 11. Source and confidence

-   Primary source: [Transitions.dev
    Library](https://transitions.dev/library.html)
-   The library page visibly exposes theme selection (Light / Dark /
    System), category filters, sort control, interactive transition
    previews, and remix actions.
-   Branding extraction identified **Saans** and **Inter**, light-theme
    colors `#FDFDFD`, `#0D0D0D`, `#17181C`, `#DCDCDC`, `#F9F9F9`,
    `#0053E3`, `#E9F2FD`, and a dark browser theme color of `#070707`.
-   Motion examples and their descriptions are catalogued directly on
    the library page.
-   Exact dark-mode component tokens, full spacing map, and all
    animation timings were not published in the extracted page data;
    values marked **Recommended** are implementation guidance, not
    verified source values.
