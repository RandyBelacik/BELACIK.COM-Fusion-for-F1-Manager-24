"use client";

import Link from "next/link";
import { useMemo, type CSSProperties, type ReactNode } from "react";
import clsx from "clsx";
import { Badge } from "@/components/ui/badge";
import { PositionCell, TeamSwatch } from "@/components/ui/misc";
import type { PanelLevel } from "@/components/ui/panel";
import { fmtDate, fmtGap, fmtLapTime, fmtMoney, fmtNumber, fmtPercent, fmtPoints, fmtSeconds, fmtSigned } from "@/lib/format";
import { teamColor } from "@/lib/color";
import { standsOut } from "@/lib/analytics/best";
import { DataGrid, type GridAction, type GridColumn } from "./data-grid";
import type { Sort, SortDir } from "./sortable";

/**
 * A table described by plain data, so any server component can use the full grid (sorting, columns, widths, CSV,
 * selection) without writing a client component. Cells hold raw values; `format` turns them into text once,
 * which keeps one precision per column.
 */
export type CellFormat =
  | "text"
  | "int"
  | "dec1"
  | "dec2"
  | "dec3"
  | "points"
  | "pct"
  | "pct1"
  | "signed"
  | "signed1"
  | "signed2"
  | "signed3"
  | "money"
  | "signedMoney"
  | "lap"
  | "sec2"
  | "sec3"
  | "gap"
  | "pos"
  | "date";

const FORMAT: Record<Exclude<CellFormat, "text" | "pos">, (v: never) => string> = {
  int: (v: number) => fmtNumber(v),
  dec1: (v: number) => fmtNumber(v, 1),
  dec2: (v: number) => fmtNumber(v, 2),
  dec3: (v: number) => fmtNumber(v, 3),
  points: (v: number) => fmtPoints(v),
  pct: (v: number) => fmtPercent(v, 0),
  pct1: (v: number) => fmtPercent(v, 1),
  signed: (v: number) => fmtSigned(v, 0),
  signed1: (v: number) => fmtSigned(v, 1),
  signed2: (v: number) => fmtSigned(v, 2),
  signed3: (v: number) => fmtSigned(v, 3),
  money: (v: number) => fmtMoney(v),
  signedMoney: (v: number) => (v > 0 ? "+" : "") + fmtMoney(v),
  lap: (v: number) => fmtLapTime(v),
  sec2: (v: number) => fmtSeconds(v, 2).replace(" s", ""),
  sec3: (v: number) => fmtSeconds(v, 3).replace(" s", ""),
  gap: (v: number) => fmtGap(v),
  date: (v: string) => fmtDate(v),
};
/** The same text a cell shows. */
export function formatCell(v: string | number | boolean | null | undefined, format: CellFormat = "text"): string {
  if (v == null || v === "") return "—";
  if (format === "text" || format === "pos") return String(v);
  return (FORMAT[format] as (x: unknown) => string)(v);
}

type Primitive = string | number | boolean | null | undefined;
export type RichCell = {
  /** Raw value: sorted, exported, formatted. */
  v: Primitive;
  /** Text to show instead of the formatted value. */
  t?: string;
  /** Quiet second part, e.g. a sample size. */
  sub?: string;
  href?: string;
  /** Team colour tick in front. */
  color?: string | null;
  tone?: "pos" | "neg" | "warn" | "best" | "mute" | "strong";
  /** Sequential fill 1–5, or diverging fill −2…2. The value is always printed on it. */
  heat?: number;
  div?: number;
  /** Units used out of a limit, one mark each; those beyond the limit are red. */
  pips?: { used: number; limit: number };
  /** Bar behind the figure, 0–1. */
  bar?: number;
  badge?: string;
  /** What stands in the badge where the table is narrow. */
  badgeShort?: string;
  title?: string;
  /** The value is a lower limit, and why: a small plus stands behind it. */
  least?: string;
  /** Where a value lies among all of its kind, each from 0 (worst) to 1 (best). `label` says it in words. */
  strip?: { field: number[]; own: number; ownColor?: string; rival?: number; label: string };
  /** From where to where a rate may lie, with the rate itself as a mark and that of the whole field as a line, each from 0 to 1. */
  span?: { from: number; to: number; at: number; field: number; most: number; color?: string | null; label: string };
  /** A building as storeys: as many as it has levels, as bright as it is in repair (0 to 1). */
  storeys?: { of: number; lit: number | null; color?: string | null };
  /** Every race in its order, one mark each: how high it stands is the place, a dot at the foot a race that was not finished. */
  trace?: { races: number; last: number; marks: readonly (readonly [race: number, place: number])[]; color?: string | null; label: string };
};
export type StatCell = Primitive | RichCell;

export type StatColumn = {
  key: string;
  label: string;
  format?: CellFormat;
  align?: "left" | "right";
  title?: string;
  /** Marks the best value in purple when at least two values differ at the shown precision. */
  better?: "high" | "low";
  priority?: 1 | 2 | 3;
  hidden?: boolean;
  firstDir?: SortDir;
  /** Quieter text for supporting columns. */
  mute?: boolean;
  strong?: boolean;
  /** Longest width of a text column, e.g. "18rem"; longer text is cut and shown in full on hover. */
  max?: string;
  /** A picture of values that other columns hold; it cannot be sorted or exported. */
  noExport?: boolean;
  /** Offer a filter with every value of the column. */
  filter?: string;
};
export type StatRow = { id: string | number; href?: string; cells: Record<string, StatCell>; className?: string };

const LEADING = ["pos", "round"];
/** What can be shown as a length, and what is a number without being an amount. */
const BEAMS = new Set<CellFormat>(["int", "dec1", "dec2", "dec3", "points", "pct", "pct1", "money", "signed", "signed1", "signed2", "signed3", "signedMoney"]);
const UNMEASURED = new Set(["number", "no", "age", "year", "season", "until", "round", "laps"]);
const tintOf = (r: StatRow) => { for (const c of Object.values(r.cells)) { const color = rich(c).color; if (color) return teamColor(color); } return null; };
const rich = (c: StatCell): RichCell => (c !== null && typeof c === "object" ? c : { v: c });
const TONE = { pos: "text-pos", neg: "text-neg", warn: "text-warn", best: "best", mute: "text-fg-3", strong: "font-semibold" } as const;
const DIV = ["div-neg2", "div-neg1", "div-mid", "div-pos1", "div-pos2"];

export function StatTable({
  id,
  title,
  subtitle,
  headActions,
  level,
  source,
  columns,
  rows,
  noun = ["row", "rows"],
  sort = null,
  search,
  toggles,
  actions,
  maxHeight,
  pinFirst,
  empty,
  label,
}: {
  id: string;
  title?: ReactNode;
  subtitle?: ReactNode;
  headActions?: ReactNode;
  level?: PanelLevel;
  source?: ReactNode;
  /** The first column identifies the row; a position or round may stand in front of it. */
  columns: StatColumn[];
  rows: StatRow[];
  noun?: [string, string];
  sort?: Sort;
  /** Placeholder of a search field over all text cells. */
  search?: string;
  /** Checkboxes that keep only rows with a value in `column`. */
  toggles?: { column: string; label: string; defaultOn?: boolean }[];
  actions?: GridAction[];
  maxHeight?: string;
  pinFirst?: boolean;
  empty?: string;
  label?: string;
}) {
  const grid = useMemo<GridColumn<StatRow>[]>(
    () => {
      const identity = LEADING.includes(columns[0]?.key) ? 1 : 0;
      return columns.map((c, ci) => {
        const format = c.format ?? "text";
        const align = c.align ?? (format === "text" || format === "date" ? "left" : "right");
        const values = rows.map((r) => rich(r.cells[c.key]).v).filter((v): v is number => typeof v === "number");
        const best = c.better && values.length > 1 ? formatCell(c.better === "high" ? Math.max(...values) : Math.min(...values), format) : null;
        const marks = best != null && standsOut(values.filter((v) => formatCell(v, format) === best).length, values.length);
        return {
          key: c.key,
          label: c.label,
          title: c.title,
          align,
          priority: c.priority,
          beam: c.better !== "low" && BEAMS.has(format) && !UNMEASURED.has(c.key),
          locked: ci <= identity,
          defaultHidden: c.hidden,
          firstDir: c.firstDir ?? (c.better === "low" || format === "pos" ? "asc" : undefined),
          sort: c.noExport ? undefined : (r) => rich(r.cells[c.key]).v,
          className: (r) => {
            const x = rich(r.cells[c.key]);
            return clsx(
              align === "right" && "num",
              x.heat != null && `heat-${x.heat}`,
              x.div != null && DIV[x.div + 2],
              x.tone ? TONE[x.tone] : x.v == null ? "text-fg-3" : marks && typeof x.v === "number" && formatCell(x.v, format) === best ? "best" : c.strong ? "font-semibold" : c.mute && x.heat == null && x.div == null && "text-fg-2",
            );
          },
          csv: c.noExport ? undefined : (r) => rich(r.cells[c.key]).v,
          render: (r) => {
            const x = rich(r.cells[c.key]);
            if (x.trace) return <Trace {...x.trace} />;
            if (x.strip && x.v == null) return <Strip {...x.strip} />;
            if (format === "pos" && x.t == null) return <PositionCell position={typeof x.v === "number" ? x.v : null} />;
            if (x.span) return <Span {...x.span} text={x.t ?? formatCell(x.v, format)} />;
            const text = x.t ?? formatCell(x.v, format);
            const body = (
              <>
                {x.color !== undefined && <TeamSwatch color={x.color} />}
                {x.pips && (
                  <span className="flex w-24 gap-0.5 max-sm:hidden" aria-hidden>
                    {Array.from({ length: Math.max(x.pips.limit, x.pips.used) }, (_, i) => (
                      <span key={i} className={clsx("h-2 max-w-6 flex-1", i >= x.pips!.limit ? "bg-neg" : i < x.pips!.used ? "bg-fg-2" : "bg-line-strong/60")} />
                    ))}
                  </span>
                )}
                {x.storeys && typeof x.v === "number" && (
                  <span className="storeys" style={{ color: teamColor(x.storeys.color), "--lit": x.storeys.lit ?? 0 } as CSSProperties} aria-hidden>
                    {Array.from({ length: x.storeys.of }, (_, i) => <i key={i} data-up={i < Number(x.v) || undefined} />)}
                  </span>
                )}
                {x.bar != null && (
                  <span className="h-1.5 w-14 overflow-hidden rounded-full bg-elevated max-sm:hidden" aria-hidden>
                    <span className="block h-full bg-data" style={{ width: `${Math.round(Math.max(0, Math.min(1, x.bar)) * 100)}%` }} />
                  </span>
                )}
                <span className="truncate">{text}</span>
                {x.least && <><span aria-hidden className="-ml-2 text-fg-3">+</span><span className="sr-only">at least</span></>}
                {x.sub && <span className={clsx("shrink-0 text-xs font-normal text-fg-3", ci === identity && "max-sm:hidden")}>{x.sub}</span>}
                {x.badge && (
                  <Badge>
                    {x.badgeShort ? (
                      <>
                        <span className="p2">{x.badge}</span>
                        <abbr title={x.badge} className="only-narrow no-underline">
                          {x.badgeShort}
                        </abbr>
                      </>
                    ) : (
                      x.badge
                    )}
                  </Badge>
                )}
              </>
            );
            const title = x.least ? `At least. ${x.least}` : x.title;
            const plain = x.color === undefined && !x.least && x.bar == null && !x.pips && !x.storeys && !x.sub && !x.badge;
            const href = x.href ?? (ci === identity ? r.href : undefined);
            // In the identity cell the strip stands under the name, on phones only: there its own column is hidden.
            const under = x.strip && <span className="block sm:hidden"><Strip {...x.strip} /></span>;
            const cls = plain ? undefined : clsx("flex min-w-0 items-center gap-2", align === "right" && "justify-end");
            if (href) {
              const link = (
                <Link href={href} title={title} className={clsx("hover:text-accent", cls, ci === identity && x.href && "underline decoration-line-strong decoration-dotted underline-offset-4", ci === identity && r.href && "row-main font-medium")}>
                  {body}
                </Link>
              );
              return under ? (
                <>
                  {link}
                  {under}
                </>
              ) : (
                link
              );
            }
            if (plain && c.max)
              return (
                <span className="block truncate" style={{ maxWidth: c.max }} title={x.title ?? text}>
                  {text}
                </span>
              );
            if (plain && !x.title) return text;
            return (
              <span className={cls} title={title}>
                {body}
              </span>
            );
          },
        };
      });
    },
    [columns, rows],
  );
  const text = useMemo(() => (search ? { label: search, placeholder: search, text: (r: StatRow) => Object.values(r.cells).map((c) => rich(c).t ?? (typeof rich(c).v === "string" ? rich(c).v : "")).join(" ") } : undefined), [search]);
  const filters = useMemo(
    () =>
      columns
        .filter((c) => c.filter)
        .map((c) => ({ key: c.key, label: `Filter by ${c.label.toLowerCase()}`, allLabel: c.filter!, value: (r: StatRow) => { const v = rich(r.cells[c.key]).v; return v == null ? null : String(v); } })),
    [columns],
  );
  const togs = useMemo(() => (toggles ?? []).map((t) => ({ key: t.column, label: t.label, defaultOn: t.defaultOn, test: (r: StatRow) => { const v = rich(r.cells[t.column]).v; return v != null && v !== false && v !== 0; } })), [toggles]);
  return (
    <DataGrid
      id={id}
      rows={rows}
      columns={grid}
      rowKey={rowId}
      rowHref={rowLink}
      rowClass={rowClassName}
      initialSort={sort}
      tint={tintOf}
      search={text}
      filters={filters}
      toggles={togs}
      actions={actions}
      noun={noun}
      heading={title ? { title, subtitle, actions: headActions } : undefined}
      level={level}
      source={source}
      maxHeight={maxHeight}
      pinFirst={pinFirst}
      empty={empty ?? (rows.length ? undefined : "Nothing stored.")}
      label={label}
    />
  );
}
/** One dot per entrant from worst (left) to best (right): the entrant filled, the rival as a ring. */
function Strip({ field, own, ownColor, rival, label }: NonNullable<RichCell["strip"]>) {
  const at = (x: number) => `${Math.round(Math.max(0, Math.min(1, x)) * 1000) / 10}%`;
  const dot = "absolute top-1/2 -translate-x-1/2 -translate-y-1/2 rounded-full";
  return (
    <span className="relative mx-1.5 block h-4 min-w-28" role="img" aria-label={label} title={label}>
      <span className="absolute inset-x-0 top-1/2 h-px bg-line-strong" />
      {field.map((x, i) => (
        <span key={i} className={clsx(dot, "size-1.5 bg-data/60")} style={{ left: at(x) }} />
      ))}
      {rival != null && <span className={clsx(dot, "size-3 border-2 border-fg-2")} style={{ left: at(rival) }} />}
      <span className={clsx(dot, "size-2.5 bg-fg ring-2 ring-panel")} style={{ left: at(own), background: ownColor }} />
    </span>
  );
}

/** A rate with the room it has: the band is where it may truly lie, the mark what was counted, the line the field. */
function Span({ from, to, at, field, most, color, label, text }: NonNullable<RichCell["span"]> & { text: string }) {
  const x = (v: number) => `${Math.round(Math.min(1, v / most) * 1000) / 10}%`;
  return (
    <span className="flex items-center justify-end gap-3" title={label}>
      <span className="chance max-sm:hidden" style={{ color: teamColor(color) }} aria-hidden>
        <i style={{ left: x(from), width: `calc(${x(to)} - ${x(from)})` }} />
        <b style={{ left: x(field) }} />
        <u style={{ left: x(at) }} />
      </span>
      <span className="num min-w-24">{text}</span>
    </span>
  );
}

/** The life of a driver or a constructor in one line: as many places as races, a win the full height and lit. */
function Trace({ races, last, marks, color, label }: NonNullable<RichCell["trace"]>) {
  const H = 20;
  const high = (p: number) => 3 + ((H - 3) * (last - p)) / Math.max(1, last - 1);
  const bars = (own: typeof marks) => own.map(([r, p]) => `M${r + 0.5} ${H}V${(H - high(p)).toFixed(1)}`).join("");
  const wins = marks.filter(([, p]) => p === 1);
  const out = marks.filter(([, p]) => !p);
  return (
    <svg viewBox={`0 0 ${Math.max(1, races)} ${H + 3}`} preserveAspectRatio="none" className="trace" style={{ color: teamColor(color) }} role="img" aria-label={label}>
      <title>{label}</title>
      <path d={bars(marks.filter(([, p]) => p > 1))} opacity={0.75} />
      <path d={bars(wins)} className="trace-win" />
      <path d={out.map(([r]) => `M${r + 0.5} ${H + 1}v2`).join("")} className="trace-out" />
    </svg>
  );
}

const rowId = (r: StatRow) => r.id;
const rowLink = (r: StatRow) => r.href;
const rowClassName = (r: StatRow) => r.className;
