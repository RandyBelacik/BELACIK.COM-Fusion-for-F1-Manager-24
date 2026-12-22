# 03 — Design system: audit, token architecture, component specs

Author: Design Systems Specialist. Sources read: `src/app/globals.css`, `docs/UI_DESIGN_SYSTEM.md`, `src/components/ui/*`, `src/components/tables/*`, a grep of the whole `src/`, and the baseline screenshots. Every contrast ratio below was computed with the WCAG 2.x relative-luminance formula. The script is in the scratchpad.

## 1. Inventory of inconsistencies

**The type scale lives in arbitrary values, not tokens.** There are 147 arbitrary `text-[..]` uses across 19 distinct sizes: `text-[13px]` ×82, `[11px]` ×24, `[14px]` ×8, `[10px]` ×7, `[15px]` ×5, `[26px]` ×3, `[22px]` ×3, `[9px]` ×2, `[24px]` ×2, plus one each of 12, 12.5, 11.5, 16, 17, 18, 20, 30, 32 and 40 px. Examples:
- `ui/stat.tsx:24` `text-[22px] … tracking-[-0.01em]`
- `layout/page-header.tsx:34` `text-[22px] md:text-2xl`
- `layout/profile-hero.tsx:38` `text-[26px] md:text-[30px]`
- `site/prose.tsx:18` `[&_code]:text-[12.5px]`
- `(site)/docs/data/page.tsx:54` `text-[11.5px]`
- `tables/results-matrix.tsx:37,83` `text-[9px]` (below any legible floor)

There are six different page-title sizes: 22, 24, 26, 30, 32 and 40 px.

**Hex colours bypass tokens.**
- `ui/misc.tsx:41` `hover:bg-[#0b6283]` and `:42` `hover:bg-[#fbfaf9]`. The button hover states are not tokens.
- `layout/site-header.tsx:108` and `site/site-top-bar.tsx:9` `border-[#3a3632]` repeat `band-2` by value.
- `analysis/linked-standings.tsx:100` `bg-[#fbfaf9]` and `dashboard/page.tsx:279` `hover:bg-[#fcfbfa]` give three different "row hover/selected" whites.
- `analysis/workspace.tsx:519`: the Calculated badge mixes a **purple** `#6c3fb5` ring with `text-cyan` (teal). The colour and the text disagree, and the ring is a colour the doc says was removed.
- `workspace.tsx:252,465,466` `#7fc4dd` and `:574` `accent-[#0e7297]` duplicate the accent by value. Event colours sit at `workspace.tsx:57–64`.
- `charts/echart.tsx:40–73` copies the light palette by value (`#514c47`, `#6f6964`, `#e4e1dd`, `#cfcac4`, `#161513`, `#9a938c`). The same values recur in `hbar-chart.tsx:48,55`, `points-bar-chart.tsx:43`, `progression-chart.tsx:78` and `bar-compare-chart.tsx:63`. Charts cannot follow a theme switch.
- `analysis/coverage.tsx:30` uses `#317a45` and `#d7790f`, which are status colours that are not the `pos`/`warn` tokens.
- `layout/profile-hero.tsx:26` falls back to `#c74634` by value.
- In `globals.css`: `.console` hardcodes `#211f1d`/`#3a3632` (l.391–392), `.field-dark` uses raw `rgb(255 255 255/.x)` and `#fff` (l.158–170), `.m-p1…m-ret` mix raw hexes with `white` (l.257–274), `.pending-line` uses `#fff` (l.354), and the select chevron SVG embeds `%236f6964` (l.152).

**There is a second, untokenised dark palette made of white-alpha classes.** `text-white/50, /55, /60, /70, /75, /80`, `border-white/10, /12, /15, /20` and `bg-white/[0.07]` are used in `site-header.tsx:157`, `wordmark.tsx:33`, `command-menu.tsx:192` and `workspace.tsx:263,266,635–649`. That is six muted-text levels where there should be two. `text-white/50` on `#211f1d` is about 4.3:1 and fails AA.

**Control heights are not defined.** Buttons and fields are 32 px (`h-8`/`.field`), but page call-to-actions override them to `h-9`: `(site)/page.tsx:68,71`, `dashboard/page.tsx:315,320,325`, `upload-form.tsx:128`. The console uses `h-7` (`workspace.tsx:635,649,662`), and the `Panel` header has `min-h-10`. That gives four heights with no size prop.

**Radii are mismatched.** The scale is 2/4/6, but `.panel` and `.field` use 6 px (`radius-md`), buttons use 4 px (`rounded`), badges 2 px, `.console` 2 px, `rounded-full` appears 18 times (swatches, meters) and `rounded-[1px]` appears in `meter.tsx:23`. A 6 px field sits next to a 4 px button in the same toolbar (`data-grid.tsx:143` vs `:250`).

**Patterns are duplicated.**
- The icon button is written twice in `data-grid.tsx:249` and `:291` (identical string, plus an `open` variant), and again ad hoc in `entity-picker.tsx:47`.
- The chip (`entity-picker.tsx:40`) and the console chip (`workspace.tsx:635`) do the same job in two styles.
- The `field` label pattern `text-xs font-medium text-fg-2` is repeated in `entity-picker.tsx:94,124` and `season-select.tsx:17`.
- The checkbox `size-3.5 accent-[var(--color-accent)]` appears three times.

**Other drift.**
- `.field` has a `box-shadow` (l.128), which breaks the "no shadows" rule.
- `:focus-visible` forces `border-radius: 2px` on every element (l.79), which squares off rounded controls on focus.
- `.table-data tr:hover` mixes with literal `white` (l.209), so it breaks on any dark surface.
- `stat.tsx:5` has a stale comment ("orange is reserved").
- `metric-matrix.tsx:41` uses a "ⓘ" glyph instead of a lucide icon.
- `.table-data` rows are about 37 px comfortable and about 31 px compact. Neither matches a defined grid.

**Token names.** The tokens `--color-muted`, `--color-border` and `--color-surface` do not exist. The real set is `bg, bg-2, panel, elevated, line, line-strong, fg, fg-2, fg-3, accent, accent-dim, brand, band, band-2, cyan, pos, warn, neg, gold, silver, bronze`. Keep those names; do not add aliases.

## 2. Token architecture (Tailwind 4)

There are three layers. Only the semantic layer becomes Tailwind utilities.

1. **Primitives** go in plain `:root` custom properties (`--p-graphite-900`, `--p-teal-400` …), **not** in `@theme`. This means no `bg-graphite-900` utility exists, and nobody can bypass the semantic layer.
2. **Semantic** tokens go in `@theme` under the **existing names**. Their values are the dark (application) theme. `@theme` emits `--color-fg` on `:root`, and utilities compile to `var(--color-fg)`, so a scope that overrides `--color-fg` restyles every utility, including opacity forms (`bg-accent/10` compiles to `color-mix(… var(--color-accent) …)`).
3. **Component** tokens go in `:root` (`--btn-h`, `--row-h`, `--field-bg` …). They reference semantic tokens and are consumed by the component classes in `@layer components`.

How themes switch: dark is the default on `html`, and `.theme-light` overrides **semantic** variables directly. Do not override primitives, because a `var()` inside `@theme` resolves at `:root` and would not follow a primitive changed lower in the tree. `app/(site)/layout.tsx` wraps its tree in `<div className="theme-light" style={{colorScheme:"light"}}>` if the art director wants a light landing. Otherwise nothing changes. `html { color-scheme: dark }`.

### Semantic tokens: dark (application) vs light (landing / `.theme-light`)

| Token (existing name kept) | Dark | Light | Role |
|---|---|---|---|
| `bg` | #171B21 | #F5F4F2 | app canvas |
| `bg-2` → sunken | #13171C | #FFFFFF | wells, chart plot area, code |
| `panel` | #1C2128 | #FFFFFF | panels, table body |
| `elevated` | #232932 | #F1EFED | table header, hover fill, toolbar |
| `selected` *(new)* | #22333C | #E4F1F7 | selected row/tab/segment fill |
| `band` | #12161B | #312D2A | top bar |
| `band-2` | #232932 | #3A3632 | top bar hover / divider |
| `line` | #2B323C | #E4E1DD | hairlines (decorative, 1.25:1) |
| `line-strong` | #3C4552 | #CFCAC4 | panel outlines, dividers |
| `control` *(new)* | #606A7A | #8F8780 | input/checkbox border, **3:1 rule** |
| `fg` | #E6E9ED | #161513 | primary text |
| `fg-2` | #B4BCC7 | #514C47 | secondary text, table headers |
| `fg-3` | #97A1AE | #6F6964 | muted text, units, hints |
| `fg-disabled` *(new)* | #6B7584 | #A39C95 | disabled (exempt from AA) |
| `accent` | #4FB6D2 | #0E7297 | links, focus, sort marker, active tab |
| `accent-fill` *(new)* | #1A7A96 | #0E7297 | primary button fill |
| `accent-fill-hover` *(new)* | #17738E | #0B6283 | primary hover (replaces `#0b6283`) |
| `accent-dim` | #233640 | #E4F1F7 | accent-tinted backgrounds |
| `brand` | #E25A45 | #C74634 | wordmark dot, active nav marker only |
| `pos` / `warn` / `neg` | #7CC47F / #E2A54A / #F2836F | #3F6E1B / #965509 / #C2341F | status |
| `cyan` (fastest lap / sprint marker) | #B9A3FF | #245D63 | events; also "Calculated" on dark |
| `gold` / `silver` / `bronze` | #E3B341 / #B4BDC8 / #D6925F | unchanged | P1–P3 |

Remove `--shadow-panel`. Keep `--shadow-raised: 0 12px 32px -8px rgb(0 0 0/.55)` for menus and dialogs only. On dark, also give floating layers a `line-strong` border and `elevated` fill.

### Contrast (text on the dark surfaces, computed)

| Text | bg #171B21 | panel #1C2128 | elevated #232932 | selected #22333C |
|---|---|---|---|---|
| fg | 14.19 | 13.29 | 12.02 | 10.73 |
| fg-2 | 9.02 | 8.45 | 7.64 | 6.81 |
| fg-3 | 6.60 | 6.18 | 5.59 | 4.99 |
| accent | 7.37 | 6.90 | 6.24 | 5.57 |
| pos / warn / neg | 8.28 / 7.99 / 6.79 | 7.75 / 7.49 / 6.36 | 7.01 / 6.77 / 5.75 | 6.25 / 6.04 / 5.13 |
| cyan (violet) | 8.02 | 7.51 | 6.79 | 6.06 |
| gold / silver / bronze | 8.88 / 9.10 / 6.70 | 8.32 / 8.52 / 6.27 | — | — |

Other checks:
- White on `accent-fill` #1A7A96 is 4.92, and on hover #17738E it is 5.41.
- The `control` border #606A7A is 2.96 on panel and 3.16 on bg. This passes 1.4.11 together with the `elevated` field fill, which is the second cue.
- The focus ring (accent) is 6.90 on panel.
- Brand red is 4.46 on panel, which is fine because it is never used as text.
- Badge text on its own 12 % tint: pos 6.11, warn 5.99, neg 5.23, accent 5.35.

On light, the current values stay as documented: fg-3 is 5.41 on white and 4.72 on elevated, and accent is 5.42/4.73. Note that the light `line-strong` #CFCAC4 is only 1.63:1 on white, so light-mode inputs must use `control` #8F8780 (3.53).

**Results matrix on dark.** Change each class to `color-mix(in oklab, <hue> 26%, var(--color-panel))`, using the existing hues. Body fg on the tints is 7.14–7.89 and the fg-2 sprint superscript is 4.54–5.01. Raise the superscript from 9 px to 10 px.

**Team colours.** In the dark shell every team colour goes through `onDark()`. Replace all `onLight()` calls with a `teamColor()` that reads the active theme. Charts read colours from CSS variables at mount (`getComputedStyle`) instead of the constants in `echart.tsx:40`.

### Component tokens

`--ctl-h-sm: 28px; --ctl-h: 32px; --row-h-compact: 32px; --row-h: 40px; --panel-head-h: 40px; --radius-ctl: 4px; --radius-panel: 4px; --radius-float: 6px; --tag-h: 18px`.

The radius rule: 4 px for controls and panels, 6 px only for floating layers, 2 px for tags, and `rounded-full` only for swatch bars and meters. Change `.panel` from 6 px to 4 px.

## 3. Component specs

All transitions are `background-color, border-color, color 120ms var(--ease-out)`, and they are off under reduced motion. Focus is always `outline: 2px solid var(--color-accent); outline-offset: 2px` with no radius override. Inside dense tables use an inset outline (`-2px`).

**Button.** Sizes are `sm` 28 px (padding-x 10, text 12/16, icon 14) and `md` 32 px (padding-x 12, text 13/20, icon 16). The 36 px CTA overrides go away; on the landing, use `md` with padding-x 16. Weight is 500 and the radius is 4.

| State | primary | secondary | ghost |
|---|---|---|---|
| default | bg accent-fill, text #FFF | bg elevated, border line-strong, text fg | transparent, text fg-2 |
| hover | accent-fill-hover | border control, bg #2A313B | bg elevated, text fg |
| active | bg #146479 | bg selected | bg selected |
| selected (toggle) | — | border accent, text accent, bg accent-dim | text accent, bg accent-dim |
| disabled | bg elevated, text fg-disabled, no border, `cursor:not-allowed` (not opacity) | same | text fg-disabled |
| loading | keep the width, replace the icon with a 14 px `Loader2` spinner, set `aria-busy`, ignore clicks | same | same |

The icon button is a square `size-7`/`size-8` ghost and always has `aria-label` and `title`. Make it one `IconButton` in `ui/` that replaces `data-grid.tsx:241` and `:284`.

**Field / select (`.field`).**
- Height: 32 px (`.field-sm` 28 px). Fill: elevated. Border: 1 px `control`. Radius: 4. Text: 13 px fg. Placeholder: fg-3.
- Hover: border fg-3.
- Focus-visible: border accent plus `0 0 0 1px var(--color-accent)` (a ring, not a glow).
- Invalid (`aria-invalid`): border neg, with a message below it in 12 px neg.
- Disabled: fill bg, text fg-disabled, border line-strong.
- Active filter (has value): text accent and border accent. This replaces `data-grid.tsx:152`.
- The chevron SVG uses `currentColor` via `mask-image`, not a hardcoded hex.
- `.field-dark` is deleted because the shell is now dark.

**Tabs (`SubNav`).**
- Height 40 px, text 13 px/500 fg-2, horizontal padding 12, bottom border `line`.
- Hover: fg.
- Selected: fg plus a 2 px accent underline flush to the border, `aria-current="page"`.
- Focus: inset outline.
- Disabled tabs do not exist; hide the route instead.

**Segmented control** (density, chart type, scope ≤ 4 options).
- Group: 28 px high, 1 px `line-strong` border, radius 4, `role="radiogroup"`.
- Segment: padding-x 10, 12 px/500 fg-2, separated by a 1 px `line`.
- Hover: bg elevated.
- Selected: bg selected, text fg, and a 1 px inset accent ring on the selected segment only.
- Arrow keys move the selection.

**Table (`.table-data`).**
- Header: height 32, bg elevated, 12 px/600 fg-2, sentence case, sticky, bottom border `line-strong`.
- Body rows: 40 px comfortable, 32 px compact, set by the height of `td` (13 px/20 text, padding-x 12). Rows have a 1 px `line` bottom border. Zebra striping is off.
- Hover: bg `color-mix(in oklab, #fff 3.5%, var(--color-panel))`, which is #242930. Drop the left accent bar on hover.
- Selected / linked (`aria-selected`): bg selected plus a 2 px inset accent bar on the first cell. This replaces `bg-[#fbfaf9]`.
- Sorted column: the header text is fg and gets a 12 px `ArrowUp`/`ArrowDown` in accent. Unsorted sortable columns show the icon only on hover or focus, which removes the current 40 %-opacity icon on every header. Keep `aria-sort`.
- Numeric cells: `.r` + `.num`. Both header and cell align right, with no unit text in the cell (the unit goes in the header). The rank column is 40 px wide and right-aligned in fg-3, with P1–P3 shown in gold/silver/bronze.
- Missing values: "—" in fg-3.
- Empty: one row, 48 px top padding, centred fg-3 text and a link to reset.
- Loading: 8 skeleton rows at the active row height.

**Badge / provenance tag.**
- Height 18, padding-x 6, 11 px/500 text, radius 2, 1 px border, fill at 12 % of the hue.
- Tones: neutral, accent, pos, warn, neg.
- **Measured**: border `control`, text fg-2, no fill, solid border.
- **Calculated**: text cyan (#B9A3FF on dark), border at 45 % cyan, 12 % fill, and a **dashed** border.
- The solid vs dashed border is a non-colour cue, so it satisfies 1.4.1. This replaces `workspace.tsx:519`.
- Fixture uses warn and must stay.

**Panel.**
- `section.panel`: bg panel, 1 px `line-strong` border, radius 4.
- Header: 40 px, padding-x 12, bottom border `line`, title 13 px/600 fg, subtitle 12 px fg-3 on the same line when it fits.
- Toolbar (optional row under the header): 44 px, bg panel, controls `sm`, bottom border `line`.
- Body padding is 16, or 0 with `flush`.
- `panel-link` hover: border `control`.
- Do not nest panels.

**Stat.**
- Label: 12 px/500 fg-2.
- Value: 20 px/600 `.num`, line-height 28, no tracking.
- Unit: 12 px fg-3 with a 4 px gap.
- Hint: 12 px fg-3.
- Tone colours only the value.
- `StatStrip` uses dividers in `line` and no inner cards.
- A missing value is "—" in fg-3, never 0.

**Empty state.** It is left-aligned inside its panel, not centred with a big icon. It has a 13 px/600 title, 13 px fg-2 body (max 60ch) and one secondary `sm` button for the next action. Use the 16 px icon only where the icon names the object type.

**Skeleton.** The block colour is `elevated`. The shimmer is a band of `color-mix(#fff 4%, elevated)`, 1.4 s, off under reduced motion, radius 2. Text lines are 10 px high and a table skeleton matches the row height. The container gets `role="status"`.

**Tooltip.**
- Surface: bg elevated, 1 px `line-strong` border, radius 4, padding 6×8, 12/16 fg text, max-width 280 px.
- Timing: shows after 400 ms on hover or immediately on focus, closes on Escape.
- ECharts tooltips use the same tokens, with `.num` values right-aligned in a 2-column grid.
- Do not use a native `title` for definitions that matter (for example the metric hints at `metric-matrix.tsx:39`).

**Menu.**
- Surface: bg elevated, border `line-strong`, radius 6, `--shadow-raised`, padding 4, min-width 200.
- Item: 32 px, padding-x 8, 13 px fg, 16 px icon in fg-3.
- Hover / keyboard highlight: bg selected.
- Checked: a 14 px check in accent.
- Disabled: fg-disabled.
- Group label: 12 px/600 fg-3, sentence case.
- Separator: 1 px `line` with 4 px margins.
- Uses the `pop` animation at 150 ms.

## 4. Typography roles

| Role | Size / line / weight | Family |
|---|---|---|
| Display (landing h1) | 40/44, 600, −0.02 em; 32/36 below md | UI sans |
| Page title | 20/28, 600 | UI sans |
| Section / panel title | 13/20, 600 | UI sans |
| Body / table cell | 13/20, 400 | UI sans |
| Prose (docs, landing copy) | 15/24, 400, max 72ch | UI sans |
| Label / header / meta | 12/16, 500 (headers 600) | UI sans |
| Tag / legend | 11/16, 500 | UI sans (11 px floor; remove 9 and 10 px) |
| KPI value | 20/28, 600, `.num` | UI sans |
| Identifiers | 12/16 (in tables 11/16), 500 | Mono |

Add these to `@theme` as `--text-xs: 11px, --text-sm: 12px, --text-base: 13px, --text-md: 15px, --text-lg: 20px, --text-xl: 32px, --text-2xl: 40px`, with matching `--line-height` values. Then replace every `text-[..]`. Overriding the Tailwind default names means `text-sm`/`text-xs` already in the code map onto the new scale with minimal churn. Check `text-sm` uses after the change.

**Mono** is for identifiers and machine values only: driver codes, file names, hashes, slugs, adapter ids, import references and code blocks. It is never used for labels, headers, units or ordinary numbers.

**Numbers** use the UI sans with `.num` (`tabular-nums`, plus `"zero"` if the family has a slashed zero) and are right-aligned in every table and readout. Signed deltas use a real minus (U+2212), as `standings.tsx:42` already does.

**Families.** Name them through `--font-ui` and `--font-data`, and the art director picks the families. The constraint is a sans with true tabular figures and a distinct 1/l/I, loaded via `next/font/google` (for example IBM Plex Sans with IBM Plex Mono, or keep Geist and Geist Mono through `next/font/google` instead of the `geist` package in `app/layout.tsx:2–3`).

**Rules.** Use sentence case everywhere, no letter-spaced uppercase, and only weights 400, 500 and 600. 700 appears only for the pole marker in the results matrix.
