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

export const metadata: Metadata = { title: "Import data" };

export default function ImportPage() {
  return (
    <div className="space-y-4">
      <PageHeader
        eyebrow="Data management"
        title="Import data"
        description="Upload an F1 Manager 24 save. The file is validated, the embedded game database is located and read, and the extracted data is checked before anything is written. All rows of one import are stored in a single transaction."
      />
      <div className="grid gap-4 xl:grid-cols-3">
        <Panel title="Upload" className="xl:col-span-2">
          <Suspense fallback={<Skeleton className="h-56" />}>
            <Upload />
          </Suspense>
        </Panel>
        <div className="space-y-4">
          <Panel title="Pipeline">
            <ol className="space-y-2 text-[13px] text-fg-2">
              {[
                ["Receive", "size limit, empty-file check"],
                ["Identify", "format detected from file contents, not the extension"],
                ["Unpack", "locate the SQLite database inside the save"],
                ["Extract", "F1 Manager 24 adapter maps game tables to the canonical model"],
                ["Validate", "schema and relational consistency checks"],
                ["Deduplicate", "identical files (SHA-256) are not imported twice"],
                ["Persist", "upsert in one transaction; counts recorded"],
              ].map(([t, d], i) => (
                <li key={t} className="flex gap-3">
                  <span className="num w-4 shrink-0 font-mono text-xs text-fg-3">{i + 1}</span>
                  <span>
                    <span className="font-medium text-fg">{t}</span> · {d}
                  </span>
                </li>
              ))}
            </ol>
          </Panel>
          <Panel title="Adapter status">
            <div className="flex items-center gap-2 text-[13px]">
              F1 Manager 24 <Badge tone="warn">Unverified mapping</Badge>
            </div>
            <p className="mt-2 text-xs leading-5 text-fg-3">
              The save unpacker relies on documented SQLite and zlib formats. The game&apos;s table mapping has not yet been checked against a real F1 Manager 24 save, so an import may stop with a schema mismatch listing the tables it found. That is deliberate: nothing is guessed. Large saves can be imported locally with <code className="font-mono text-fg-2">npm run import:save -- file.sav</code>.
            </p>
          </Panel>
        </div>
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
          Web imports are disabled on this deployment (set ALLOW_WEB_IMPORTS=1 to enable). Use the local import helper instead.
        </p>
      )}
      <UploadForm enabled={enabled} maxBytes={Math.min(MAX_IMPORT_BYTES, 19 * 1024 * 1024)} />
    </>
  );
}
