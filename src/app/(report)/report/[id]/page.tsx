import type { Metadata } from "next";
import Link from "next/link";
import { connection } from "next/server";
import { notFound } from "next/navigation";
import { Suspense, type ReactNode } from "react";
import clsx from "clsx";
import "@/components/stage/stage-analysis.css";
import { Wordmark } from "@/components/layout/wordmark";
import { PrintButton } from "@/components/report/print-button";
import { ResultsMatrix } from "@/components/tables/results-matrix";
import { FixtureBadge } from "@/components/ui/badge";
import { PageSkeleton } from "@/components/ui/misc";
import { balanceSteps, bothCars, constructorStandings, driverStandings, financeByCategory, pointsShare, retirementRate, wonFromP1 } from "@/lib/analytics";
import { driverName, fmtDate, fmtMoney, fmtNumber, fmtPercent, fmtPoints, fmtSeconds, fmtSigned, nPoints } from "@/lib/format";
import { getDriversByIds, getTeamsByIds, listSeasons, loadFacts } from "@/services/data";
import { getTeamExtended, listTeamBalances } from "@/services/extended";
import { seasonOverview } from "@/services/views";

export const metadata: Metadata = { title: "Season report" };

export default function ReportPage(props: PageProps<"/report/[id]">) {
  return (
    <Suspense fallback={<PageSkeleton />}>
      <Report params={props.params} />
    </Suspense>
  );
}

const plain = (v: number) => fmtSigned(v, Number.isInteger(v) ? 0 : 1);

/** One season on a few printed pages: championships, races, the player's constructor and the career so far. */
async function Report({ params }: Pick<PageProps<"/report/[id]">, "params">) {
  await connection();
  const id = Number((await params).id);
  const all = await listSeasons();
  const season = all.find((s) => s.id === id);
  if (!season) notFound();
  const [ov, career] = await Promise.all([seasonOverview(season), loadFacts({ sourceId: season.sourceId })]);
  const { driverTable, teamTable, results, completed, snapshot, short } = ov;
  const own = ov.playerTeamId != null ? teamTable.find((t) => t.key === ov.playerTeamId) : undefined;
  const main = results.filter((r) => r.session === "race");
  const p1 = wonFromP1(results);
  const out = retirementRate(results);
  const title = ov.title.drivers;
  const seasons = all.filter((s) => s.sourceId === season.sourceId && s.completedRaces && s.year <= season.year).sort((a, b) => a.year - b.year);

  return (
    <article className="paper">
      <div className="no-print mb-10 flex flex-wrap items-center justify-between gap-3 text-[0.8125rem]">
        <Link href={`/seasons/${id}`} className="link">
          Back to the season
        </Link>
        <PrintButton />
      </div>
      <header className="paper-head">
        <p>
          <span>Season report <FixtureBadge kind={season.sourceKind} /></span>
          <Wordmark />
        </p>
        <h1><span className="sr-only">Season report </span>{season.year}</h1>
        <p>{[season.sourceName.replace(/^F1 Manager 24 · /, ""), `after ${completed.length} of ${season.totalRaces} rounds`, snapshot?.asOfDate && `career on ${fmtDate(snapshot.asOfDate)}`].filter(Boolean).join(", ")}</p>
      </header>
      {!completed.length ? (
        <p>No round of this season has results yet.</p>
      ) : (
        <>
          <section aria-label="Season in brief" className="keep">
            <dl className="paper-first">
              <div>
                <dt>{title?.champion != null ? "Champion" : "Championship leader"}</dt>
                <dd>{short.get(title?.champion ?? driverTable[0].key)}<small>{nPoints(driverTable[0].points)}</small></dd>
              </div>
              <div>
                <dt>Leading constructor</dt>
                <dd>{teamTable[0].team.name}<small>{nPoints(teamTable[0].points)}</small></dd>
              </div>
            </dl>
            <Facts
              items={[
                { label: "Different winners", value: driverTable.filter((d) => d.wins).length, note: `in ${completed.length} races` },
                { label: "Won from P1", value: `${p1.converted} of ${p1.races}` },
                { label: "Retirements", value: out ? `${out.k} of ${out.n}` : "—", note: "starts" },
                ...(title && title.champion == null ? [{ label: "Points still available", value: fmtPoints(title.available), note: `${title.alive.size} drivers can still win` }] : []),
              ]}
            />
          </section>
          <div className="grid grid-cols-[minmax(0,1fr)] items-start gap-x-10 md:grid-cols-[minmax(0,3fr)_minmax(0,2fr)] print:grid-cols-[minmax(0,3fr)_minmax(0,2fr)]">
            <Section title="Drivers">
              <Table
                head={["Pos", "Driver", "Constructor", "Wins", "Points", "Gap"]}
                lead
                text={[1, 2]}
                rows={driverTable.map((d) => [d.position, driverName(d.driver), d.team?.name, d.wins, <b key="p">{fmtPoints(d.points)}</b>, d.position === 1 ? "—" : plain(d.points - driverTable[0].points)])}
              />
            </Section>
            <Section title="Constructors">
              <Table lead head={["Pos", "Constructor", "Points", "Gap"]} text={[1]} rows={teamTable.map((t) => [t.position, t.team.name, <b key="p">{fmtPoints(t.points)}</b>, t.position === 1 ? "—" : plain(t.points - teamTable[0].points)])} />
            </Section>
          </div>
          <Section keep title="Races">
            <Table
              head={["Rd", "Grand Prix", "Date", "Pole", "Winner", "Won from", "Margin", "Fastest lap", "Retired"]}
              text={[1, 3, 4, 7]}
              rows={completed.map(({ race }) => {
                const field = main.filter((r) => r.raceId === race.id);
                const [first, second] = [1, 2].map((p) => field.find((r) => r.finishPosition === p));
                const pole = ov.qualifying.find((q) => q.raceId === race.id && q.position === 1);
                const fastest = field.find((r) => r.fastestLap);
                const margin = first?.totalTimeMs && second?.totalTimeMs && first.lapsCompleted === second.lapsCompleted ? second.totalTimeMs - first.totalTimeMs : null;
                return [
                  race.round,
                  race.name,
                  fmtDate(race.raceDate),
                  pole && short.get(pole.driverId),
                  first && short.get(first.driverId),
                  first?.gridPosition != null ? `P${first.gridPosition}` : null,
                  margin == null ? null : fmtSeconds(margin),
                  fastest && short.get(fastest.driverId),
                  field.filter((r) => r.status === "dnf").length,
                ];
              })}
            />
          </Section>
          <Section title="Results by round" wide keep>
            <ResultsMatrix
              rows={driverTable.map((d) => ({ ...d, name: short.get(d.key)! }))}
              races={completed.map(({ race }) => ({ id: race.id, round: race.round, name: race.name, completed: true, hasSprint: race.hasSprint }))}
              results={results}
              qualifying={ov.qualifying}
            />
          </Section>
          {own && (await Own())}
          {seasons.length > 1 && (await Career())}
          <footer className="keep paper-foot">
            <p>
              Results, times and money are values stored by the game. Standings, shares, gaps and rates are calculated from them; ties are broken by countback. A dash means the save does not hold the value. The formulas are in the methodology of the
              application, under Documentation.
            </p>
            <p>F1 Manager 24 career data, not real Formula 1 results. BELACIK.COM Fusion, Build {process.env.NEXT_PUBLIC_BUILD_VERSION}.</p>
          </footer>
        </>
      )}
    </article>
  );

  async function Own() {
    const team = own!;
    const mine = results.filter((r) => r.teamId === team.key);
    const [x, balances] = await Promise.all([getTeamExtended(team.key), listTeamBalances(season!.sourceId)]);
    const both = bothCars(team.key, results);
    const share = pointsShare(team.key, results, ov.rules);
    const stops = retirementRate(mine);
    // The ledger and the balances belong to the season in which the save was made.
    const current = Number(snapshot?.asOfDate?.slice(0, 4)) === season!.year;
    const cats = current ? financeByCategory(x.txns) : [];
    const steps = current ? balanceSteps(balances.filter((b) => b.teamId === team.key)) : [];
    return (
      <Section keep title={`Your constructor: ${team.team.name}`}>
        <Facts
          items={[
            { label: "Championship", value: `P${team.position}`, note: `${nPoints(team.points)}` },
            { label: "Share of all points awarded", value: fmtPercent(share.awarded, 1) },
            ...team.stats.driverContribution.map((d) => ({ label: short.get(d.driverId) ?? "—", value: `${nPoints(d.points)}`, note: d.share == null ? undefined : fmtPercent(d.share, 0) })),
            { label: "Average finish", value: fmtNumber(team.stats.avgFinish, 1), note: "classified" },
            { label: "Both cars in the points", value: `${both.points} of ${both.races}` },
            { label: "Retirements", value: stops ? `${stops.k} of ${stops.n}` : "—", note: "starts of both cars" },
            ...(cats.length
              ? [
                  { label: "Received this season", value: fmtMoney(cats.reduce((a, c) => a + c.income, 0)) },
                  { label: "Paid this season", value: fmtMoney(cats.reduce((a, c) => a + c.expense, 0)) },
                  { label: "Balance", value: fmtMoney(x.balance), note: snapshot?.asOfDate ? `on ${fmtDate(snapshot.asOfDate)}` : undefined },
                ]
              : []),
            ...steps.slice(-1).map((s) => ({ label: `Change since ${fmtDate(s.from.date)}`, value: `${s.change > 0 ? "+" : ""}${fmtMoney(s.change)}` })),
          ]}
        />
      </Section>
    );
  }

  async function Career() {
    const rows = seasons.map((s) => {
      const facts = career.results.filter((r) => r.seasonId === s.id);
      const [drivers, teams] = [driverStandings(facts), constructorStandings(facts)];
      return { s, facts, first: drivers[0], best: teams[0], own: teams.find((t) => t.key === ov.playerTeamId) };
    });
    const [people, teams] = await Promise.all([getDriversByIds([...new Set(rows.map((r) => r.first.key))]), getTeamsByIds([...new Set(rows.map((r) => r.best.key))])]);
    const done = (s: (typeof seasons)[number]) => s.completedRaces === s.totalRaces;
    return (
      <Section keep title="Career so far">
        <Table
          head={["Season", "Rounds", "Drivers' champion", "Points", "Constructors' champion", "Points", ...(own ? [`${own.team.name}`, "Points", "Wins"] : [])]}
          text={[2, 4]}
          rows={rows.map(({ s, first, best, own: o }) => {
            const p = people.find((d) => d.id === first.key);
            return [
              s.year,
              `${s.completedRaces} of ${s.totalRaces}`,
              p ? `${driverName(p)}${done(s) ? "" : ", leading"}` : null,
              fmtPoints(first.points),
              `${teams.find((t) => t.id === best.key)?.name ?? "—"}${done(s) ? "" : ", leading"}`,
              fmtPoints(best.points),
              ...(own ? [o ? `P${o.position}` : null, o ? fmtPoints(o.points) : null, o ? o.wins : null] : []),
            ];
          })}
        />
      </Section>
    );
  }
}

/** Figures with their names above them, four in a line. */
function Facts({ items }: { items: { label: string; value: ReactNode; note?: ReactNode }[] }) {
  return (
    <dl className="paper-facts">
      {items.map((i) => (
        <div key={i.label}>
          <dt>{i.label}</dt>
          <dd>{i.value ?? "—"}{i.note && <small>{i.note}</small>}</dd>
        </div>
      ))}
    </dl>
  );
}

function Section({ title, wide, keep, children }: { title: string; wide?: boolean; /** Not split over two printed pages. */ keep?: boolean; children: ReactNode }) {
  return (
    <section className={clsx("paper-part", keep && "keep")}>
      <h2>{title}</h2>
      {wide ? <div className="paper-matrix">{children}</div> : children}
    </section>
  );
}

/** Plain printed table. `text` lists the columns that hold words; the rest are right-aligned figures. */
function Table({ head, rows, text, lead }: { head: string[]; rows: ReactNode[][]; text: number[]; /** The first row leads the others. */ lead?: boolean }) {
  return (
    <div data-scroll className="overflow-x-auto" tabIndex={0} role="region" aria-label={head.slice(0, 3).join(", ")}>
      <table className={clsx("table-data compact report-table", lead && "is-led")}>
        <thead>
          <tr>
            {head.map((h, i) => (
              <th key={i} className={text.includes(i) ? undefined : "r"}>
                {h}
              </th>
            ))}
          </tr>
        </thead>
        <tbody>
          {rows.map((cells, i) => (
            <tr key={i}>
              {cells.map((c, j) => (
                <td key={j} className={text.includes(j) ? undefined : "r num"}>
                  {c ?? "—"}
                </td>
              ))}
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}
