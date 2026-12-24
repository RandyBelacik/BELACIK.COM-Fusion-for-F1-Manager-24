import { StatTable, type StatRow } from "@/components/tables/stat-table";
import { countCell, EARLIER_NOTE } from "@/components/ui/span-links";
import { NONE, reachBack, type Counts, type Earlier } from "@/lib/analytics";

/** The totals of one driver or constructor three ways: the career, with the seasons stored from before it, and with everything. */
export function ReachTable({ id, career, before, races = "Starts" }: { id: string; career: Counts | null; before: Earlier | undefined; races?: string }) {
  if (!before || (!before.seasons.length && !before.total)) return null;
  const since = before.seasons.find((s) => !s.old)?.season;
  const line = (key: string, label: string, span: "career" | "since" | "all"): StatRow => {
    const t = reachBack(career ?? NONE, before, span);
    return {
      id: key,
      className: span === "career" ? undefined : "past-only",
      cells: {
        reach: { v: label, sub: span === "since" ? `${t.seasons.length} earlier ${t.seasons.length === 1 ? "season" : "seasons"}` : undefined },
        titles: countCell(t, "titles"), starts: countCell(t, "starts"), wins: countCell(t, "wins"), podiums: countCell(t, "podiums"), poles: countCell(t, "poles"), laps: countCell(t, "fastestLaps"), points: countCell(t, "points"),
        best: t.best ? { v: t.best.place, t: `P${t.best.place}`, title: t.best.seasons.join(", ") } : null,
      },
    };
  };
  const rows = [...(career ? [line("career", "Career", "career")] : []), ...(since != null ? [line("since", `Since ${since}`, "since")] : []), ...(before.total || before.seasons.some((s) => s.old) ? [line("all", "All time", "all")] : [])];
  const has = (k: string) => rows.some((r) => { const c = r.cells[k]; return c != null && (typeof c !== "object" || c.v != null); });
  return (
    <StatTable
      id={id}
      title="Totals, in this career and over a whole life"
      noun={["total", "totals"]}
      source={`Career: calculated from stored results. Since: with the seasons the save holds one by one from before it. All time: with everything before the career. ${before.real ? `Before the career: the real results of ${before.real} (F1DB).` : "Before the career: the totals of the save."} ${EARLIER_NOTE}`}
      columns={[
        { key: "reach", label: "Counted", strong: true },
        { key: "titles", label: "Titles", format: "int" },
        { key: "starts", label: races, format: "int" },
        { key: "wins", label: "Wins", format: "int" },
        { key: "podiums", label: "Podiums", format: "int" },
        ...(has("poles") ? [{ key: "poles", label: "Poles", format: "int" as const, priority: 2 as const }] : []),
        ...(has("laps") ? [{ key: "laps", label: "Fastest laps", format: "int" as const, priority: 3 as const }] : []),
        ...(has("best") ? [{ key: "best", label: "Best place before", format: "int" as const, priority: 3 as const, title: "Best final place in an earlier season" }] : []),
        { key: "points", label: "Points", format: "points", strong: true },
      ]}
      rows={rows}
    />
  );
}
