import type { Metadata } from "next";
import { connection } from "next/server";
import { Suspense } from "react";
import { PageHeader } from "@/components/layout/page-header";
import { Skeleton } from "@/components/ui/misc";
import { Panel } from "@/components/ui/panel";
import { MAX_IMPORT_BYTES } from "@/ingestion/import-service";
import { webMutationsEnabled } from "@/lib/mutations";
import { UploadForm } from "./upload-form";

export const metadata: Metadata = { title: "Import a save" };

const FACTS: [string, string][] = [
  ["Which files", "F1 Manager 24 career saves (.sav). Checked with saves of game version 1.11, up to five seasons long."],
  ["What stays with you", "The save. It is opened in this browser and never uploaded."],
  ["What is stored", "Drivers, staff, constructors, calendar, results of every session, pit stops, and contracts, ratings, finances, facilities and car parts on the date of the save."],
  ["What is left out", "The name and logos you typed, in-game mail, and seasons before your career started."],
  ["Importing again", "A later save of the same career adds its new races and its state on that date. An older one fills gaps and overwrites nothing. Careers are told apart by their own number, not by the constructor's name."],
];

export default function ImportPage() {
  return (
    <>
      <PageHeader title="Import a save" />
      <div className="grid grid-cols-[minmax(0,1fr)] items-start gap-6 xl:not-has-data-report:grid-cols-[minmax(0,3fr)_minmax(0,2fr)]">
        <Suspense fallback={<Skeleton className="h-56" />}>
          <Upload />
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
    </>
  );
}

async function Upload() {
  await connection();
  const enabled = webMutationsEnabled();
  return (
    <div>
      {!enabled && (
        <p role="note" className="mb-3 rounded-sm border border-warn/40 px-3 py-2 text-[13px] text-warn">
          Imports are switched off on this deployment for now.
        </p>
      )}
      <UploadForm enabled={enabled} maxBytes={Math.min(MAX_IMPORT_BYTES, 100 * 1024 * 1024)} />
    </div>
  );
}
