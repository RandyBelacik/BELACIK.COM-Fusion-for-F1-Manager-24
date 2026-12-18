# 04 — Frontend implementation plan (Frontend Design Engineer)

Repo studied read-only at commit `7c0c393`. Next 16.5.3, Tailwind 4.3, ECharts 6.1 (SVG renderer), React 19.3.
Hex values below are working proposals that make the snippets complete; the art director's palette replaces them one for one.

## 1. Plan: a full re-skin with the fewest edits

**Leverage points.** Components use design tokens almost everywhere, so most of the re-skin happens in one file.

| Lever | Reach | Files |
|---|---|---|
| `@theme` colour tokens in `src/app/globals.css` | about 800 utility uses (`text-fg*` about 340 across fg/fg-2/fg-3, `border-line*` 92, `text/bg-accent` 63, `panel` 21, `elevated` 27, status tones 70+) | 1 |
| Component classes in `globals.css` (`.panel`, `.field`, `.table-data`, `.matrix`, `.skeleton`, `.console`) | every Panel (28 files), DataGrid, tables, inputs | same file |
| `chartTheme` and `baseOption()`/`axisStyle()` in `src/components/charts/echart.tsx` | all 7 chart components and `box-plot.tsx` | 1 |
| `SERIES_COLORS` in `src/components/charts/palette.ts` | charts and server tables | 1 |
| `onLight()` → `onDark()` swap (`src/lib/color.ts`) | team colours on every swatch and chart | 12 importers (mechanical) |
| Font loading in `src/app/layout.tsx` and the `--font-*` tokens | everything | 2 |

`Badge`, `FixtureBadge`, `StatusBadge`, `FixtureBanner`, `Stat`, `Meter`, `Panel`, `PageHeader` and `DataGrid` need **no edits**. They use only token utilities with opacity modifiers (`bg-warn/[0.07]`, `border-accent/40`). Tailwind 4 compiles these to `color-mix(in oklab, var(--color-warn) 7%, transparent)`, so they follow any variable override.

**Estimate.** About 22 files for a token-correct dark app shell: globals.css, root layout, (app) layout, echart.tsx, palette.ts, color.ts, the 12 `onLight` importers (an import rename only), plus workspace.tsx, misc.tsx, linked-standings.tsx, dashboard/page.tsx and coverage.tsx for hard-coded hex values. The landing rebuild is separate: `(site)/page.tsx`, `(site)/layout.tsx`, `site-top-bar.tsx`, `site-public-footer.tsx`, and new screenshots in `public/screens/*.png`. The current screenshots show the light UI and will be wrong after the re-skin.

**Hard-coded light-theme assumptions (complete list from a grep of `src/`):**

- `src/app/globals.css`
  - `html { color-scheme: light }`
  - `.field` box-shadow `rgb(22 21 19 / .04)`
  - the `select.field` chevron SVG has its stroke baked in as `%236f6964` (invisible on dark)
  - `.table-data tbody tr:hover` mixes with `white`
  - `.m-p1 … .m-ret` all use `color-mix(…, white)` (light-only matrix tints)
  - `.pending-line::after` uses `#fff`
  - `--shadow-raised` is tuned for light
  - `.console` uses `#211f1d`/`#3a3632`/`#fff`
  - `.field-dark` and `.kbd-dark` are white-alpha special cases
- `src/components/ui/misc.tsx:41-42`: hover colours `bg-[#0b6283]`, `hover:bg-[#fbfaf9]`, and `text-white` on the primary button.
- `src/components/analysis/linked-standings.tsx:100`: `bg-[#fbfaf9]` (selected row).
- `src/app/(app)/(championship)/dashboard/page.tsx:279`: `hover:bg-[#fcfbfa]`.
- `src/components/analysis/coverage.tsx:30`: inline `#317a45` / `#d7790f`. Replace with `var(--color-pos)` / `var(--color-warn)`.
- `src/components/layout/profile-hero.tsx:26`: fallback `#c74634`.
- `src/app/(app)/teams/[id]/page.tsx:181` and `charts/hbar-chart.tsx:48`, `points-bar-chart.tsx:43`: fallback `#0e7297`.
- Chart label literals `#514c47`:
  - `hbar-chart.tsx:55`
  - `bar-compare-chart.tsx:63`
  - `progression-chart.tsx:78`
  - `bar-compare-chart.tsx:36` shadow `rgba(22,21,19,.04)`
- `src/components/charts/echart.tsx:39-74`: `chartTheme` (all light hex values) and the tooltip `#ffffff`/`#cfcac4`/`#161513`/`#9a938c`.
- `onLight()` importers (12):
  - `ui/misc.tsx` (TeamSwatch, 22 files use it)
  - `race/race-summary.tsx`
  - `layout/profile-hero.tsx`
  - 6 chart files
  - `teams/[id]/page.tsx`
  - `(championship)/races/page.tsx`
  - `analysis/workspace.tsx:826`
- `src/app/(app)/(analysis)/analysis/workspace.tsx`:
  - a separate dark theme object `C` (69-72) and marker colours (57-64)
  - `ring-[#7fc4dd]` (252)
  - white alphas (235-266, 338, 377-384, 405, 450-480, 609-648)
  - tooltip HTML with inline `rgba(255,255,255,.55)` (494, 504)
  - **the provenance chip at 519 mixes with `white`** (light-only)
  - `accent-[#0e7297]` checkbox (574)
- `site-header.tsx:108`, `site-top-bar.tsx:9`: `border-[#3a3632] bg-band text-white`. The header assumes "dark band on a light page". In a dark app the band must become the darkest layer.
- `command-menu.tsx:187-192`: white-alpha trigger designed for the band. This is fine, but it is the only control styled for its container.
- `SeasonSelect tone="dark"` and `Wordmark tone="dark"`: tone props that hard-code white. Once the whole app is dark, the `tone` prop should go and the components should use tokens.
- `src/app/not-found.tsx` renders under the root layout only, so it stays light unless it is wrapped as well.
- `src/app/icon.svg` uses fill `#2b2724`. It works on both themes and needs no change.

## 2. Dark app group, free (site) pages

Tailwind 4 `@theme` (not `@theme inline`) emits `--color-*` on `:root`, and utilities compile to `var(--color-*)`. Re-declaring the variables on a subtree therefore re-themes every utility below it. This works with the current setup; check the compiled CSS for `background-color: var(--color-panel)` to confirm. Two details matter:

- Add `static` (`@theme static { … }`) so every token is emitted even when no utility uses it. JS and inline `var()` references (for example `var(--color-pos)` in coverage.tsx) otherwise depend on pruning.
- Theme only `screen`, so printing falls back to the light tokens automatically.

`src/app/(app)/layout.tsx`: wrap the existing tree and keep the Suspense boundaries exactly as they are.

```tsx
return (
  <div data-theme="dark" className="flex flex-1 flex-col bg-bg text-fg">
    <Suspense fallback={<SiteHeaderView pathname="" />}><SiteHeader /></Suspense>
    <Suspense fallback={null}><FixtureBanner /></Suspense>
    <main id="main" className="mx-auto w-full max-w-[1440px] flex-1 px-4 py-6 md:px-6 md:py-8">{children}</main>
    <SiteFooter />
  </div>
);
```

`globals.css` additions:

```css
@media screen {
  [data-theme="dark"] {
    color-scheme: dark;
    --color-bg: #0f1216;       --color-bg-2: #13171c;
    --color-panel: #161a20;    --color-elevated: #1c2128;
    --color-line: #262c34;     --color-line-strong: #343c46;
    --color-fg: #e6e9ed;       --color-fg-2: #aab2bd;   --color-fg-3: #7d8691; /* 4.7:1 on panel */
    --color-accent: #4fb3d9;   --color-accent-dim: #12303d;
    --color-accent-hover: #74c4e3;
    --color-panel-hover: #1a1f26;
    --color-brand: #e25a45;
    --color-band: #0b0d10;     --color-band-2: #1a1f26;
    --color-cyan: #5fc9c3;     --color-pos: #6cc287;  --color-warn: #e0a03c;  --color-neg: #f07560;
    --color-gold: #e3bf55;     --color-silver: #b4bcc6;  --color-bronze: #d0956a;
    --shadow-raised: 0 12px 32px -8px rgb(0 0 0 / 0.6);
    --matrix-base: var(--color-panel);
    --chevron: url("data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 16 16' fill='none' stroke='%237d8691' stroke-width='1.6' stroke-linecap='round' stroke-linejoin='round'%3E%3Cpath d='m4.5 6.5 3.5 3.5 3.5-3.5'/%3E%3C/svg%3E");
  }
}
/* The page canvas and overscroll area follow the app group; :has updates on client navigation. */
@media screen { html:has([data-theme="dark"]) { background: #0f1216; color-scheme: dark; } }
```

Light defaults for the new variables go in `:root`: `--color-accent-hover: #0b6283; --color-panel-hover: #fbfaf9; --matrix-base: white;` with the current chevron. Then make five replacements: `white` → `var(--matrix-base)` in `.m-*` and the row hover; `background-image: var(--chevron)` in `select.field`; `.field` box-shadow → `none` under the dark theme; `.pending-line::after` `#fff` → `var(--color-fg)`. Replace the misc/linked-standings/dashboard hex values with `hover:bg-accent-hover` and `bg-panel-hover`. Lower the matrix tint percentages for dark (for example `#e9c46a 24%` on the panel) and re-check them with the existing contrast note (body text ≥ 12.5:1 is impossible on mid tints; aim for ≥ 7:1).

**Console.** The whole app is now dark, so `.console` must not just repeat the page. Make it one step **deeper**, not a separate palette: `.console { background: var(--color-band); border: 1px solid var(--color-line-strong); border-top: 2px solid var(--section); color: var(--color-fg); }`. Then delete `.field-dark`/`.kbd-dark` and the `tone="dark"` variants once the tokens cover them.

(site) pages stay on the `:root` tokens, or get their own `[data-theme="site"]` block on the `(site)/layout.tsx` wrapper. Custom properties inherit through the DOM, including `<dialog>` in the top layer, so the command menu takes the app tokens. There are no portals (`createPortal` is not used).

## 3. Fonts (next/font/google, per `node_modules/next/dist/docs/app/api-reference/components/font.md`)

The family is the art director's decision. The code below uses Archivo (variable, `wght` plus a `wdth` axis for condensed figures and headings) and IBM Plex Mono (static, so weights are required) as placeholders. Variable fonts need no `weight`. `display: "swap"` and `adjustFontFallback: true` are the defaults; the latter generates a metric-matched local fallback, which is what prevents layout shift.

```tsx
// src/app/layout.tsx
import { Archivo, IBM_Plex_Mono } from "next/font/google";
const ui = Archivo({ subsets: ["latin", "latin-ext"], axes: ["wdth"], variable: "--font-ui" });
const mono = IBM_Plex_Mono({ subsets: ["latin", "latin-ext"], weight: ["400", "500"], variable: "--font-code" });
<html lang="en" className={`${ui.variable} ${mono.variable}`}>
```

```css
@theme static {
  --font-sans: var(--font-ui), ui-sans-serif, system-ui, sans-serif;
  --font-mono: var(--font-code), ui-monospace, "SFMono-Regular", monospace;
}
```

- `latin-ext` is required: Slovak diacritics (ľ, š, č, ž, ť, ď, ň) appear in the thesis/about pages and in driver names.
- **Keeping Geist as a fallback.** Only list `var(--font-geist-sans)` if `GeistSans.variable` is still on `<html>`. An undefined `var()` makes the whole `font-family` declaration invalid at computed-value time, and the text falls back to the browser default (serif). The same trap applies to `chartTheme.font` (`echart.tsx:44-45`) and the workspace axis font (`workspace.tsx` "var(--font-geist-mono), monospace"). Change those to `var(--font-sans)` / `var(--font-mono)`. I recommend dropping Geist: the generated fallback already covers load failure, and Geist would add a preload.
- If (site) uses a different display face, call its loader in `(site)/layout.tsx` and put `.variable` on that layout's wrapper. Fonts declared in a nested layout are preloaded only for that segment.
- Body uses `font-feature-settings: "ss01", "cv11"`. Those are Geist/Inter features and should be removed or replaced with the new family's own. `.num` needs `tnum`: check that the chosen family has it, or tables will not align.
- Fonts are fetched at **build time**. Run `npm run build` once in CI/Vercel. A sandbox behind a proxy can fail the fetch.

## 4. ECharts on dark

Today, charts are client components that call `baseOption()`/`axisStyle()`, which read the light constants in `chartTheme`. Series use `onLight(team.color)`, falling back to the Redwood `SERIES_COLORS`. The analysis workspace keeps its own white-alpha `C` theme and uses `onDark()`. ECharts writes colours into SVG presentation attributes, where `var()` does not resolve, so the values must be literal hex.

Changes:

1. `echart.tsx`: one theme for the app, with values matching the tokens.
   ```ts
   export const chartTheme = { text: "#aab2bd", muted: "#7d8691", line: "#262c34", axis: "#343c46",
     tooltipBg: "#1c2128", tooltipBorder: "#343c46", tooltipText: "#e6e9ed", pointer: "#7d8691",
     font: "var(--font-sans)", mono: "var(--font-mono)" };
   ```
   Tooltip `extraCssText: "border-radius:4px;box-shadow:0 12px 28px -10px rgba(0,0,0,.6)"`. Split lines `[3,3]` in `line`; the axis line in `axis`. The bar-compare `shadowStyle` becomes `rgba(255,255,255,0.04)`.
2. Replace the literal `#514c47` label colours (hbar, bar-compare, progression) with `chartTheme.text`, and the fallback `#0e7297` with the accent hex.
3. `workspace.tsx`: delete `C` and import `chartTheme`. Keep the marker colours (they already target dark), and make the provenance chip `bg-[color-mix(in_oklab,#6c3fb5_22%,var(--color-panel))] text-[#c3a8f0]`.
4. `palette.ts`: the Redwood palette includes `#4e4137`, `#58316e`, `#83401e` and `#245d63`, which disappear on `#161a20`. Proposed dark set, each ≥ 3:1 on the panel colour (validate with the dataviz skill's checker):
   `#5aa9e6 #f2a541 #4cc9a6 #e07a8f #a68cf0 #d4c35a #6fd0e6 #e8865a #8fbf6a #c9a0dc #9aa7b4 #d96f6f`.
5. `color.ts`: `onDark` lightens only below luminance 0.12, which gives about 2.8:1 on `#161a20` and fails WCAG 1.4.11. Raise the threshold to **0.14** (about 3.1:1). Then swap all 12 `onLight` imports to `onDark`, or add `export const teamColor = onDark` and import that, so a later light theme needs one edit.
6. If (site) ever embeds a live chart, pass a theme argument to `baseOption(theme)`. Not needed now: no chart renders in (site).

## 5. Risks

- **Hydration / flash.** The theme is decided by route group on the server, so there is no toggle, no `localStorage`, no client script and no mismatch. Do not add a user theme switch now; it would need a pre-hydration script (see `guides/preventing-flash-before-hydration.md`).
- **Cache Components.** The wrapper `<div>` is static markup, so the static shell and partial prefetch are unaffected. Never derive the theme from `cookies()`/`headers()` in a layout: that makes the shell dynamic and breaks partial prefetching. Keep `SiteHeader` and `FixtureBanner` inside their existing Suspense boundaries (FixtureBanner awaits `connection()`). Every `PageSkeleton` uses `.skeleton`, which follows the tokens automatically; check that its shimmer is visible on dark (panel → elevated is subtle and may need `--color-line`).
- **Print.** There is no print CSS today. With the `@media screen` scoping above, printouts use light tokens. Chart SVGs keep the dark-theme greys, so axis labels print faint. This is acceptable, or add `@media print` overrides for `svg text { fill: #333 }`. CSV export (DataGrid) carries data only and is unaffected.
- **Reduced motion.** The existing `prefers-reduced-motion` block covers skeleton, bars, menus and dialogs. ECharts animations (700 ms) are **not** disabled. Add `animation: !matchMedia("(prefers-reduced-motion: reduce)").matches` in `baseOption()`; it runs client-side only, so it is safe. Any new landing motion must join the same block.
- **Accessibility.**
  - Re-check every status tone on `--color-panel` *and* on its own `/10` tint (badges).
  - The FixtureBanner text uses `text-warn` on `warn/7%`, so `#e0a03c` must stay ≥ 4.5:1 there.
  - The focus ring `outline: 2px solid var(--color-accent)` stays visible.
  - Selection colour: `accent 40%` on dark can hide text, so reduce it to 30%.
  - The `brand` red is only for the dot and the active marker; never use it for text.
  - The header band and page must differ by more than a luminance hair: give the header `border-b border-line`.
- **Screenshots and docs.** `public/screens/*` and `docs/UI_DESIGN_SYSTEM.md` ("Oracle Redwood light", "Geist") become wrong. Per CLAUDE.md, the docs and the CLAUDE.md "Important decisions" bullets on the UI/Redwood/`onLight` must be updated in the same PR.
