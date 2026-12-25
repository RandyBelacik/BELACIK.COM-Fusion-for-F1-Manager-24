import type { Metadata } from "next";
import { connection } from "next/server";
import Link from "next/link";
import { Suspense, type CSSProperties } from "react";
import { CampusLight, type Campus } from "@/components/stage/campus-light";
import { StatTable, type StatCell } from "@/components/tables/stat-table";
import { PageSkeleton } from "@/components/ui/misc";
import { mean } from "@/lib/analytics";
import { teamColor } from "@/lib/color";
import { columnName, fmtPercent } from "@/lib/format";
import { listFacilities, listFacilityHistory } from "@/services/extended";
import { loadPaddock, StageFigures, StateStage } from "../shared";

export const metadata: Metadata = { title: "Facilities" };

export default function FacilitiesPage(props: PageProps<"/paddock/facilities">) {
  return (
    <Suspense fallback={<PageSkeleton />}>
      <Facilities searchParams={props.searchParams} />
    </Suspense>
  );
}

async function Facilities({ searchParams }: { searchParams: PageProps<"/paddock/facilities">["searchParams"] }) {
  await connection();
  const r = await loadPaddock("Facilities", (await searchParams).season);
  if ("page" in r) return r.page;
  const { season, snapshot } = r.ctx;
  const [rows, history] = await Promise.all([listFacilities(season.sourceId), listFacilityHistory(season.sourceId)]);
  const facilities = [...new Set(rows.map((x) => x.facility))].sort();
  const teams = [...new Map(rows.map((x) => [x.team.id, x.team])).values()]
    .map((team) => {
      const mine = rows.filter((x) => x.team.id === team.id);
      const worst = mine.filter((x) => x.level > 0 && x.condition != null).sort((a, b) => a.condition! - b.condition!)[0];
      return { team, mine, total: mine.reduce((a, x) => a + x.level, 0), condition: mean(mine.flatMap((x) => (x.level > 0 && x.condition != null ? [x.condition] : []))), worst };
    })
    .sort((a, b) => b.total - a.total);
  const tallest = Math.max(1, ...rows.map((x) => x.level));
  const byTeam = new Map(teams.map((t) => [t.team.id, t.team]));

  const campuses = teams.map((t): Campus => ({ id: t.team.id, name: t.team.name, short: columnName(t.team.name), color: t.team.color, total: t.total, buildings: facilities.flatMap((f): Campus["buildings"] => t.mine.filter((m) => m.facility === f).map((m) => [f, m.level, m.condition == null ? null : Math.round(Number(m.condition) * 1000) / 1000])) }));
  // The constructor the career is played with stands in front; without one, the one with the most levels.
  const own = campuses.find((c) => c.id === snapshot.playerTeamId) ?? campuses[0];
  const mine = teams.find((t) => t.team.id === own?.id);
  const most = teams[0];

  return (
    <>
      <StateStage
        title="Facilities"
        ctx={r.ctx}
        color={own?.color}
        art={own && <CampusLight data={{ own, others: campuses.filter((c) => c !== own) }} label={`The headquarters of ${own.name} from the air at night, the other constructors behind it. ${own.buildings.filter((b) => b[1] > 0).map((b) => `${b[0]} level ${b[1]}, condition ${fmtPercent(b[2], 0)}`).join("; ")}.`} />}
        reads={own ? "Two storeys to a level, and as many windows lit as the building is in condition. The plan is drawn by Fusion, the same for every constructor; the save holds none." : undefined}
      >
        {mine && (
          <StageFigures
            items={[
              { label: `Levels of ${mine.team.name}`, value: String(mine.total) },
              { label: "Average condition", value: fmtPercent(mine.condition, 0) },
              ...(most && most !== mine ? [{ label: `Most levels, ${most.team.name}`, value: String(most.total) }] : []),
            ]}
          />
        )}
      </StateStage>
      <Skyline towers={campuses} own={own?.id ?? null} />
      <StatTable
        id="facility-matrix"
        level="primary"
        title="Building levels"
        noun={["building", "buildings"]}
        pinFirst
        source="Stored level, a storey for each, with the state of repair beside it: the brighter the storeys, the better. A dash means the building does not exist yet."
        columns={[{ key: "name", label: "Building" }, ...teams.map((t) => ({ key: `t${t.team.id}`, label: columnName(t.team.name), title: t.team.name, format: "int" as const }))]}
        rows={facilities.map((f) => ({
          id: f,
          cells: {
            name: f,
            ...Object.fromEntries(
              teams.map((t): [string, StatCell] => {
                const x = t.mine.find((m) => m.facility === f);
                return [`t${t.team.id}`, x && x.level > 0 ? { v: x.level, sub: fmtPercent(x.condition, 0), storeys: { of: tallest, lit: x.condition, color: t.team.color } } : null];
              }),
            ),
          },
        }))}
      />
      <div className="mt-10 grid grid-cols-[minmax(0,1fr)] items-start gap-6 xl:grid-cols-[minmax(0,6fr)_minmax(0,5fr)]">
        <StatTable
          id="facility-teams"
          title="By constructor"
          noun={["constructor", "constructors"]}
          columns={[
            { key: "team", label: "Constructor" },
            { key: "total", label: "Sum of levels", format: "int", strong: true },
            { key: "condition", label: "Average condition", format: "pct" },
            { key: "worst", label: "Most worn building", mute: true },
          ]}
          rows={teams.map((t) => ({
            id: t.team.id,
            href: `/teams/${t.team.id}?tab=organisation`,
            cells: {
              team: { v: t.team.name, color: t.team.color, badge: t.team.id === snapshot.playerTeamId ? "Yours" : undefined },
              total: t.total,
              condition: t.condition,
              worst: t.worst ? { v: t.worst.facility, sub: fmtPercent(t.worst.condition, 0) } : null,
            },
          }))}
        />
        {history.length > 0 && (
          <StatTable
            id="facility-upgrades"
            title="Finished upgrades"
            noun={["upgrade", "upgrades"]}
            maxHeight="24rem"
            source="Stored completion dates."
            columns={[
              { key: "date", label: "Finished", format: "date" },
              { key: "team", label: "Constructor", filter: "All constructors" },
              { key: "building", label: "Building" },
              { key: "level", label: "New level", format: "int" },
            ]}
            rows={history.map((h) => ({ id: h.id, cells: { date: h.completedDate, team: { v: byTeam.get(h.teamId)?.name ?? null, color: byTeam.get(h.teamId)?.color ?? null }, building: h.facility, level: h.level } }))}
          />
        )}
      </div>
    </>
  );
}

/** One tower for each constructor: a block for each building, a storey for each level, the tallest building at the ground. */
function Skyline({ towers, own }: { towers: Campus[]; own: number | null }) {
  const most = Math.max(0, ...towers.map((t) => t.total));
  if (!most) return null;
  return (
    <section className="built" aria-labelledby="built-title" style={{ "--most": most, "--of": towers.length } as CSSProperties}>
      <h2 id="built-title">What every constructor has built</h2>
      <ol>
        {towers.map((t) => (
          <li key={t.id} data-row className={t.id === own ? "is-own" : undefined} style={{ "--tone": teamColor(t.color) } as CSSProperties}>
            <Link href={`/teams/${t.id}?tab=organisation`}>
              <span className="built-sum">
                {t.total}
                <span className="sr-only"> levels, </span>
              </span>
              <span aria-hidden className="built-tower">
                {t.buildings
                  .filter((b) => b[1] > 0)
                  .sort((a, b) => b[1] - a[1] || (b[2] ?? 0) - (a[2] ?? 0))
                  .map(([name, level, condition]) => (
                    <i key={name} className={condition == null ? "is-unknown" : undefined} title={`${name}: level ${level}, condition ${fmtPercent(condition, 0)}`} style={{ "--n": level, "--lit": condition ?? 0 } as CSSProperties} />
                  ))}
              </span>
              <span className="built-name">{t.short}</span>
            </Link>
          </li>
        ))}
      </ol>
      <p>A block for each building and a storey for each of its levels, the stronger its colour, the better its condition. The figure is the sum of the levels.</p>
    </section>
  );
}
