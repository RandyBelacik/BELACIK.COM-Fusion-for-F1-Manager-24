import { shownCount, type Count, type Earlier, type Span, type Tally } from "@/lib/analytics";
import type { StatCell } from "@/components/tables/stat-table";
import { SegmentLinks } from "./tabs";

/**
 * How far back a list counts: the season or the career chosen in the bar above, and with a career also the seasons stored
 * from before it, or everything the game counts. The address says the choice (`?scope=`), so a view can be shared; choices a
 * save cannot answer are left out by the page.
 */
export type Scope = "season" | "all" | "since" | "ever";
export const readScope = (v: string | string[] | undefined, open: readonly Scope[], usual: Scope): Scope => open.find((s) => s === v) ?? usual;

export function SpanLinks({ open, current, since, href }: { open: readonly Scope[]; current: Scope; since?: number | null; href: (scope: string | null) => string }) {
  if (open.length < 2) return null;
  const label: Record<Scope, string> = { season: "", all: "This career", since: `Since ${since ?? ""}`, ever: "All time" };
  return <SegmentLinks label="Counted over" current={current} href={(s) => href(s === "all" ? null : s)} items={open.map((s) => ({ id: s, label: label[s], past: s === "since" || s === "ever", title: TIP[s] }))} />;
}
const TIP: Record<Scope, string> = {
  season: "",
  all: "Every season of the career",
  since: "The career and the seasons the save holds one by one from before it",
  ever: "The career and everything before it",
};

/** The choices of a list of drivers or constructors over a career: the past is offered only where the save holds some of it. */
export const scopesOf = (seen: Iterable<Earlier>): Scope[] => {
  const l = [...seen];
  return ["all", ...(l.some((e) => e.seasons.some((s) => !s.old)) ? ["since" as const] : []), ...(l.some((e) => e.total || e.seasons.some((s) => s.old)) ? ["ever" as const] : [])];
};
export const SPAN: Record<Scope, Span> = { season: "career", all: "career", since: "since", ever: "all" };
/** What a list says it counts. */
export const reachText = (s: Scope, year: number | undefined, since: number | null | undefined, every = false, real = false) =>
  s === "season" ? `Season ${year}` : s === "all" ? `Every season of ${every ? "each career" : "the career"}` : s === "since" ? `The career and the seasons from ${since} on, which the save holds one by one` : real ? "Whole lives: the career and the real results before it (F1DB)" : "The career and the totals the save keeps from before it";
export const EARLIER_NOTE = "A plus marks a lower limit: point at the figure for the reason. Averages and rates cover the career only.";
export const countCell = (t: Tally, k: Count): StatCell => (t.least[k] && shownCount(t, k) != null ? { v: t.v[k], least: t.least[k] } : shownCount(t, k));
