import type { Metadata } from "next";
import { connection } from "next/server";
import { Suspense } from "react";
import { StatePicker } from "@/components/analysis/state-picker";
import { DumbbellRows, FactGrid } from "@/components/charts/rows";
import { Welcome } from "@/components/layout/welcome";
import { BlinkLight, type BlinkData } from "@/components/stage/blink-light";
import { Slopes } from "@/components/stage/slopes";
import { Stage } from "@/components/stage/stage";
import { StatTable } from "@/components/tables/stat-table";
import { ButtonLink, EmptyState, PageSkeleton } from "@/components/ui/misc";
import { Panel } from "@/components/ui/panel";
import { pickTab, Tabs } from "@/components/ui/tabs";
import { compareStates, constructorStandings, driverStandings, type CareerState } from "@/lib/analytics";
import { driverName, fmtDate, fmtMoney, fmtNumber, fmtSigned, humanize } from "@/lib/format";
import { getDriversByIds, getTeamsByIds, listSeasons, loadFacts, resolveSeason } from "@/services/data";
import { getCareerState, getSnapshot, listSnapshots } from "@/services/extended";
import { shortNames } from "@/services/views";

export const metadata: Metadata = { title: "Career states" };

export default function CareerPage(props: PageProps<"/career">) {
  return (
    <Suspense fallback={<PageSkeleton />}>
      <Career searchParams={props.searchParams} />
    </Suspense>
  );
}

async function Career({ searchParams }: { searchParams: PageProps<"/career">["searchParams"] }) {
  await connection();
  const sp = await searchParams;
  const { season } = await resolveSeason(sp.season);
  if (!season) return <Welcome />;
  const states = await listSnapshots(season.sourceId);
  if (states.length < 2) {
    return (
      <>
        <Stage title="Career states" />
        <EmptyState title="This career has fewer than two dated states" action={<ButtonLink href="/data/import">Import a save</ButtonLink>}>
          Every import adds the state of the save at its in-game date, and the backups the game keeps inside the file. Import a save from another date of the same career to see what changed in between.
        </EmptyState>
      </>
    );
  }
  const requested = (v: string | string[] | undefined) => states.findIndex((s) => s.id === Number(v));
  const toAt = requested(sp.to) > 0 ? requested(sp.to) : states.length - 1;
  // By default the comparison starts at the previous state that belongs to a different date.
  const fromAt = requested(sp.from) >= 0 && requested(sp.from) < toAt ? requested(sp.from) : toAt - 1;
  const [from, to] = [states[fromAt], states[toAt]];
  const [before, after, facts, seasons, snapshot] = await Promise.all([getCareerState(from.id), getCareerState(to.id), loadFacts({ sourceId: season.sourceId }), listSeasons(), getSnapshot(season.sourceId)]);
  if (!before || !after) return <EmptyState title="These states are no longer stored" action={<ButtonLink href="/career">Show the newest two</ButtonLink>} />;

  const { drivers, teams } = compareStates(before, after);
  const [driverRows, teamRows] = await Promise.all([getDriversByIds(drivers.map((d) => d.driverId)), getTeamsByIds([...new Set([...teams.map((t) => t.teamId), ...after.drivers.flatMap((d) => (d.teamId == null ? [] : [d.teamId])), ...drivers.flatMap((d) => [d.team?.before, d.team?.after].filter((x) => x != null))])])]);
  const people = new Map(driverRows.map((d) => [d.id, d]));
  const short = shortNames(driverRows);
  const clubs = new Map(teamRows.map((t) => [t.id, t]));
  const teamName = (id: number | null) => (id == null ? "no contract" : (clubs.get(id)?.name ?? "—"));

  // Points scored between the two dates, from the results of the rounds each state had completed.
  const yearOf = new Map(seasons.map((s) => [s.id, s.year]));
  const done = (r: { seasonId: number; round: number }, s: typeof from) => yearOf.get(r.seasonId)! < s.season || (yearOf.get(r.seasonId) === s.season && r.round <= s.completedRounds);
  const between = facts.results.filter((r) => done(r, to) && !done(r, from));
  const races = new Set(between.map((r) => r.raceId)).size;
  const base = `/career?season=${season.id}&from=${from.id}&to=${to.id}`;

  const moved = drivers.filter((d) => d.presence === "both" && (d.attributes.length || d.team || d.contractEnd || d.salary));
  const rated = drivers.filter((d) => d.rating.delta != null && Math.abs(d.rating.delta) >= 0.05).sort((a, b) => Math.abs(b.rating.delta!) - Math.abs(a.rating.delta!));
  const arrivals = drivers.filter((d) => d.presence !== "both");
  // Reserves and juniors change too, but by fractions that would hide what matters: they are one click away.
  const seated = new Set(after.drivers.filter((d) => d.teamId != null && d.positionInTeam != null && d.positionInTeam <= 2).map((d) => d.driverId));
  const everyone = sp.who === "all";
  const listed = everyone ? rated : rated.filter((d) => seated.has(d.driverId));
  const items = [
    { id: "summary", label: "Summary" },
    { id: "drivers", label: "Drivers", count: moved.length },
    { id: "constructors", label: "Constructors" },
    { id: "results", label: "Races in between", count: races },
  ];
  const tab = pickTab(items, sp.tab);
  // The championship at both dates, in the season of the newer state.
  const now = (s: typeof from) => constructorStandings(facts.results.filter((r) => yearOf.get(r.seasonId) === to.season && done(r, s)));
  const [tableBefore, tableAfter] = [now(from), now(to)];
  const own = after.teams.length ? (snapshot?.playerTeamId ?? null) : null;
  // The picture: every ability both states hold, side by side.
  const share = ([v, max]: [number, number | null]) => +(max ? (v / max) * 100 : v).toFixed(1);
  const was = new Map(before.drivers.map((d) => [d.driverId, d]));
  // Round the circle they stand by their date of birth, so that it can be seen who still improves and who declines.
  const born = (id: number) => people.get(id)?.dateOfBirth ?? null;
  const shown = drivers.filter((d) => d.presence === "both" && d.rating.after != null);
  const byAge = shown.every((d) => born(d.driverId));
  const plates: BlinkData = {
    dates: [fmtDate(from.asOfDate), fmtDate(to.asOfDate)],
    ends: byAge && shown.length > 1 ? ["youngest", "oldest"] : ["best", "weakest"],
    drivers: shown
      .sort((a, b) => (byAge ? born(b.driverId)!.localeCompare(born(a.driverId)!) : b.rating.after! - a.rating.after!))
      .map((d) => {
        const [x, y] = [was.get(d.driverId)!.attributes, after.drivers.find((z) => z.driverId === d.driverId)!.attributes];
        const keys = Object.keys(y).filter((k) => x[k] && x[k][1] !== 0);
        const by = d.rating.delta != null && Math.abs(d.rating.delta) >= 0.05 ? fmtSigned(d.rating.delta, 1) : null;
        return { id: d.driverId, name: driverName(people.get(d.driverId)!), short: short.get(d.driverId) ?? "", color: clubs.get(after.drivers.find((z) => z.driverId === d.driverId)!.teamId ?? -1)?.color ?? null, was: keys.map((k) => share(x[k])), now: keys.map((k) => share(y[k])), by, seat: seated.has(d.driverId) };
      }),
  };
  const touched = drivers.reduce((n, d) => n + d.attributes.length, 0);
  const values = plates.drivers.reduce((n, d) => n + d.now.length, 0);
  const heads = [`On ${fmtDate(from.asOfDate)}`, `On ${fmtDate(to.asOfDate)}`];
  const arrow = (a: string, b: string) => `${a} → ${b}`;

  return (
    <>
      <Stage
        title="Career states"
        kicker={<>{states.length} dated states<span>{fmtDate(states[0].asOfDate)} to {fmtDate(states.at(-1)!.asOfDate)}</span></>}
        tall
        art={plates.drivers.length > 1 && <BlinkLight key={`${from.id} ${to.id}`} data={plates} season={season.id} label={`The abilities of ${plates.drivers.length} drivers on ${plates.dates[0]} and on ${plates.dates[1]}. Changed: ${touched} of ${values}.`} />}
        reads={plates.drivers.length > 1 ? `Every point is an ability, the higher the nearer to the middle; the drivers stand clockwise from the ${plates.ends[0]} to the ${plates.ends[1]}. Lit is what changed.` : undefined}
        meta={[
          { label: "Races in between", value: races },
          { label: "Abilities changed", value: `${fmtNumber(touched)} of ${fmtNumber(values)}` },
          { label: "Contracts changed", value: moved.filter((d) => d.team || d.contractEnd).length },
        ]}
        actions={<StatePicker states={states.map((s) => ({ id: s.id, date: s.asOfDate, rounds: s.completedRounds }))} from={from.id} to={to.id} />}
      />
      <Tabs items={items} current={tab} label="What changed" href={(t) => `${base}&tab=${t}`} />
      <div className="mt-4 space-y-6">
        {tab === "summary" && (
          <Summary
            season={season.id}
            races={races}
            own={own}
            tableBefore={tableBefore}
            tableAfter={tableAfter}
            teams={teams}
            drivers={drivers.filter((d) => seated.has(d.driverId))}
            contracts={moved.filter((d) => d.team || d.contractEnd)}
            teamName={teamName}
            color={(id) => clubs.get(id)?.color ?? null}
            short={(id) => short.get(id) ?? "—"}
            dates={heads}
            now={new Map(after.drivers.map((d) => [d.driverId, d]))}
            scorers={driverStandings(between).filter((d) => d.points > 0).slice(0, 8)}
          />
        )}
        {tab === "drivers" && (
          <>
            {listed.length > 0 ? (
              <Panel
                level="primary"
                title="Mean of attributes"
                chart="attribute-means"
                subtitle={`${everyone ? "All drivers" : "Drivers with a race seat"}, largest change first`}
                actions={rated.length > listed.length || everyone ? <ButtonLink href={`${base}&tab=drivers${everyone ? "" : "&who=all"}`}>{everyone ? "Race seats only" : `Show all ${rated.length}`}</ButtonLink> : undefined}
                source="Hollow: older state, filled: newer state. Calculated as the mean of the stored attributes on a scale of 0 to 100; every attribute counts the same."
              >
                <DumbbellRows
                  axis={scaleOf(listed.slice(0, 24).flatMap((d) => [d.rating.before!, d.rating.after!]))}
                  rows={listed.slice(0, 24).map((d) => {
                    const r = d.rating;
                    const now = after.drivers.find((x) => x.driverId === d.driverId)?.teamId;
                    return {
                      key: d.driverId,
                      label: short.get(d.driverId) ?? "—",
                      href: `/drivers/${d.driverId}?season=${season.id}&tab=ability`,
                      color: now == null ? null : (clubs.get(now)?.color ?? null),
                      a: r.before,
                      b: r.after,
                      aText: fmtNumber(r.before, 1),
                      bText: fmtNumber(r.after, 1),
                      note: fmtSigned(r.delta, 1),
                      noteTone: r.delta! > 0 ? ("pos" as const) : ("neg" as const),
                    };
                  })}
                />
              </Panel>
            ) : (
              <EmptyState title="No driver with a race seat changed between these dates" action={rated.length ? <ButtonLink href={`${base}&tab=drivers&who=all`}>Show all {rated.length}</ButtonLink> : undefined} />
            )}
            {moved.length > 0 && (
              <StatTable
                id="career-drivers"
                title="Changed facts"
                noun={["driver", "drivers"]}
                search="Find a driver"
                source="Only what differs between the two states."
                columns={[
                  { key: "driver", label: "Driver" },
                  { key: "attributes", label: "Attributes" },
                  ...(moved.some((d) => d.team) ? [{ key: "team", label: "Constructor" }] : []),
                  ...(moved.some((d) => d.contractEnd) ? [{ key: "until", label: "Contract until" }] : []),
                  ...(moved.some((d) => d.salary) ? [{ key: "salary", label: "Salary" }] : []),
                ]}
                maxHeight="32rem"
                rows={moved.map((d) => ({
                  id: d.driverId,
                  href: `/drivers/${d.driverId}?season=${season.id}`,
                  cells: {
                    driver: driverName(people.get(d.driverId)!),
                    attributes: d.attributes.map((a) => `${humanize(a.key)} ${a.before} → ${a.after}`).join(", ") || null,
                    team: d.team && arrow(teamName(d.team.before), teamName(d.team.after)),
                    until: d.contractEnd && arrow(String(d.contractEnd.before ?? "none"), String(d.contractEnd.after ?? "none")),
                    salary: d.salary && arrow(fmtMoney(d.salary.before), fmtMoney(d.salary.after)),
                  },
                }))}
              />
            )}
            {arrivals.length > 0 && (
              <p className="px-3 text-[0.8125rem] text-fg-2">
                Only in one of the states: {arrivals.map((d) => `${short.get(d.driverId) ?? "?"} (${d.presence === "new" ? "new" : "gone"})`).join(", ")}.
              </p>
            )}
          </>
        )}
        {tab === "constructors" && (
          <StatTable
            id="career-teams"
            level="primary"
            title="Balance and facilities"
            noun={["constructor", "constructors"]}
            sort={{ key: "delta", dir: "desc" }}
            source="Stored balances of both states. Facility levels are stored values; only buildings whose level changed are listed."
            columns={[
              { key: "team", label: "Constructor" },
              { key: "before", label: heads[0], format: "money", mute: true },
              { key: "after", label: heads[1], format: "money" },
              { key: "delta", label: "Change", format: "signedMoney", strong: true },
              { key: "upgrades", label: "Facility levels" },
            ]}
            rows={teams.map((t) => ({
              id: t.teamId,
              href: `/teams/${t.teamId}?season=${season.id}&tab=money`,
              cells: {
                team: { v: teamName(t.teamId), color: clubs.get(t.teamId)?.color ?? null },
                before: t.balance.before,
                after: t.balance.after,
                delta: t.balance.delta == null ? null : { v: t.balance.delta, tone: t.balance.delta < 0 ? "neg" : undefined },
                upgrades: t.upgrades.map((u) => `${u.facility} ${u.before} → ${u.after}`).join(", ") || null,
              },
            }))}
          />
        )}
        {tab === "results" &&
          (races ? (
            <div className="grid grid-cols-[minmax(0,1fr)] items-start gap-6 xl:grid-cols-2">
              <Scored kind="driver" rows={driverStandings(between)} name={(id) => short.get(id) ?? "—"} seasonId={season.id} races={races} />
              <Scored kind="team" rows={constructorStandings(between)} name={teamName} color={(id) => clubs.get(id)?.color ?? null} seasonId={season.id} races={races} />
            </div>
          ) : (
            <EmptyState title="No race was run between these two dates" />
          ))}
      </div>
    </>
  );
}

/** Round limits and steps for a scale around the values. */
function scaleOf(values: number[]) {
  const [lo, hi] = [Math.min(...values), Math.max(...values)];
  const step = [1, 2, 5, 10, 20].find((s) => (hi - lo) / s <= 6) ?? 20;
  const min = Math.floor(lo / step) * step;
  const max = Math.ceil(hi / step) * step;
  return { min, max, ticks: Array.from({ length: Math.round((max - min) / step) + 1 }, (_, i) => min + i * step) };
}

type Changes = ReturnType<typeof compareStates>;
type Table = ReturnType<typeof constructorStandings>;

/** What moved between the two dates, one line per constructor, the player's own first. */
function Summary({ season, races, own, tableBefore, tableAfter, teams, drivers, contracts, teamName, color, short, dates, now, scorers }: { season: number; scorers: ReturnType<typeof driverStandings>; races: number; own: number | null; tableBefore: Table; tableAfter: Table; teams: Changes["teams"]; drivers: Changes["drivers"]; contracts: Changes["drivers"]; teamName: (id: number | null) => string; color: (id: number) => string | null; short: (id: number) => string; dates: string[]; now: Map<number, CareerState["drivers"][number]> }) {
  const placeOf = (table: Table, id: number) => table.find((t) => t.key === id);
  const rows = teams
    .map((t) => {
      const a = placeOf(tableBefore, t.teamId);
      const b = placeOf(tableAfter, t.teamId);
      return { t, a, b };
    })
    .sort((x, y) => Number(y.t.teamId === own) - Number(x.t.teamId === own) || (x.b?.position ?? 99) - (y.b?.position ?? 99));
  const upgrades = teams.reduce((n, t) => n + t.upgrades.length, 0);
  const growth = drivers.filter((d) => d.rating.delta != null).sort((a, b) => b.rating.delta! - a.rating.delta!);
  const [top, last] = [growth[0], growth.at(-1)];
  const richest = teams.filter((t) => t.balance.delta != null).sort((a, b) => Math.abs(b.balance.delta!) - Math.abs(a.balance.delta!))[0];
  const both = rows.filter((r) => r.a && r.b);
  return (
    <div className="space-y-8">
    {races > 0 && (
      <Slopes
        label={`Constructors, ${dates[0].replace("On ", "")} and ${dates[1].replace("On ", "")}`}
        dates={[dates[0].replace("On ", ""), dates[1].replace("On ", "")]}
        list={both.map(({ t, a, b }) => ({ id: t.teamId, name: teamName(t.teamId), href: `/teams/${t.teamId}?season=${season}`, color: color(t.teamId), from: a!.position, to: b!.position, gained: b!.points - a!.points, own: t.teamId === own }))}
      />
    )}
    <div className="grid grid-cols-[minmax(0,1fr)] items-start gap-6 xl:grid-cols-[minmax(0,3fr)_minmax(0,2fr)]">
      <StatTable
        id="career-summary"
        level="primary"
        title="Constructors"
        subtitle={`${dates[0].replace("On ", "")} to ${dates[1].replace("On ", "")}, ${races} ${races === 1 ? "race" : "races"}`}
        noun={["constructor", "constructors"]}
        source="Position and points of the season of the newer state, sprints included. Balances and facility levels are stored in both states."
        columns={[
          { key: "team", label: "Constructor" },
          { key: "position", label: "Position", align: "right", firstDir: "asc" },
          { key: "gained", label: "Points gained", format: "points", strong: true },
          { key: "points", label: "Points", format: "points", mute: true, priority: 2 },
          { key: "balance", label: "Balance change", format: "signedMoney" },
          ...(upgrades ? [{ key: "facilities", label: "Facilities upgraded", format: "int" as const, mute: true, priority: 2 as const }] : []),
        ]}
        rows={rows.map(({ t, a, b }) => ({
          id: t.teamId,
          href: `/teams/${t.teamId}?season=${season}`,
          cells: {
            team: { v: teamName(t.teamId), color: color(t.teamId), badge: t.teamId === own ? "Yours" : undefined },
            position: b ? { v: b.position, t: a && a.position !== b.position ? `P${a.position} → P${b.position}` : `P${b.position}`, tone: a && a.position !== b.position ? (b.position < a.position ? "pos" : "neg") : undefined } : null,
            gained: b ? b.points - (a?.points ?? 0) : null,
            points: b?.points ?? null,
            balance: t.balance.delta == null ? null : { v: t.balance.delta, tone: t.balance.delta < 0 ? "neg" : undefined },
            facilities: t.upgrades.length ? { v: t.upgrades.length, title: t.upgrades.map((u) => `${u.facility} ${u.before} → ${u.after}`).join(", ") } : 0,
          },
        }))}
      />
      <div className="space-y-6">
        <Panel title="Largest changes">
          <FactGrid
            cols={1}
            items={[
              ...(richest ? [{ label: "Balance", value: `${richest.balance.delta! > 0 ? "+" : ""}${fmtMoney(richest.balance.delta)}`, note: teamName(richest.teamId) }] : []),
              ...(top && top.rating.delta! >= 0.05 ? [{ label: "Driver improved most", value: fmtSigned(top.rating.delta, 1), note: short(top.driverId) }] : []),
              ...(last && last.rating.delta! <= -0.05 ? [{ label: "Driver declined most", value: fmtSigned(last.rating.delta, 1), note: short(last.driverId) }] : []),
              { label: "Facility upgrades", value: upgrades },
              { label: "Contract changes", value: contracts.length },
            ]}
          />
        </Panel>
        {scorers.length > 0 && <Scored kind="driver" rows={scorers} name={short} color={(id) => color(now.get(id)?.teamId ?? -1)} seasonId={season} races={races} title="Best scorers in between" />}
        {contracts.length > 0 && (
          <StatTable
            id="career-contracts"
            title="Contracts"
            noun={["driver", "drivers"]}
            maxHeight="20rem"
            columns={[
              { key: "driver", label: "Driver" },
              { key: "team", label: "Constructor" },
              { key: "until", label: "Until" },
            ]}
            rows={contracts.map((d) => ({
              id: d.driverId,
              href: `/drivers/${d.driverId}?season=${season}&tab=contract`,
              cells: { driver: short(d.driverId), team: d.team ? `${teamName(d.team.before)} → ${teamName(d.team.after)}` : { v: teamName(now.get(d.driverId)?.teamId ?? null), tone: "mute" }, until: d.contractEnd ? `${d.contractEnd.before ?? "none"} → ${d.contractEnd.after ?? "none"}` : { v: String(now.get(d.driverId)?.contractEndSeason ?? "none"), tone: "mute" } },
            }))}
          />
        )}
      </div>
    </div>
    </div>
  );
}

function Scored({ kind, rows, name, color, seasonId, races, title }: { title?: string; kind: "driver" | "team"; rows: ReturnType<typeof driverStandings>; name: (id: number) => string; color?: (id: number) => string | null; seasonId: number; races: number }) {
  return (
    <StatTable
      id={`career-${kind}-points`}
      title={title ?? (kind === "driver" ? "Points scored by drivers" : "Points scored by constructors")}
      subtitle={`${races} ${races === 1 ? "race" : "races"}`}
      noun={kind === "driver" ? ["driver", "drivers"] : ["constructor", "constructors"]}
      sort={{ key: "points", dir: "desc" }}
      columns={[
        { key: "name", label: kind === "driver" ? "Driver" : "Constructor" },
        { key: "points", label: "Points", format: "points", strong: true },
        { key: "wins", label: "Wins", format: "int" },
        { key: "podiums", label: "Podiums", format: "int" },
      ]}
      rows={rows.map((r) => ({ id: r.key, href: `/${kind}s/${r.key}?season=${seasonId}`, cells: { name: color ? { v: name(r.key), color: color(r.key) } : name(r.key), points: r.points, wins: r.wins, podiums: r.podiums } }))}
    />
  );
}
