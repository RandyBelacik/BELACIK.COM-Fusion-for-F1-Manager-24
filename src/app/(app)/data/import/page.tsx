import type { Metadata } from "next";
import { connection } from "next/server";
import { Suspense } from "react";
import { PageHeader } from "@/components/layout/page-header";
import { Badge } from "@/components/ui/badge";
import { Skeleton } from "@/components/ui/misc";
import { Panel } from "@/components/ui/panel";
import { MAX_IMPORT_BYTES } from "@/ingestion/import-service";
import { webMutationsEnabled } from "@/lib/mutations";
import { UploadForm } from "./upload-form";
import { Upload as UploadIcon } from "lucide-react";

export const metadata: Metadata = { title: "Import a save" };

export default function ImportPage() {
  return (
    <div className="space-y-4">
      <PageHeader icon={<UploadIcon strokeWidth={1.75} />} title="Import a save" description="Add a career from an F1 Manager 24 save file. The file is read in your browser and never uploaded." />
      <div className="grid gap-4 xl:grid-cols-3">
        <Panel title="Upload" className="xl:col-span-2">
          <Suspense fallback={<Skeleton className="h-56" />}>
            <Upload />
          </Suspense>
        </Panel>
        <Panel title="How it works">
          <dl className="space-y-3 text-[13px]">
            {[
              [
                "Supported",
                <>
                  F1 Manager 24 career saves <Badge tone="pos">Tested on build 1.11.0</Badge>
                </>,
              ],
              ["Stays on your device", "The save file itself."],
              [
                "Sent to the server",
                "The extracted career data: drivers, teams, calendar, practice, qualifying and race results, pit stops, plus ratings, contracts, finances, facilities and car parts at the save's date.",
              ],
              ["Checked", "Points are recalculated from the results and compared with the game's own standings."],
              ["Not imported", "Seasons before your career started; the game keeps only partial history for them."],
            ].map(([k, v]) => (
              <div key={String(k)}>
                <dt className="text-xs text-fg-3">{k}</dt>
                <dd className="mt-0.5 flex flex-wrap items-center gap-2 text-fg-2">{v}</dd>
              </div>
            ))}
          </dl>
        </Panel>
      </div>
    </div>
  );
}

async function Upload() {
  await connection();
  const enabled = webMutationsEnabled();
  return (
    <>
      {!enabled && (
        <p role="note" className="mb-3 rounded border border-warn/30 bg-warn/[0.06] p-2.5 text-xs text-warn">
          Imports are temporarily disabled on this deployment.
        </p>
      )}
      <UploadForm enabled={enabled} maxBytes={Math.min(MAX_IMPORT_BYTES, 100 * 1024 * 1024)} />
    </>
  );
}
