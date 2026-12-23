import type { Metadata } from "next";
import { headers } from "next/headers";
import { connection } from "next/server";
import { Suspense } from "react";
import { PageHeader } from "@/components/layout/page-header";
import { Badge } from "@/components/ui/badge";
import { buttonClass, EmptyState, PageSkeleton, TableWrap } from "@/components/ui/misc";
import { Panel } from "@/components/ui/panel";
import { fmtDate, fmtDateTime } from "@/lib/format";
import { webMutationsEnabled } from "@/lib/mutations";
import { WORKSPACE_RETENTION_DAYS } from "@/ingestion/workspaces";
import { getCurrentWorkspace } from "@/lib/workspace";
import { listSeasons, listSources } from "@/services/data";
import { getDb } from "@/db/client";
import { listCareers } from "@/ingestion/career";
import { deleteSourceAction, deleteWorkspaceAction, loadFixtureAction, removeFixtureAction, renameSourceAction } from "../actions";
import { ConfirmSubmit } from "./confirm-submit";
import { CopyLink } from "./copy-link";

export const metadata: Metadata = { title: "Workspace and careers" };

export default function SourcesPage({ searchParams }: PageProps<"/data/sources">) {
  return (
    <>
      <PageHeader title="Workspace and careers" />
      <Suspense fallback={<PageSkeleton />}>
        <div className="space-y-6">
          <Sources searchParams={searchParams} />
        </div>
      </Suspense>
    </>
  );
}

async function Sources({ searchParams }: { searchParams: PageProps<"/data/sources">["searchParams"] }) {
  await connection();
  const [sources, seasons, ws, sp, h] = await Promise.all([listSources(), listSeasons(), getCurrentWorkspace(), searchParams, headers()]);
  const careers = new Map((ws ? await listCareers(await getDb(), ws.id) : []).map((c) => [c.id, c]));
  const enabled = webMutationsEnabled();
  const hasFixture = sources.some((s) => s.kind === "dev_fixture");
  const origin = `${h.get("x-forwarded-proto") ?? "http"}://${h.get("x-forwarded-host") ?? h.get("host") ?? "localhost:3000"}`;
  return (
    <>
      {sp.link === "unknown" && (
        <p role="alert" className="rounded-sm border border-neg/40 px-3 py-2 text-[13px] text-neg">
          That private link does not exist (it may have expired after {WORKSPACE_RETENTION_DAYS} days without a visit, or been deleted).
        </p>
      )}
      <Panel title="Your private workspace" subtitle="No account: this browser remembers it">
        {ws ? (
          <div className="space-y-3 text-[13px] text-fg-2">
            <p className="max-w-3xl">
              Anyone with this link can see and change this workspace, so share it only with people you trust. Open it on another device to see the same careers. A workspace that is not opened for {WORKSPACE_RETENTION_DAYS} days is deleted automatically.
            </p>
            <CopyLink href={`${origin}/open/${ws.publicId}`} />
            <form action={deleteWorkspaceAction}>
              <ConfirmSubmit message="Delete this workspace and every career in it? This cannot be undone." className={buttonClass("danger")}>
                Delete workspace and all data
              </ConfirmSubmit>
            </form>
          </div>
        ) : (
          <p className="max-w-3xl text-[13px] text-fg-2">
            You have no workspace yet. Importing a save or loading the demo creates one, with a private link to come back to it.
          </p>
        )}
      </Panel>
      <Panel title="Careers" flush>
        {sources.length ? (
          <TableWrap>
            <table className="table-data">
              <thead>
                <tr>
                  <th>Name</th>
                  <th>Seasons</th>
                  <th>State of</th>
                  <th className="r">Saves</th>
                  <th>Created</th>
                  <th className="r" aria-label="Actions" />
                </tr>
              </thead>
              <tbody>
                {sources.map((s) => (
                  <tr key={s.id}>
                    <td className="font-medium">
                      {s.kind === "dev_fixture" ? (
                        <>
                          {s.name} <Badge tone="warn">Demo</Badge>
                        </>
                      ) : (
                        <form action={renameSourceAction} className="flex min-w-56 gap-2">
                          <input type="hidden" name="slug" value={s.slug} />
                          <input name="name" key={s.name} defaultValue={s.name} maxLength={100} required aria-label={`Name of ${s.name}`} className="field h-8 min-w-0 flex-1 font-medium" />
                          <button className={buttonClass("ghost", "sm")}>Rename</button>
                        </form>
                      )}
                    </td>
                    <td className="num text-fg-2">
                      {seasons
                        .filter((x) => x.sourceId === s.id)
                        .map((x) => x.year)
                        .sort()
                        .join(", ") || "—"}
                    </td>
                    <td className="num text-fg-2">{fmtDate(careers.get(s.id)?.date ?? null)}</td>
                    <td className="r num text-fg-2">{careers.get(s.id)?.files ?? "—"}</td>
                    <td className="text-fg-3">{fmtDateTime(s.createdAt)}</td>
                    <td className="r">
                      <form action={deleteSourceAction}>
                        <input type="hidden" name="slug" value={s.slug} />
                        <ConfirmSubmit message={`Delete "${s.name}" and all of its seasons and results?`} className={buttonClass("danger", "sm")}>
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
          <EmptyState title="No careers yet">Import a save, or load the demo career below.</EmptyState>
        )}
      </Panel>
      <Panel id="demo" title="Demo career" subtitle="Fictional">
        <p className="max-w-3xl text-[13px] text-fg-2">
          Invented drivers, constructors and results, to try every page without a save. The demo is marked as fictional everywhere and stays apart from your careers.
        </p>
        <div className="mt-3 flex gap-2">
          {hasFixture ? (
            <form action={removeFixtureAction}>
              <ConfirmSubmit disabled={!enabled} message="Remove the demo career and all of its records?" className={buttonClass("danger")}>
                Remove the demo career
              </ConfirmSubmit>
            </form>
          ) : (
            <form action={loadFixtureAction}>
              <button disabled={!enabled} className={buttonClass("secondary")}>
                Load the demo career
              </button>
            </form>
          )}
        </div>
        {!enabled && <p className="mt-2 text-xs text-fg-3">Changes are temporarily disabled on this deployment.</p>}
      </Panel>
    </>
  );
}
