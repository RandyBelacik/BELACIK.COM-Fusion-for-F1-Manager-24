import type { Metadata } from "next";
import { headers } from "next/headers";
import { connection } from "next/server";
import { Suspense } from "react";
import { PageHeader } from "@/components/layout/page-header";
import { Badge } from "@/components/ui/badge";
import { buttonClass, EmptyState, PageSkeleton, TableWrap } from "@/components/ui/misc";
import { Panel } from "@/components/ui/panel";
import { fmtDateTime } from "@/lib/format";
import { webMutationsEnabled } from "@/lib/mutations";
import { WORKSPACE_RETENTION_DAYS } from "@/ingestion/workspaces";
import { getCurrentWorkspace } from "@/lib/workspace";
import { listSeasons, listSources } from "@/services/data";
import { deleteSourceAction, deleteWorkspaceAction, loadFixtureAction, removeFixtureAction } from "../actions";
import { ConfirmSubmit } from "./confirm-submit";
import { CopyLink } from "./copy-link";

export const metadata: Metadata = { title: "Data sources" };

export default function SourcesPage({ searchParams }: PageProps<"/data/sources">) {
  return (
    <div className="space-y-4">
      <PageHeader
        eyebrow="Data management"
        title="Data sources"
        description="Each source is one independent universe of data: a game career, an external dataset, or the development fixture. Records never mix between sources, and you only ever see the sources of your own private workspace."
      />
      <Suspense fallback={<PageSkeleton />}>
        <Sources searchParams={searchParams} />
      </Suspense>
    </div>
  );
}

async function Sources({ searchParams }: { searchParams: PageProps<"/data/sources">["searchParams"] }) {
  await connection();
  const [sources, seasons, ws, sp, h] = await Promise.all([listSources(), listSeasons(), getCurrentWorkspace(), searchParams, headers()]);
  const enabled = webMutationsEnabled();
  const hasFixture = sources.some((s) => s.kind === "dev_fixture");
  const origin = `${h.get("x-forwarded-proto") ?? "http"}://${h.get("x-forwarded-host") ?? h.get("host") ?? "localhost:3000"}`;
  return (
    <>
      {sp.link === "unknown" && (
        <p role="alert" className="rounded-md border border-neg/30 bg-neg/[0.06] p-3 text-[13px] text-neg">
          That private link does not exist (it may have expired after {WORKSPACE_RETENTION_DAYS} days without a visit, or been deleted).
        </p>
      )}
      <Panel title="Your private workspace" subtitle="No account needed: this browser remembers your workspace">
        {ws ? (
          <div className="space-y-3 text-[13px] text-fg-2">
            <p className="max-w-3xl">
              Anyone with this link can see and change this workspace, so share it only with people you trust. Open it on another device to see the same careers. A workspace that is not opened for {WORKSPACE_RETENTION_DAYS} days is deleted automatically.
            </p>
            <CopyLink href={`${origin}/open/${ws.publicId}`} />
            <form action={deleteWorkspaceAction}>
              <ConfirmSubmit message="Delete this workspace and every career in it? This cannot be undone." className={buttonClass("secondary")}>
                Delete workspace and all data
              </ConfirmSubmit>
            </form>
          </div>
        ) : (
          <p className="max-w-3xl text-[13px] text-fg-2">
            You have no workspace yet. Importing a save (or loading the demo fixture) creates one, and gives you a private link to come back to it.
          </p>
        )}
      </Panel>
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
                  <th className="r" aria-label="Actions" />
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
                    <td className="r">
                      <form action={deleteSourceAction}>
                        <input type="hidden" name="slug" value={s.slug} />
                        <ConfirmSubmit message={`Delete "${s.name}" and all of its seasons and results?`} className="text-xs text-fg-3 hover:text-neg">
                          Delete
                        </ConfirmSubmit>
                      </form>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </TableWrap>
        ) : (
          <EmptyState title="No data sources yet">Sources are created by imports into your workspace.</EmptyState>
        )}
      </Panel>
      <Panel title="Demo data" subtitle="Fictional championship to try the interface without a save">
        <p className="max-w-3xl text-[13px] text-fg-2">
          The fixture contains two seasons with 21 invented drivers and 10 invented teams, including an off-season seat swap and a mid-season driver replacement, to exercise historical team affiliation. It is generated deterministically and stored as its own source in your workspace, clearly marked as fictional, so it can be removed without touching imported game data.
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
        {!enabled && <p className="mt-2 text-xs text-fg-3">Changes are temporarily disabled on this deployment.</p>}
      </Panel>
    </>
  );
}
