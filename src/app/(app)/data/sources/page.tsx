import type { Metadata } from "next";
import { headers } from "next/headers";
import Link from "next/link";
import { connection } from "next/server";
import { Suspense } from "react";
import { CareersLight, type CareerRing } from "@/components/stage/careers-light";
import { Stage } from "@/components/stage/stage";
import "@/components/stage/stage-analysis.css";
import { Badge } from "@/components/ui/badge";
import { Seal } from "@/components/ui/seal";
import { buttonClass, EmptyState, PageSkeleton } from "@/components/ui/misc";
import { fmtDate, fmtDateTime } from "@/lib/format";
import { webMutationsEnabled } from "@/lib/mutations";
import { WORKSPACE_RETENTION_DAYS } from "@/ingestion/workspaces";
import { getCurrentWorkspace } from "@/lib/workspace";
import { listSeals, listSeasons, listSources } from "@/services/data";
import { getDb } from "@/db/client";
import { listCareers } from "@/ingestion/career";
import { deleteSourceAction, deleteWorkspaceAction, loadFixtureAction, removeFixtureAction, renameSourceAction } from "../actions";
import { ConfirmSubmit } from "./confirm-submit";
import { CopyLink } from "./copy-link";

export const metadata: Metadata = { title: "Workspace and careers" };

export default function SourcesPage({ searchParams }: PageProps<"/data/sources">) {
  return (
    <Suspense fallback={<PageSkeleton />}>
      <Sources searchParams={searchParams} />
    </Suspense>
  );
}

async function Sources({ searchParams }: { searchParams: PageProps<"/data/sources">["searchParams"] }) {
  await connection();
  const [sources, seasons, ws, sp, h, seals] = await Promise.all([listSources(), listSeasons(), getCurrentWorkspace(), searchParams, headers(), listSeals()]);
  const careers = new Map((ws ? await listCareers(await getDb(), ws.id) : []).map((c) => [c.id, c]));
  const enabled = webMutationsEnabled();
  const hasFixture = sources.some((s) => s.kind === "dev_fixture");
  const origin = `${h.get("x-forwarded-proto") ?? "http"}://${h.get("x-forwarded-host") ?? h.get("host") ?? "localhost:3000"}`;
  // The picture: every career as a ring, a loop for each race of its seasons.
  const rings = sources
    .map((s): CareerRing => ({ name: s.name.replace(/^F1 Manager 24 · /, ""), demo: s.kind === "dev_fixture", seasons: seasons.filter((x) => x.sourceId === s.id).map((x) => ({ year: x.year, done: x.completedRaces, total: x.totalRaces, won: (seals.get(s.id) ?? []).filter((r) => r.year === x.year && r.won != null).sort((a, b) => a.round - b.round).map((r) => r.color) })).sort((a, b) => a.year - b.year) }))
    .filter((r) => r.seasons.some((y) => y.done))
    .slice(0, 5);
  return (
    <>
      <Stage
        title="Workspace and careers"
        size="Workspace"
        description="No account: this browser remembers your workspace."
        art={rings.length > 0 && <CareersLight data={rings} label={`${rings.length === 1 ? "The career" : `${rings.length} careers`} of this workspace as rings: ${rings.map((r) => `${r.name}, ${r.seasons.map((y) => `${y.year} with ${y.done} of ${y.total} races`).join(", ")}`).join("; ")}.`} />}
        reads={rings.length ? "Every ring is a career, every loop a race in the colour of the constructor that won it, clockwise from the back. Dim loops are still to come." : undefined}
      />
      {sp.link === "unknown" && (
        <p role="alert" className="note is-bad mb-8 text-neg">
          That private link does not exist (it may have expired after {WORKSPACE_RETENTION_DAYS} days without a visit, or been deleted).
        </p>
      )}
      <section>
        <h2 className="leaf-title">Careers</h2>
        {seals.size > 0 && <p className="mb-4 max-w-3xl text-[0.8125rem] leading-5 text-fg-2">Every career has a seal: a ring for each season from the inside out, a ray for each race in the colour of the constructor that won it. The longest rays are those of whoever won most often that season. It also stands in the header, and as a <Link href="/poster" className="underline decoration-line-strong underline-offset-4 hover:text-fg">poster</Link>.</p>}
        {sources.length ? (
          <ul className="careers">
            {sources.map((s) => (
              <li key={s.id}>
                {seals.has(s.id) && <Seal races={seals.get(s.id)!} label={`Seal of ${s.name}`} className="career-seal" />}
                {s.kind === "dev_fixture" ? (
                  <p className="career-name">
                    {s.name} <Badge tone="warn">Demo</Badge>
                  </p>
                ) : (
                  <form action={renameSourceAction} className="flex min-w-0 items-center gap-2">
                    <input type="hidden" name="slug" value={s.slug} />
                    <input name="name" key={s.name} defaultValue={s.name} maxLength={100} required aria-label={`Name of ${s.name}`} className="career-name" />
                    <button className={buttonClass("ghost", "sm")}>Rename</button>
                  </form>
                )}
                <form action={deleteSourceAction} className="career-end">
                  <input type="hidden" name="slug" value={s.slug} />
                  <ConfirmSubmit message={`Delete "${s.name}" and all of its seasons and results?`} className={buttonClass("danger", "sm")}>
                    Delete
                  </ConfirmSubmit>
                </form>
                <dl>
                  <div><dt>Seasons</dt><dd className="num">{seasons.filter((x) => x.sourceId === s.id).map((x) => x.year).sort().join(", ") || "—"}</dd></div>
                  <div><dt>State of</dt><dd className="num">{fmtDate(careers.get(s.id)?.date ?? null)}</dd></div>
                  <div><dt>Saves</dt><dd className="num">{careers.get(s.id)?.files ?? "—"}</dd></div>
                  <div><dt>Created</dt><dd className="num">{fmtDateTime(s.createdAt)}</dd></div>
                </dl>
              </li>
            ))}
          </ul>
        ) : (
          <EmptyState title="No careers yet">Import a save, or load the demo career below.</EmptyState>
        )}
      </section>
      <section className="leaf">
        <h2 className="leaf-title">Your private link</h2>
        {ws ? (
          <div className="space-y-4 text-[0.8125rem] text-fg-2">
            <p className="max-w-3xl text-[0.9375rem] leading-6">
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
          <p className="max-w-3xl text-[0.9375rem] leading-6 text-fg-2">
            You have no workspace yet. Importing a save or loading the demo creates one, with a private link to come back to it.
          </p>
        )}
      </section>
      <section id="demo" className="leaf scroll-mt-14">
        <h2 className="leaf-title">Demo career<small>Fictional</small></h2>
        <p className="max-w-3xl text-[0.9375rem] leading-6 text-fg-2">
          Invented drivers, constructors and results, to try every page without a save. The demo is marked as fictional everywhere and stays apart from your careers.
        </p>
        <div className="mt-4 flex gap-2">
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
      </section>
    </>
  );
}
