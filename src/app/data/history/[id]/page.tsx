import type { Metadata } from "next";
import { connection } from "next/server";
import { notFound } from "next/navigation";
import { Suspense } from "react";
import { PageHeader } from "@/components/layout/page-header";
import { StatusBadge } from "@/components/ui/badge";
import { PageSkeleton, TableWrap } from "@/components/ui/misc";
import { Panel } from "@/components/ui/panel";
import { Stat, StatStrip } from "@/components/ui/stat";
import { fmtBytes, fmtDateTime } from "@/lib/format";
import { getImport } from "@/services/data";
import { History } from "lucide-react";

export const metadata: Metadata = { title: "Import detail" };

export default function ImportDetailPage(props: PageProps<"/data/history/[id]">) {
  return (
    <Suspense fallback={<PageSkeleton />}>
      <Detail params={props.params} />
    </Suspense>
  );
}

async function Detail({ params }: { params: PageProps<"/data/history/[id]">["params"] }) {
  await connection();
  const id = Number((await params).id);
  if (!Number.isInteger(id)) notFound();
  const row = await getImport(id);
  if (!row) notFound();
  const { imp, sourceName } = row;
  const durationMs = imp.finishedAt ? imp.finishedAt.getTime() - imp.startedAt.getTime() : null;
  return (
    <div className="space-y-4">
      <PageHeader icon={<History strokeWidth={1.75} />} eyebrow={`Import #${imp.id}`} title={<span className="font-mono text-lg">{imp.filename}</span>} actions={<StatusBadge status={imp.status} />} description={sourceName ? `Source: ${sourceName}` : undefined} />
      <StatStrip cols={6}>
        <Stat label="Extracted" value={imp.recordsExtracted} />
        <Stat label="Inserted" value={imp.recordsInserted} tone="pos" />
        <Stat label="Updated" value={imp.recordsUpdated} tone="accent" />
        <Stat label="Unchanged" value={imp.recordsSkipped} />
        <Stat label="File size" value={fmtBytes(imp.fileBytes)} />
        <Stat label="Duration" value={durationMs == null ? "—" : `${(durationMs / 1000).toFixed(2)}`} unit={durationMs == null ? undefined : "s"} />
      </StatStrip>
      <div className="grid gap-4 lg:grid-cols-2">
        <Panel title="Per entity" flush>
          {imp.summary ? (
            <TableWrap>
              <table className="table-data">
                <thead>
                  <tr>
                    <th>Entity</th>
                    <th className="r">Extracted</th>
                    <th className="r">Inserted</th>
                    <th className="r">Updated</th>
                    <th className="r">Unchanged</th>
                  </tr>
                </thead>
                <tbody>
                  {Object.entries(imp.summary.entities).map(([k, c]) => (
                    <tr key={k}>
                      <td className="font-mono text-xs">{k}</td>
                      <td className="r num">{c.extracted}</td>
                      <td className="r num">{c.inserted}</td>
                      <td className="r num">{c.updated}</td>
                      <td className="r num text-fg-3">{c.skipped}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </TableWrap>
          ) : (
            <p className="p-4 text-[13px] text-fg-3">No entity summary: the import did not complete.</p>
          )}
        </Panel>
        <Panel title="Metadata">
          <dl className="grid grid-cols-[140px_1fr] gap-y-2 text-[13px]">
            <dt className="text-fg-3">Adapter</dt>
            <dd className="font-mono">{imp.adapter}</dd>
            <dt className="text-fg-3">SHA-256</dt>
            <dd className="break-all font-mono text-xs text-fg-2">{imp.fileSha256}</dd>
            <dt className="text-fg-3">Started</dt>
            <dd>{fmtDateTime(imp.startedAt)}</dd>
            <dt className="text-fg-3">Finished</dt>
            <dd>{fmtDateTime(imp.finishedAt)}</dd>
          </dl>
          {imp.summary?.warnings.length ? (
            <>
              <div className="eyebrow mt-4 mb-1">Warnings</div>
              <ul className="list-disc space-y-1 pl-5 text-xs text-warn">
                {imp.summary.warnings.map((w, i) => (
                  <li key={i}>{w}</li>
                ))}
              </ul>
            </>
          ) : null}
          {imp.error && (
            <>
              <div className="eyebrow mt-4 mb-1">Error</div>
              <pre className="max-h-72 overflow-auto whitespace-pre-wrap rounded border border-neg/30 bg-neg/[0.05] p-2.5 font-mono text-xs text-neg">{imp.error}</pre>
            </>
          )}
        </Panel>
      </div>
    </div>
  );
}
