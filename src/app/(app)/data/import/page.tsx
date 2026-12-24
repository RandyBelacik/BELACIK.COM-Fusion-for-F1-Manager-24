import type { Metadata } from "next";
import { connection } from "next/server";
import { Suspense } from "react";
import { SaveTip } from "@/components/data/save-tip";
import { PageHeader } from "@/components/layout/page-header";
import { Skeleton } from "@/components/ui/misc";
import { Panel } from "@/components/ui/panel";
import { getDb } from "@/db/client";
import { listCareers } from "@/ingestion/career";
import { MAX_IMPORT_BYTES } from "@/ingestion/import-service";
import { webMutationsEnabled } from "@/lib/mutations";
import { getCurrentWorkspace } from "@/lib/workspace";
import { resolveSeason } from "@/services/data";
import { UploadForm } from "./upload-form";

export const metadata: Metadata = { title: "Import a save" };

const FACTS: [string, string][] = [
  ["Which files", "F1 Manager 24 career saves (.sav). Checked with saves of game version 1.11, up to five seasons long."],
  ["What stays with you", "The save. It is opened in this browser and never uploaded."],
  ["What is stored", "Drivers, staff, constructors, calendar, results of every session, pit stops, and contracts, ratings, finances, facilities and car parts on the date of the save."],
  ["What is left out", "The name and logos you typed, and in-game mail."],
  ["Replace or add", "A new save replaces the career you choose. To put several saves of one career together, choose Add to its career instead."],
];

export default function ImportPage() {
  return (
    <>
      <PageHeader title="Import a save" />
      <div className="grid grid-cols-[minmax(0,1fr)] items-start gap-6 xl:not-has-data-report:grid-cols-[minmax(0,3fr)_minmax(0,2fr)]">
        <Suspense fallback={<Skeleton className="h-56" />}>
          <Upload />
        </Suspense>
        <div className="grid grid-cols-[minmax(0,1fr)] gap-6">
        <Suspense fallback={<Skeleton className="h-56" />}>
          <Tip />
        </Suspense>
        <Panel title="What happens with the file">
          <dl className="space-y-2.5 text-[13px]">
            {FACTS.map(([k, v]) => (
              <div key={k}>
                <dt className="text-xs text-fg-3">{k}</dt>
                <dd className="text-fg-2">{v}</dd>
              </div>
            ))}
          </dl>
        </Panel>
        </div>
      </div>
    </>
  );
}

async function Tip() {
  await connection();
  return <SaveTip sourceId={(await inView()).id} />;
}

/** The career in view, or the newest one while the demo is in view. */
async function inView() {
  const [ws, { season }] = await Promise.all([getCurrentWorkspace(), resolveSeason()]);
  const careers = ws ? await listCareers(await getDb(), ws.id) : [];
  return { careers, id: careers.find((c) => c.id === season?.sourceId)?.id ?? careers[0]?.id ?? null };
}

async function Upload() {
  await connection();
  const enabled = webMutationsEnabled();
  const { careers, id } = await inView();
  return (
    <div>
      {!enabled && (
        <p role="note" className="mb-3 rounded-sm border border-warn/40 px-3 py-2 text-[13px] text-warn">
          Imports are switched off on this deployment for now.
        </p>
      )}
      <UploadForm enabled={enabled} maxBytes={Math.min(MAX_IMPORT_BYTES, 100 * 1024 * 1024)} careers={careers} inView={id} />
    </div>
  );
}
