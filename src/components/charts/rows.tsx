import clsx from "clsx";
import Link from "next/link";
import type { CSSProperties, ReactNode } from "react";
import { TeamSwatch } from "@/components/ui/misc";
import { teamColor } from "@/lib/color";
import { formText, formTone } from "@/components/layout/profile-hero";

/*
 * Small charts as plain HTML: they render on the server, print, scale with the text and read as lists to
 * assistive technology. Every mark has its value printed beside it.
 */

export type RowLabel = { key: string | number; label: ReactNode; href?: string; color?: string | null };

function Label({ row, className }: { row: RowLabel; className?: string }) {
  const body = (
    <>
      {row.color !== undefined && <TeamSwatch color={row.color} />}
      <span className="truncate">{row.label}</span>
    </>
  );
  const cls = clsx("flex min-h-6 min-w-0 items-center gap-2 text-[0.8125rem]", className);
  return row.href ? (
    <Link href={row.href} className={clsx(cls, "hover:text-accent")}>
      {body}
    </Link>
  ) : (
    <span className={cls}>{body}</span>
  );
}

const pct = (x: number) => `${Math.round(Math.max(0, Math.min(1, x)) * 1000) / 10}%`;

/** Sorted bars from zero, lit at their end, in the colour of the entrant where there is one. `tick` marks a target on the same scale (budget, median). */
export function BarRows({ rows, labelWidth = "10rem", valueWidth = "7rem", max, tickLabel }: { rows: (RowLabel & { value: number; text: string; sub?: string; tick?: number | null; tone?: "neg" | "strong" })[]; labelWidth?: string; valueWidth?: string; max?: number; tickLabel?: string }) {
  const top = max ?? Math.max(1e-9, ...rows.flatMap((r) => [r.value, r.tick ?? 0]));
  return (
    <ul className="text-[0.8125rem]">
      {rows.map((r) => (
        <li key={r.key} className="grid h-[calc(1.5rem*var(--row,1))] items-center gap-3" style={{ gridTemplateColumns: `minmax(0,${labelWidth}) minmax(3rem,1fr) ${valueWidth}` }}>
          <Label row={r} />
          <span className="relative h-[calc(0.625rem*var(--mark,1))]" aria-hidden>
            <span className="ray absolute inset-y-0 left-0" style={{ width: pct(r.value / top), "--ray": r.color ? teamColor(r.color) : r.tone === "strong" ? "var(--color-fg-2)" : "var(--color-data)" } as CSSProperties} />
            {r.tick != null && r.value > r.tick && <span className="absolute inset-y-0 rounded-r-[1px] bg-neg" style={{ left: pct(r.tick / top), right: `calc(100% - ${pct(r.value / top)})` }} />}
            {r.tick != null && <span className="absolute -inset-y-1 w-0.5 bg-fg" style={{ left: pct(r.tick / top) }} />}
          </span>
          <span className="num text-right">
            <span className={clsx("font-medium", r.tone === "neg" && "text-neg")}>{r.text}</span>
            {r.sub && <span className="ml-1.5 text-xs text-fg-3">{r.sub}</span>}
            {r.tick != null && tickLabel && <span className="sr-only"> {tickLabel}</span>}
          </span>
        </li>
      ))}
    </ul>
  );
}

/** Before and after (hollow and filled dot) on one shared scale, or two entrants with `aColor`/`bColor`. */
export function DumbbellRows({
  rows,
  invert,
  labelWidth = "11rem",
  axis,
}: {
  /** Scale under the rows: its ends and round values in between. */
  axis?: { min: number; max: number; ticks: number[] };
  rows: (RowLabel & { a: number | null; b: number | null; aText: string; bText: string; note?: string; noteTone?: "pos" | "neg"; min?: number; max?: number; aColor?: string; bColor?: string; best?: "a" | "b" | null })[];
  /** Lower values to the right (positions). */
  invert?: boolean;
  labelWidth?: string;
}) {
  const all = rows.flatMap((r) => [r.a, r.b]).filter((v): v is number => v != null);
  const lo = axis?.min ?? Math.min(...all);
  const hi = axis?.max ?? Math.max(...all);
  const cols = { "--cols": `minmax(0,${labelWidth}) 4.5rem minmax(3rem,1fr) 4.5rem minmax(0,5.5rem)` } as CSSProperties;
  return (
    <ul className="@container text-[0.8125rem]">
      {rows.map((r) => {
        const min = r.min ?? lo;
        const max = r.max ?? hi;
        const at = (v: number) => {
          const x = (v - min) / (max - min || 1);
          return pct(invert ? 1 - x : x);
        };
        const xs = [r.a, r.b].filter((v): v is number => v != null).map((v) => parseFloat(at(v)));
        return (
          <li key={r.key} className="grid min-h-[calc(1.75rem*var(--row,1))] grid-cols-(--cols) items-center gap-x-3 border-b border-line last:border-0 @max-sm:grid-cols-[3.5rem_minmax(3rem,1fr)_3.5rem] @max-sm:py-1" style={cols}>
            <Label row={r} className="@max-sm:order-first @max-sm:col-span-2" />
            <span className={clsx("num text-right", r.best === "a" ? "best" : "text-fg-2")}>{r.aText}</span>
            <span className="relative mx-1.5 h-3" aria-hidden>
              <span className="absolute inset-x-0 top-1/2 h-px bg-line" />
              {axis?.ticks.map((t) => <span key={t} className="absolute -inset-y-1 w-px bg-line" style={{ left: at(t) }} />)}
              {xs.length === 2 && <span className="absolute top-1/2 h-0.5 -translate-y-1/2 bg-context" style={{ left: `${Math.min(...xs)}%`, width: `${Math.abs(xs[0] - xs[1])}%` }} />}
              {r.a != null && (
                <span
                  className={clsx("absolute top-1/2 size-[calc(0.625rem*var(--mark,1))] -translate-x-1/2 -translate-y-1/2 rounded-full border-2 border-data", !r.aColor && "bg-bg")}
                  style={{ left: at(r.a), ...(r.aColor ? { background: r.aColor, borderColor: r.aColor } : {}) }}
                />
              )}
              {r.b != null && <span className="absolute top-1/2 size-[calc(0.625rem*var(--mark,1))] -translate-x-1/2 -translate-y-1/2 rounded-full bg-fg" style={{ left: at(r.b), ...(r.bColor ? { background: r.bColor } : {}) }} />}
            </span>
            <span className={clsx("num font-medium", r.best === "b" && "best")}>{r.bText}</span>
            <span className={clsx("num truncate text-right text-xs @max-sm:order-first", r.noteTone === "pos" ? "text-pos" : r.noteTone === "neg" ? "text-neg" : "text-fg-3")}>{r.note}</span>
          </li>
        );
      })}
      {axis && (
        <li aria-hidden className="grid h-5 grid-cols-(--cols) items-center gap-x-3 text-[0.6875rem] text-fg-3 @max-sm:grid-cols-[3.5rem_minmax(3rem,1fr)_3.5rem]" style={cols}>
          <span className="@max-sm:hidden" />
          <span />
          <span className="relative mx-1.5 h-4">
            {axis.ticks.map((t) => (
              <span key={t} className="num absolute -translate-x-1/2" style={{ left: pct((invert ? hi - t : t - lo) / (hi - lo || 1)) }}>
                {String(t).replace("-", "−")}
              </span>
            ))}
          </span>
        </li>
      )}
    </ul>
  );
}

/** Every value of a sample as a dot with the median marked: shows spread, not only an average. */
export function StripRows({ rows, min, max, invert, labelWidth = "9rem", valueWidth = "6rem", ticks }: { rows: (RowLabel & { values: number[]; median: number | null; text: string; sub?: string; dot?: string; /** Where the middle half of the values lies. */ half?: [number, number]; /** The entrant in question, drawn larger on top of the field. */ own?: number | null; ownColor?: string })[]; min: number; max: number; invert?: boolean; labelWidth?: string; valueWidth?: string; ticks?: { at: number; label: string }[] }) {
  const at = (v: number) => {
    const x = (v - min) / (max - min || 1);
    return pct(invert ? 1 - x : x);
  };
  // In a narrow container the dots take a line of their own under label and value.
  const cols = { "--cols": `minmax(0,${labelWidth}) minmax(4rem,1fr) ${valueWidth}` } as CSSProperties;
  const grid = "grid grid-cols-(--cols) gap-x-3 @max-sm:grid-cols-[minmax(0,1fr)_auto]";
  return (
    <div className="@container text-[0.8125rem]">
      <ul>
        {rows.map((r) => (
          <li key={r.key} className={clsx(grid, "min-h-[calc(1.5rem*var(--row,1))] items-center @max-sm:pb-1.5")} style={cols}>
            <Label row={r} />
            <span className="relative mx-1.5 h-4 @max-sm:order-last @max-sm:col-span-2" aria-hidden>
              <span className="absolute inset-x-0 top-1/2 h-px bg-line" />
              {r.half && <span className="half absolute inset-y-0.5" style={{ left: `min(${at(r.half[0])}, ${at(r.half[1])})`, right: `calc(100% - max(${at(r.half[0])}, ${at(r.half[1])}))`, color: r.dot }} />}
              {r.values.map((v, i) => (
                <span key={i} className="absolute top-1/2 size-[calc(0.375rem*var(--mark,1))] -translate-x-1/2 -translate-y-1/2 rounded-full bg-data/45" style={{ left: at(v), ...(r.dot ? { background: `color-mix(in srgb, ${r.dot} 55%, transparent)` } : {}) }} />
              ))}
              {r.median != null && <span className="absolute inset-y-0 w-0.5 -translate-x-1/2 bg-fg" style={{ left: at(r.median) }} />}
              {r.own != null && <span className="absolute top-1/2 size-[calc(0.75rem*var(--mark,1))] -translate-x-1/2 -translate-y-1/2 rounded-full border-2 border-bg" style={{ left: at(r.own), background: r.ownColor ?? "var(--color-fg)" }} />}
            </span>
            <span className="num text-right">
              <span className="font-medium">{r.text}</span>
              {r.sub && <span className="ml-1.5 text-xs text-fg-3">{r.sub}</span>}
            </span>
          </li>
        ))}
      </ul>
      {ticks && (
        <div className={clsx(grid, "text-[0.6875rem] text-fg-3")} style={cols} aria-hidden>
          <span className="@max-sm:hidden" />
          <span className="relative mx-1.5 h-4 @max-sm:col-span-2">
            {ticks.map((t) => (
              <span key={t.at} className="num absolute -translate-x-1/2" style={{ left: at(t.at) }}>
                {t.label}
              </span>
            ))}
          </span>
        </div>
      )}
    </div>
  );
}

export type RoundResult = { round: number; raceId: number; name: string; grid: number | null; finish: number | null; status: string; points: number; sprint?: number | null };
/**
 * One season of a driver: grid (hollow) to finish (filled) in every round, P1 at the top. Shows pace, recovery and
 * retirements in one picture; the numbers are printed under each round.
 */
export function GridToFinish({ results, cars, color }: { results: (RoundResult | { round: number; raceId: number; name: string; missing: true })[]; cars: number; color: string }) {
  const at = (p: number) => pct((p - 1) / Math.max(1, cars - 1));
  const marks = [1, 5, 10, 15, 20].filter((p) => p <= cars);
  return (
    <figure data-scroll className="relative overflow-x-auto px-[var(--inset,0.75rem)] pb-2 pt-3" tabIndex={0} aria-label="Grid and finishing position by round">
      <div className="flex min-w-[36rem] gap-0">
        <div className="relative mr-1 h-[calc(11rem*var(--row,1))] w-7 shrink-0 text-[0.6875rem] text-fg-3" aria-hidden>
          {marks.map((p) => (
            <span key={p} className="num absolute right-1 -translate-y-1/2" style={{ top: at(p) }}>
              P{p}
            </span>
          ))}
        </div>
        <div className="relative min-w-0 flex-1">
          <div className="pointer-events-none absolute inset-x-0 top-0 h-[calc(11rem*var(--row,1))]" aria-hidden>
            {marks.map((p) => (
              <span key={p} className={clsx("absolute inset-x-0 h-px", p === 10 ? "bg-line-strong" : "bg-line")} style={{ top: at(p) }} />
            ))}
          </div>
          <ol className="relative grid" style={{ gridTemplateColumns: `repeat(${results.length}, minmax(2rem, 1fr))` }}>
            {results.map((r) => {
              if ("missing" in r)
                return (
                  <li key={r.round} className="text-center">
                    <span className="block h-[calc(11rem*var(--row,1))]" aria-hidden />
                    <span className="mt-2 block text-[0.6875rem] leading-4 text-fg-3" title={`${r.name}: did not take part`}>
                      R{r.round}
                      <br />—
                    </span>
                  </li>
                );
              const { grid, finish } = r;
              const describe = `Round ${r.round}, ${r.name}: ${grid ? `started P${grid}` : "grid unknown"}, ${finish ? `finished P${finish}` : formText({ status: r.status, finishPosition: null })}, ${r.points} ${r.points === 1 ? "point" : "points"}`;
              return (
                <li key={r.round} className="group text-center">
                  <Link href={`/races/${r.raceId}`} title={describe} className="block hover:bg-elevated/60">
                    <span className="sr-only">{describe}</span>
                    <span className="relative block h-[calc(11rem*var(--row,1))]" aria-hidden>
                      {grid != null && finish != null && (
                        <span className={clsx("absolute left-1/2 w-0.5 -translate-x-1/2", finish <= grid ? "bg-pos/70" : "bg-neg/70")} style={{ top: at(Math.min(grid, finish)), height: `calc(${at(Math.max(grid, finish))} - ${at(Math.min(grid, finish))})` }} />
                      )}
                      {grid != null && <span className="absolute left-1/2 size-[calc(0.625rem*var(--mark,1))] -translate-x-1/2 -translate-y-1/2 rounded-full border-2 border-data bg-bg" style={{ top: at(grid) }} />}
                      {finish != null ? (
                        <span className="absolute left-1/2 size-[calc(0.625rem*var(--mark,1))] -translate-x-1/2 -translate-y-1/2 rounded-full" style={{ top: at(finish), background: color }} />
                      ) : (
                        <span className="absolute left-1/2 -translate-x-1/2 -translate-y-1/2 text-[0.8125rem] font-semibold leading-none text-neg" style={{ top: grid != null ? `calc(${at(grid)} + 14px)` : "50%" }}>
                          ×
                        </span>
                      )}
                    </span>
                    <span className="mt-2 block text-[0.6875rem] leading-4 text-fg-3" aria-hidden>
                      R{r.round}
                      <span className="flex justify-center">
                        <span className={clsx("num text-xs", formTone({ status: r.status, finishPosition: finish, points: r.points }))}>{formText({ status: r.status, finishPosition: finish })}</span>
                      </span>
                      <span className="num">{r.points ? `+${r.points}` : "0"}</span>
                    </span>
                  </Link>
                </li>
              );
            })}
          </ol>
        </div>
      </div>
    </figure>
  );
}

/** Two counts against each other, e.g. races finished ahead of a teammate. */
export function VersusBar({ label, a, b, note }: { label: string; a: number; b: number; note?: string }) {
  const total = a + b;
  return (
    <div className="grid h-[calc(1.75rem*var(--row,1))] grid-cols-[6.5rem_1.5rem_minmax(3rem,1fr)_1.5rem_auto] items-center gap-2 text-[0.8125rem]">
      <span className="text-fg-2">{label}</span>
      <span className="num text-right font-semibold">{a}</span>
      <span className="flex h-[calc(0.5rem*var(--mark,1))] gap-px" aria-hidden>
        <span className="rounded-l-[1px] bg-fg-2" style={{ width: `${total ? (a / total) * 100 : 50}%` }} />
        <span className="rounded-r-[1px] bg-context" style={{ width: `${total ? (b / total) * 100 : 50}%` }} />
      </span>
      <span className="num">{b}</span>
      <span className="num text-xs text-fg-3">{note}</span>
    </div>
  );
}

/** A quiet key and value list in columns. */
export function FactGrid({ items, cols = 2 }: { items: { label: string; value: ReactNode; note?: ReactNode }[]; cols?: 1 | 2 | 3 }) {
  return (
    <dl className={clsx("grid gap-x-8 text-[0.8125rem]", cols === 2 && "sm:grid-cols-2", cols === 3 && "sm:grid-cols-2 xl:grid-cols-3")}>
      {items.map((i) => (
        <div key={i.label} className="flex min-h-7 items-center justify-between gap-4 border-b border-line py-0.5">
          <dt className="text-fg-3">{i.label}</dt>
          <dd className="num min-w-0 text-right font-medium">
            {i.value ?? "—"}
            {i.note && <span className="ml-1.5 text-xs font-normal text-fg-3">{i.note}</span>}
          </dd>
        </div>
      ))}
    </dl>
  );
}
