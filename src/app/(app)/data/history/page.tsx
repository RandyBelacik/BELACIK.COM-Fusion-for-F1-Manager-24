import type { Metadata } from "next";
import { connection } from "next/server";
import { Suspense } from "react";
import { Stage } from "@/components/stage/stage";
import "@/components/stage/stage-analysis.css";
import { StatTable } from "@/components/tables/stat-table";
import { ButtonLink, EmptyState, PageSkeleton } from "@/components/ui/misc";
import { fmtBytes, fmtDate, fmtDateTime } from "@/lib/format";
import { listImports } from "@/services/data";

export const metadata: Metadata = { title: "Import history" };

const STATUS = { succeeded: "Imported", failed: "Failed", duplicate: "Nothing new", running: "Running" } as const;

export default function HistoryPage() {
  return (
    <>
      <Stage title="Import history" description="Every save that was read here, and what it changed." actions={<ButtonLink href="/data/import" variant="primary">Import a save</ButtonLink>} />
      <Suspense fallback={<PageSkeleton />}>
        <HistoryTable />
      </Suspense>
    </>
  );
}

async function HistoryTable() {
  await connection();
  const rows = await listImports(200);
  if (!rows.length) return <EmptyState title="No imports yet" action={<ButtonLink href="/data/import">Import a save</ButtonLink>} />;
  return (
    <StatTable
      id="imports"
      level="primary"
      noun={["import", "imports"]}
      search="Find an import"
      columns={[
        { key: "file", label: "File" },
        { key: "status", label: "Result", filter: "Result" },
        { key: "career", label: "Career", mute: true, priority: 2 },
        { key: "state", label: "State of", format: "date", align: "right", title: "In-game date of the save" },
        { key: "read", label: "Records read", format: "int" },
        { key: "added", label: "Added", format: "int", priority: 2 },
        { key: "updated", label: "Updated", format: "int", priority: 2 },
        { key: "size", label: "Size", align: "right", mute: true, priority: 3 },
        { key: "at", label: "Imported", align: "right", mute: true },
      ]}
      rows={rows.map(({ imp, sourceName }) => {
        const report = imp.summary?.report;
        const notes = report?.checks.some((c) => !c.passed);
        const state = report?.states.find((s) => s.primary)?.asOfDate;
        return {
          id: imp.id,
          href: `/data/history/${imp.id}`,
          cells: {
            file: imp.filename,
            status: { v: notes && imp.status === "succeeded" ? "Imported with warnings" : STATUS[imp.status as keyof typeof STATUS], tone: imp.status === "failed" ? "neg" : notes ? "warn" : imp.status === "succeeded" ? "pos" : "mute" },
            career: sourceName?.replace(/^F1 Manager 24 · /, "") ?? (imp.status === "succeeded" ? "Replaced since" : null),
            state: state ? { v: state, t: fmtDate(state) } : null,
            read: imp.status === "succeeded" ? imp.recordsExtracted : null,
            added: imp.status === "succeeded" ? imp.recordsInserted : null,
            updated: imp.status === "succeeded" ? imp.recordsUpdated : null,
            size: { v: imp.fileBytes, t: fmtBytes(imp.fileBytes) },
            at: { v: imp.startedAt.toISOString(), t: fmtDateTime(imp.startedAt) },
          },
        };
      })}
    />
  );
}
