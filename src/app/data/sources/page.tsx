import type { Metadata } from "next";
import { connection } from "next/server";
import { Suspense } from "react";
import { PageHeader } from "@/components/layout/page-header";
import { Badge } from "@/components/ui/badge";
import { buttonClass, EmptyState, PageSkeleton, TableWrap } from "@/components/ui/misc";
import { Panel } from "@/components/ui/panel";
import { fmtDateTime } from "@/lib/format";
import { webMutationsEnabled } from "@/lib/mutations";
import { listSeasons, listSources } from "@/services/data";
import { loadFixtureAction, removeFixtureAction } from "../actions";
import { ConfirmSubmit } from "./confirm-submit";

export const metadata: Metadata = { title: "Data sources" };

export default function SourcesPage() {
  return (
    <div className="space-y-4">
      <PageHeader
        eyebrow="Data management"
        title="Data sources"
        description="Each source is one independent universe of data: a game career, an external dataset, or the development fixture. Records never mix between sources."
      />
      <Suspense fallback={<PageSkeleton />}>
        <Sources />
      </Suspense>
    </div>
  );
}

async function Sources() {
  await connection();
  const [sources, seasons] = await Promise.all([listSources(), listSeasons()]);
  const enabled = webMutationsEnabled();
  const hasFixture = sources.some((s) => s.kind === "dev_fixture");
  return (
    <>
      <Panel title="Sources" flush>
        {sources.length ? (
          <TableWrap>
            <table className="table-data">
              <thead>
                <tr>
                  <th>Name</th>
                  <th>Slug</th>
                  <th>Game</th>
                  <th>Kind</th>
                  <th>Seasons</th>
                  <th>Created</th>
                </tr>
              </thead>
              <tbody>
                {sources.map((s) => (
                  <tr key={s.id}>
                    <td className="font-medium">{s.name}</td>
                    <td className="font-mono text-xs text-fg-2">{s.slug}</td>
                    <td className="font-mono text-xs">{s.game}</td>
                    <td>{s.kind === "dev_fixture" ? <Badge tone="warn">Fixture</Badge> : <Badge>{s.kind.replace("_", " ")}</Badge>}</td>
                    <td className="num font-mono text-fg-2">
                      {seasons
                        .filter((x) => x.sourceId === s.id)
                        .map((x) => x.year)
                        .sort()
                        .join(", ") || "—"}
                    </td>
                    <td className="text-fg-3">{fmtDateTime(s.createdAt)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </TableWrap>
        ) : (
          <EmptyState title="No data sources yet">Sources are created by imports.</EmptyState>
        )}
      </Panel>
      <Panel title="Development fixture" subtitle="Fictional championship used to develop and test the interface">
        <p className="max-w-3xl text-[13px] text-fg-2">
          The fixture contains two seasons with 21 invented drivers and 10 invented teams, including an off-season seat swap and a mid-season driver replacement, to exercise historical team affiliation. It is generated deterministically and stored as its own source, so it can be removed without touching imported game data.
        </p>
        <div className="mt-3 flex gap-2">
          {hasFixture ? (
            <form action={removeFixtureAction}>
              <ConfirmSubmit disabled={!enabled} message="Remove the development fixture and all of its fictional records?" className={buttonClass("secondary")}>
                Remove fixture
              </ConfirmSubmit>
            </form>
          ) : (
            <form action={loadFixtureAction}>
              <button disabled={!enabled} className={buttonClass("secondary")}>
                Load fixture
              </button>
            </form>
          )}
        </div>
        {!enabled && <p className="mt-2 text-xs text-fg-3">Changes from the web interface are disabled on this deployment.</p>}
      </Panel>
    </>
  );
}
