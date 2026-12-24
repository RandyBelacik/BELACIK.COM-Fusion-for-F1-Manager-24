import { StatTable, type StatCell } from "@/components/tables/stat-table";
import { Panel } from "@/components/ui/panel";
import { listSeasons } from "@/services/data";
import { seasonCoverage } from "@/services/extended";

const STEPS = [
  ["After the last race of a season", "make a separate save and do not overwrite it. Do it before the game moves on to the next season."],
  ["Every season again", "one save each. A few more during the season also keep the course of ratings, finances and car parts."],
  ["Import them together", "choose all files at once, or one after the other with “Add to its career”. The order does not matter."],
];

/** The advice for a complete history, and what each stored season of the career still has. */
export async function SaveTip({ sourceId }: { sourceId: number | null }) {
  const seasons = sourceId == null ? [] : (await listSeasons()).filter((s) => s.sourceId === sourceId && s.completedRaces > 0).sort((a, b) => a.year - b.year);
  const held = await Promise.all(seasons.map(async (s) => ({ s, c: await seasonCoverage(s.id) })));
  const cell = (n: number, of: number): StatCell => ({ v: n, t: n === 0 ? "gone" : n >= of ? "complete" : `${n} of ${of}`, tone: n === 0 ? "neg" : n >= of ? "pos" : "warn", title: `${n} of ${of} rounds run` });
  const gone = held.filter(({ c }) => !c.qualiLaps).map(({ s }) => s.year);
  return (
    <Panel title="For the best history, keep a save of every season">
      <p className="text-[13px] text-fg-2">When a season ends, the game deletes its qualifying, practice, pit stops, power units, transactions and part designs, and keeps the race results. Only a save from that season still holds them.</p>
      <ol className="mt-3 space-y-2 text-[13px]">
        {STEPS.map(([k, v], i) => (
          <li key={k} className="flex gap-2.5">
            <span aria-hidden className="num mt-px grid size-5 shrink-0 place-items-center border border-line-strong text-[11px] font-bold text-accent">{i + 1}</span>
            <span className="text-fg-2"><b className="font-semibold text-fg">{k}</b>: {v}</span>
          </li>
        ))}
      </ol>
      {held.length > 0 && (
        <div className="mt-4">
          <StatTable
            id="season-holdings"
            title="What your career holds"
            noun={["season", "seasons"]}
            source={gone.length ? `If you still have a save made during ${gone.length > 1 ? `${gone.slice(0, -1).join(", ")} or ${gone.at(-1)}` : gone[0]}, add it here and the gaps close.` : "Every season run so far has its qualifying."}
            columns={[{ key: "year", label: "Season", strong: true }, { key: "races", label: "Races" }, { key: "quali", label: "Qualifying" }, { key: "practice", label: "Practice", priority: 2 }, { key: "stops", label: "Pit stops" }]}
            rows={held.map(({ s, c }) => ({ id: s.id, href: `/seasons/${s.id}`, cells: { year: s.year, races: cell(c.grid, c.completed), quali: cell(c.qualiLaps, c.completed), practice: cell(c.practice, c.completed), stops: cell(c.pitStops, c.completed) } }))}
          />
        </div>
      )}
    </Panel>
  );
}
