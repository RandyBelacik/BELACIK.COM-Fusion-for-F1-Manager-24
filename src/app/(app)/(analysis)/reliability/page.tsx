import type { Metadata } from "next";
import { connection } from "next/server";
import { Suspense } from "react";
import { PART_ORDER } from "@/components/extended/labels";
import { Welcome } from "@/components/layout/welcome";
import { Stage } from "@/components/stage/stage";
import { Stops } from "@/components/stage/stops";
import { ThreadLight, type ThreadData } from "@/components/stage/thread-light";
import { Wear } from "@/components/stage/wear";
import { StatTable, type StatCell } from "@/components/tables/stat-table";
import { EmptyState, PageSkeleton } from "@/components/ui/misc";
import { pickTab, Tabs } from "@/components/ui/tabs";
import { longestFinishing, retirementRate, type ResultFact } from "@/lib/analytics";
import { driverName, fmtDate, fmtPercent, humanize } from "@/lib/format";
import { resolveSeason } from "@/services/data";
import { listCarParts, listPowertrain } from "@/services/extended";
import { seasonOverview } from "@/services/views";

export const metadata: Metadata = { title: "Reliability" };

const TABS = [
  { id: "retirements", label: "Retirements" },
  { id: "parts", label: "Fitted parts" },
  { id: "power-units", label: "Power units" },
];
/** Condition bands of the parts table. As everywhere, a stronger shade is the better value. */
const wear = (c: number) => (c < 0.2 ? 1 : c < 0.4 ? 2 : c < 0.6 ? 3 : c < 0.8 ? 4 : 5);

export default function ReliabilityPage(props: PageProps<"/reliability">) {
  return (
    <Suspense fallback={<PageSkeleton />}>
      <Reliability searchParams={props.searchParams} />
    </Suspense>
  );
}

async function Reliability({ searchParams }: { searchParams: PageProps<"/reliability">["searchParams"] }) {
  await connection();
  const sp = await searchParams;
  const { season, whole: every, view, run } = await resolveSeason(sp.season, "/reliability");
  if (!season) return <Welcome />;
  const tab = pickTab(TABS, sp.tab);
  // Parts and power units are kept for the current season; retirements can be counted over the career.
  const whole = every && tab === "retirements";
  const [ov, parts, usage] = await Promise.all([seasonOverview(season, whole), listCarParts(season.sourceId), listPowertrain(season.id)]);
  const asOf = ov.snapshot?.asOfDate;
  const threads = threadsOf(ov);
  const rate = retirementRate(ov.results);
  const unknown = (rate?.k ?? 0) - threads.cuts.length;
  const [first, last] = [run[0]?.year, run.at(-1)?.year];

  return (
    <>
      <Stage
        title="Reliability"
        kicker={<>{whole ? `${first} to ${last}` : `Season ${season.year}`}<span>{tab === "parts" && asOf ? `Cars as of ${fmtDate(asOf)}` : `${ov.completed.length} ${ov.completed.length === 1 ? "race" : "races"} run`}</span></>}
        tall
        art={rate && threads.whole.length + threads.cuts.length > 0 && <ThreadLight data={threads} label={`${rate.n} starts, ${rate.k} of them ended before the flag. The newest: ${threads.cuts.slice(-3).reverse().map((c) => `${c.name}, ${threads.races[c.race].name}, lap ${c.laps}`).join("; ") || "none"}.`} />}
        reads={rate ? `Every start is a thread, from the start of the race down to the flag. Where a car stopped, it is cut and glows. The newest race hangs in front.${unknown > 0 ? ` ${unknown} without a stored lap are left out.` : ""}` : undefined}
        meta={rate ? [{ label: "Retired", value: `${rate.k} of ${rate.n.toLocaleString("en-GB")} starts` }, { label: "Rate", value: fmtPercent(rate.rate, 1) }] : undefined}
      />
      <Tabs items={TABS} current={tab} label="Reliability" href={(t) => `/reliability?season=${view}${t === "retirements" ? "" : `&tab=${t}`}`} />
      <div className="mt-4">
        {tab === "retirements" && <Retirements ov={ov} seasonId={view} threads={threads} unknown={unknown} whole={whole} />}
        {tab === "parts" && <FittedParts ov={ov} parts={parts} />}
        {tab === "power-units" && <PowerUnits ov={ov} usage={usage} limits={season.rules} />}
      </div>
    </>
  );
}

type Overview = Awaited<ReturnType<typeof seasonOverview>>;

/** The picture: two lanes for each constructor in the order of the table, one row for each race. */
function threadsOf(ov: Overview): ThreadData {
  const main = ov.results.filter((r) => r.session === "race" && r.status !== "dns");
  const run = ov.raceList.filter((r) => main.some((x) => x.raceId === r.race.id));
  const teams = ov.teamTable.map((t) => t.key);
  const data: ThreadData = { races: [], lanes: ov.teamTable.flatMap((t) => [t.team.color, t.team.color]), whole: [], cuts: [] };
  run.forEach(({ race }, i) => {
    data.races.push({ id: race.id, name: race.name });
    const rows = main.filter((r) => r.raceId === race.id);
    const laps = Math.max(0, ...rows.map((r) => r.lapsCompleted ?? 0));
    const seen = new Map<number, number>();
    for (const r of rows) {
      const nth = seen.get(r.teamId) ?? 0;
      seen.set(r.teamId, nth + 1);
      if (nth > 1) continue;
      const lane = teams.indexOf(r.teamId) * 2 + nth;
      if (r.status !== "dnf") data.whole.push(i * 100 + lane);
      else if (r.lapsCompleted != null && laps) {
        const driver = ov.driversById.get(r.driverId);
        data.cuts.push({ race: i, lane, share: +Math.min(1, r.lapsCompleted / laps).toFixed(3), laps: r.lapsCompleted, name: driver ? driverName(driver) : "Unknown", short: ov.short.get(r.driverId) ?? "" });
      }
    }
  });
  return data;
}

const RATE = [
  { key: "out", label: "Retired", format: "int" as const, better: "low" as const },
  { key: "starts", label: "Starts", format: "int" as const, mute: true },
  { key: "rate", label: "Rate", format: "pct" as const, better: "low" as const },
  { key: "range", label: "95 % range", align: "right" as const, mute: true, priority: 2 as const, title: "Wilson interval: with this few races the true rate could lie anywhere in the band. The bright mark is the rate counted, the dashed line that of the whole field" },
  { key: "last", label: "Last retirement", priority: 3 as const, mute: true },
];
function rateCells(rows: ResultFact[], raceName: (round: number) => string, field: { rate: number; most: number }, color?: string | null): Record<string, StatCell> {
  const rate = retirementRate(rows);
  const last = rows.filter((r) => r.session === "race" && r.status === "dnf").at(-1);
  return {
    out: rate?.k ?? null,
    starts: rate?.n ?? null,
    rate: rate?.rate ?? null,
    range: rate ? { v: rate.high, t: `${fmtPercent(rate.low, 0)} to ${fmtPercent(rate.high, 0)}`, span: { from: rate.low, to: rate.high, at: rate.rate, field: field.rate, most: field.most, color, label: `${fmtPercent(rate.rate, 0)} counted, ${fmtPercent(rate.low, 0)} to ${fmtPercent(rate.high, 0)} possible, ${fmtPercent(field.rate, 0)} in the whole field` } } : null,
    last: last ? { v: raceName(last.round), href: `/races/${last.raceId}`, sub: last.lapsCompleted != null ? `lap ${last.lapsCompleted}` : undefined } : null,
  };
}

function Retirements({ ov, seasonId, threads, unknown, whole }: { ov: Overview; seasonId: string; threads: ThreadData; unknown: number; whole: boolean }) {
  const raceName = (round: number) => ov.raceList.find((r) => r.race.round === round)?.race.name ?? `Round ${round}`;
  if (!ov.results.length) return <EmptyState title="No race has been run yet" />;
  const race = new Map(ov.raceList.map((r) => [r.race.id, r.race]));
  const named = (id: number) => `${race.get(id)?.name ?? "—"}${whole ? ` ${(race.get(id)?.raceDate ?? "").slice(0, 4)}` : ""}`;
  const best = longestFinishing(ov.results, ov.raceList.map((r) => r.race.id));
  // One scale for both tables, up to the highest rate that is still possible for anyone.
  const field = {
    rate: retirementRate(ov.results)?.rate ?? 0,
    most: Math.max(0.01, ...[...ov.teamTable.map((t) => ov.results.filter((r) => r.teamId === t.key)), ...ov.driverTable.map((d) => ov.results.filter((r) => r.driverId === d.key))].map((l) => retirementRate(l)?.high ?? 0)),
  };
  const holder = best && ov.driversById.get(best.runs[0].driverId);
  return (
    <div className="space-y-8">
      <Stops
        stops={threads.cuts.map((c) => ({ id: threads.races[c.race].id, share: c.share, laps: c.laps, name: c.name, short: c.short, race: named(threads.races[c.race].id), color: threads.lanes[c.lane] }))}
        unknown={unknown}
        best={best && holder ? { n: best.n, name: driverName(holder), href: `/drivers/${best.runs[0].driverId}?season=${seasonId}`, note: `${named(best.runs[0].from)} to ${named(best.runs[0].to)}${best.runs.length > 1 ? `, and ${best.runs.length - 1} more as long` : ""}` } : null}
      />
    <div className="grid grid-cols-[minmax(0,1fr)] items-start gap-6 xl:grid-cols-2">
      <StatTable
        id="retire-teams"
        level="primary"
        title="By constructor"
        subtitle="Both cars"
        noun={["constructor", "constructors"]}
        sort={{ key: "rate", dir: "desc" }}
        columns={[{ key: "name", label: "Constructor" }, ...RATE]}
        rows={ov.teamTable.map((t) => ({
          id: t.key,
          href: `/teams/${t.key}?season=${seasonId}`,
          cells: { name: { v: t.team.name, color: t.team.color }, ...rateCells(ov.results.filter((r) => r.teamId === t.key), raceName, field, t.team.color) },
        }))}
        source="Stored results. The save does not record why a car stopped, so accidents and mechanical failures cannot be told apart."
      />
      <StatTable
        id="retire-drivers"
        title="By driver"
        noun={["driver", "drivers"]}
        sort={{ key: "rate", dir: "desc" }}
        columns={[{ key: "name", label: "Driver" }, ...RATE]}
        rows={ov.driverTable.map((d) => ({
          id: d.key,
          href: `/drivers/${d.key}?season=${seasonId}`,
          cells: { name: { v: driverName(d.driver), color: d.team?.color ?? null }, ...rateCells(ov.results.filter((r) => r.driverId === d.key), raceName, field, d.team?.color) },
        }))}
      />
    </div>
    </div>
  );
}

function FittedParts({ ov, parts }: { ov: Overview; parts: Awaited<ReturnType<typeof listCarParts>> }) {
  if (!parts.length) return <EmptyState title="No fitted parts stored">Import the save again: earlier versions of Fusion did not read the condition of fitted parts.</EmptyState>;
  const types = PART_ORDER.filter((p) => parts.some((x) => x.partType === p));
  const cars = ov.teamTable.flatMap((t) => [1, 2].map((car) => ({ t, car, own: parts.filter((p) => p.teamId === t.key && p.car === car) }))).filter((c) => c.own.length);
  return (
    <>
    <Wear cars={cars.map(({ t, car, own }) => ({ key: `${t.key}-${car}`, team: t.team.name, car, color: t.team.color, href: `/teams/${t.key}?tab=car`, parts: types.flatMap((p) => { const x = own.find((o) => o.partType === p); return x?.condition == null ? [] : [{ name: humanize(p), condition: x.condition }]; }) })).filter((c) => c.parts.length)} />
    <StatTable
      id="fitted-parts"
      level="primary"
      title="Condition of the fitted parts"
      noun={["car", "cars"]}
      sort={{ key: "lowest", dir: "asc" }}
      source="Stored condition of the part on each car at the date of the save, 100 % is new. A stronger shade is a fresher part. Differences between cars also come from when a part was last changed."
      columns={[
        { key: "car", label: "Car" },
        { key: "lowest", label: "Most worn", format: "pct", firstDir: "asc", strong: true },
        ...types.map((p) => ({ key: p, label: humanize(p), format: "pct" as const, firstDir: "asc" as const, priority: 2 as const })),
        { key: "worst", label: "Part", mute: true, title: "The most worn part of the car" },
        { key: "fault", label: "Fault", priority: 2 },
      ]}
      rows={cars.map(({ t, car, own }) => ({
        id: `${t.key}-${car}`,
        href: `/teams/${t.key}?tab=car`,
        cells: {
          car: { v: `${t.team.name} ${car}`, color: t.team.color },
          lowest: Math.min(...own.flatMap((p) => (p.condition == null ? [] : [p.condition]))),
          ...Object.fromEntries(
            types.map((p): [string, StatCell] => {
              const x = own.find((o) => o.partType === p);
              return [p, x?.condition == null ? null : { v: x.condition, heat: wear(x.condition), title: x.designNumber != null ? `Design ${x.designNumber}` : undefined }];
            }),
          ),
          worst: humanize([...own].filter((p) => p.condition != null).sort((a, b) => a.condition! - b.condition!)[0]?.partType ?? ""),
          fault: own.filter((p) => p.fault).map((p) => `${humanize(p.partType)}, ${p.fault}`).join("; ") || null,
        },
      }))}
    />
    </>
  );
}

function PowerUnits({ ov, usage, limits }: { ov: Overview; usage: Awaited<ReturnType<typeof listPowertrain>>; limits: { engineLimit: number | null; ersLimit: number | null; gearboxLimit: number | null } | null }) {
  if (!usage.length) return <EmptyState title="No component use stored">The game keeps it for the current season. Import a save of this season with the current version of Fusion to add it.</EmptyState>;
  const last = Math.max(...usage.map((u) => u.round));
  const kinds = [
    { key: "engines", label: "Engine", limit: limits?.engineLimit },
    { key: "ers", label: "ERS", limit: limits?.ersLimit },
    { key: "gearboxes", label: "Gearbox", limit: limits?.gearboxLimit },
  ] as const;
  const left = ov.calendar.filter((r) => !r.completed).length;
  return (
    <StatTable
      id="power-units"
      level="primary"
      title={`Components used up to round ${last}`}
      subtitle={`${left} rounds left`}
      noun={["car", "cars"]}
      sort={{ key: "engines", dir: "desc" }}
      source={`Stored use per car and the limits of the season's regulations${limits ? "" : " (not stored for this season)"}. Amber: the limit is reached, so another unit exceeds it.`}
      columns={[{ key: "car", label: "Car" }, ...kinds.map((k) => ({ key: k.key, label: k.label, title: k.limit ? `Used of ${k.limit} allowed` : undefined, format: "int" as const })), { key: "change", label: "Last change", mute: true, priority: 2 }]}
      rows={ov.teamTable.flatMap((t) =>
        [1, 2].flatMap((car) => {
          const own = usage.filter((u) => u.teamId === t.key && u.car === car);
          const now = own.find((u) => u.round === last);
          if (!now) return [];
          const at = [...own].reverse().find((u, i, a) => a[i + 1] && kinds.some((k) => a[i + 1][k.key] !== u[k.key]));
          const race = at && ov.raceList.find((r) => r.race.round === at.round)?.race;
          return [
            {
              id: `${t.key}-${car}`,
              href: `/teams/${t.key}?tab=car`,
              cells: {
                car: { v: `${t.team.name} ${car}`, color: t.team.color },
                ...Object.fromEntries(kinds.map((k) => [k.key, { v: now[k.key], t: k.limit ? `${now[k.key]}/${k.limit}` : undefined, pips: k.limit ? { used: now[k.key], limit: k.limit } : undefined, tone: k.limit && now[k.key] >= k.limit ? ("warn" as const) : undefined }])),
                change: race ? { v: `R${race.round} ${race.name}`, href: `/races/${race.id}` } : null,
              },
            },
          ];
        }),
      )}
    />
  );
}
