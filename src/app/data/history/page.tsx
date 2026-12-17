import type { Metadata } from "next";
import Link from "next/link";
import { connection } from "next/server";
import { Suspense } from "react";
import { History } from "lucide-react";
import { PageHeader } from "@/components/layout/page-header";
import { StatusBadge } from "@/components/ui/badge";
import { ButtonLink, EmptyState, PageSkeleton, TableWrap } from "@/components/ui/misc";
import { Panel } from "@/components/ui/panel";
import { fmtBytes, fmtDateTime } from "@/lib/format";
import { listImports } from "@/services/data";

export const metadata: Metadata = { title: "Import history" };

export default function HistoryPage() {
  return (
    <div className="space-y-4">
      <PageHeader eyebrow="Data management" title="Import history" description="Every import attempt is recorded, including failed and duplicate ones." actions={<ButtonLink href="/data/import" variant="primary">New import</ButtonLink>} />
      <Suspense fallback={<PageSkeleton />}>
        <HistoryTable />
      </Suspense>
    </div>
  );
}

async function HistoryTable() {
  await connection();
  const rows = await listImports(200);
  if (!rows.length) {
    return (
      <Panel>
        <EmptyState icon={<History className="size-8" strokeWidth={1.25} />} title="No imports yet" action={<ButtonLink href="/data/import">Import a save</ButtonLink>} />
      </Panel>
    );
  }
  return (
    <Panel flush>
      <TableWrap>
        <table className="table-data">
          <thead>
            <tr>
              <th className="r">#</th>
              <th>File</th>
              <th>Adapter</th>
              <th>Source</th>
              <th>Status</th>
              <th className="r">Size</th>
              <th className="r">Extracted</th>
              <th className="r">Inserted</th>
              <th className="r">Updated</th>
              <th className="r">Unchanged</th>
              <th>Started</th>
            </tr>
          </thead>
          <tbody>
            {rows.map(({ imp, sourceName }) => (
              <tr key={imp.id}>
                <td className="r num font-mono">
                  <Link href={`/data/history/${imp.id}`} className="text-accent hover:underline">
                    {imp.id}
                  </Link>
                </td>
                <td className="max-w-72 truncate font-mono text-xs" title={imp.filename}>
                  {imp.filename}
                </td>
                <td className="font-mono text-xs text-fg-2">{imp.adapter}</td>
                <td className="text-fg-2">{sourceName ?? "—"}</td>
                <td>
                  <StatusBadge status={imp.status} />
                </td>
                <td className="r num font-mono text-fg-3">{fmtBytes(imp.fileBytes)}</td>
                <td className="r num font-mono">{imp.recordsExtracted}</td>
                <td className="r num font-mono">{imp.recordsInserted}</td>
                <td className="r num font-mono">{imp.recordsUpdated}</td>
                <td className="r num font-mono text-fg-3">{imp.recordsSkipped}</td>
                <td className="text-fg-3">{fmtDateTime(imp.startedAt)}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </TableWrap>
    </Panel>
  );
}
