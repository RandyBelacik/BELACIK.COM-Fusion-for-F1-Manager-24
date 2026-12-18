import type { Metadata } from "next";
import { RecordVisit } from "@/components/layout/record-visit";
import Link from "next/link";
import { connection } from "next/server";
import { notFound } from "next/navigation";
import { Suspense } from "react";
import { ChevronLeft, ChevronRight, Flag, Timer } from "lucide-react";
import { RaceExtended } from "@/components/extended/race-extended";
import { Podium, RaceFacts, RaceNumbers } from "@/components/race/race-summary";
import { PageHeader } from "@/components/layout/page-header";
import { Badge, FixtureBadge, StatusBadge } from "@/components/ui/badge";
import { ButtonLink, EmptyState, Explain, PageSkeleton, PositionCell, TableWrap, TeamSwatch } from "@/components/ui/misc";
import { Panel } from "@/components/ui/panel";
import { driverCode, driverName, fmtDate, fmtLapTime, fmtPoints, fmtSigned } from "@/lib/format";
import { getRace, getRaceNeighbours, getRaceResults } from "@/services/data";

export const metadata: Metadata = { title: "Race result" };

export default function RacePage(props: PageProps<"/races/[id]">) {
  return (
    <Suspense fallback={<PageSkeleton />}>
      <Race params={props.params} />
    </Suspense>
  );
}

type Rows = Awaited<ReturnType<typeof getRaceResults>>["results"];

function ResultTable({ rows }: { rows: Rows }) {
  return (
    <TableWrap>
      <table className="table-data">
        <thead>
          <tr>
            <th className="r w-10">Pos</th>
            <th>Driver</th>
            <th>Team</th>
            <th className="r">Grid</th>
            <th className="r" title="Positions gained (grid − finish), classified finishers only">
              +/−
            </th>
            <th className="r">Laps</th>
            <th>Status</th>
            <th className="r">Pts</th>
          </tr>
        </thead>
        <tbody>
          {rows.map(({ result, driver, team }) => {
            const delta = result.finishPosition != null && result.gridPosition != null ? result.gridPosition - result.finishPosition : null;
            return (
              <tr key={result.id}>
                <td className="r">
                  <PositionCell position={result.finishPosition} />
                </td>
                <td>
                  <Link href={`/drivers/${driver.id}`} className="flex items-center gap-2 hover:text-accent">
                    <TeamSwatch color={team.color} />
                    <span className="font-mono text-[11px] text-fg-3">{driverCode(driver)}</span>
                    <span className="font-medium">{driverName(driver)}</span>
                    {result.fastestLap && (
                      <span title="Fastest lap" className="text-cyan">
                        <Timer className="size-3.5" aria-label="Fastest lap" />
                      </span>
                    )}
                  </Link>
                </td>
                <td>
                  <Link href={`/teams/${team.id}`} className="text-fg-2 hover:text-accent">
                    {team.name}
                  </Link>
                </td>
                <td className="r num text-fg-2">{result.gridPosition ?? "—"}</td>
                <td className={`r num ${delta == null ? "text-fg-3" : delta > 0 ? "text-pos" : delta < 0 ? "text-neg" : "text-fg-3"}`}>
                  {delta == null ? "—" : fmtSigned(delta, 0)}
                </td>
                <td className="r num text-fg-2">{result.lapsCompleted ?? "—"}</td>
                <td>
                  <StatusBadge status={result.status} />
                </td>
                <td className="r num font-semibold">{fmtPoints(result.points)}</td>
              </tr>
            );
          })}
        </tbody>
      </table>
    </TableWrap>
  );
}

async function Race({ params }: { params: PageProps<"/races/[id]">["params"] }) {
  await connection();
  const id = Number((await params).id);
  if (!Number.isInteger(id)) notFound();
  const race = await getRace(id);
  if (!race) notFound();
  const [{ results, qualifying }, nav] = await Promise.all([getRaceResults(id), getRaceNeighbours(race.season.id, race.race.round)]);
  const main = results.filter((r) => r.result.session === "race");
  const sprint = results.filter((r) => r.result.session === "sprint");
  const poleMs = qualifying[0]?.q.bestLapMs ?? null;
  const winner = main.find((r) => r.result.finishPosition === 1);

  return (
    <div className="space-y-4">
      <RecordVisit kind="race" label={`${race.season.year} ${race.race.name}`} detail={`Round ${race.race.round}`} href={`/races/${id}`} />
      <PageHeader
        icon={<Flag strokeWidth={1.75} />}
        eyebrow={`Round ${race.race.round}, ${race.season.year}`}
        title={
          <span className="flex items-center gap-2">
            {race.race.name} <FixtureBadge kind={race.sourceKind} />
          </span>
        }
        meta={[
          { label: "Circuit", value: race.circuitName },
          { label: "Country", value: race.race.country },
          { label: "Date", value: fmtDate(race.race.raceDate) },
          { label: "Career", value: race.sourceName },
        ]}
        actions={
          <>
            {race.race.hasSprint && <Badge tone="cyan">Sprint weekend</Badge>}
            {race.race.completed ? <StatusBadge status="completed" /> : <Badge>Scheduled</Badge>}
            {nav.prev && (
              <ButtonLink href={`/races/${nav.prev.id}`} variant="ghost" aria-label={`Previous: ${nav.prev.name}`}>
                <ChevronLeft className="size-4" /> R{nav.prev.round}
              </ButtonLink>
            )}
            {nav.next && (
              <ButtonLink href={`/races/${nav.next.id}`} variant="ghost" aria-label={`Next: ${nav.next.name}`}>
                R{nav.next.round} <ChevronRight className="size-4" />
              </ButtonLink>
            )}
          </>
        }
      />
      {!race.race.completed ? (
        <Panel>
          <EmptyState title="No results yet">This round has not been run in the imported data.</EmptyState>
        </Panel>
      ) : (
        <>
          <Panel
            title="Race summary"
            subtitle={winner ? `${driverName(winner.driver)} won the ${race.race.name}` : undefined}
          >
            <div className="grid gap-6 lg:grid-cols-[minmax(0,1.3fr)_minmax(0,1fr)_minmax(0,14rem)] lg:items-center">
              <Podium rows={main} />
              <RaceFacts results={{ results, qualifying }} />
              <RaceNumbers rows={results} />
            </div>
          </Panel>
          <div className="grid gap-4 xl:grid-cols-3">
            <div className="space-y-4 xl:col-span-2">
              <Panel title="Race classification" flush>
                <ResultTable rows={main} />
              </Panel>
              {sprint.length > 0 && (
                <Panel title="Sprint classification" flush>
                  <ResultTable rows={sprint} />
                </Panel>
              )}
            </div>
            <Panel title="Qualifying" flush>
              {qualifying.length ? (
                <TableWrap>
                  <table className="table-data">
                    <thead>
                      <tr>
                        <th className="r w-10">Pos</th>
                        <th>Driver</th>
                        <th className="r">Best lap</th>
                        <th className="r">Gap</th>
                      </tr>
                    </thead>
                    <tbody>
                      {qualifying.map(({ q, driver, team }) => (
                        <tr key={q.id}>
                          <td className="r">
                            <PositionCell position={q.position} />
                          </td>
                          <td>
                            <span className="flex items-center gap-2">
                              <TeamSwatch color={team.color} />
                              <span className="font-mono text-[11px] text-fg-3">{driverCode(driver)}</span>
                              {driver.lastName}
                            </span>
                          </td>
                          <td className="r num text-xs">{fmtLapTime(q.bestLapMs)}</td>
                          <td className="r num text-xs text-fg-3">
                            {poleMs != null && q.bestLapMs != null && q.position > 1 ? `+${((q.bestLapMs - poleMs) / 1000).toFixed(3)}` : "—"}
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </TableWrap>
              ) : (
                <p className="p-4 text-[13px] text-fg-3">No qualifying data in this source.</p>
              )}
              <div className="border-t border-line px-4 pb-3">
                <Explain>Qualifying position is the final qualifying classification. The race grid can differ because of penalties.</Explain>
              </div>
            </Panel>
          </div>
        </>
      )}

      <Suspense fallback={null}>
        <RaceExtended raceId={id} />
      </Suspense>
    </div>
  );
}
