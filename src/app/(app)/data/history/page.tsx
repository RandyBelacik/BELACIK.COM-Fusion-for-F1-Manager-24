import type { Metadata } from "next";
import { connection } from "next/server";
import { Suspense } from "react";
import { LayersLight, type Layer } from "@/components/stage/layers-light";
import { Stage } from "@/components/stage/stage";
import "@/components/stage/stage-analysis.css";
import { StatTable } from "@/components/tables/stat-table";
import { ButtonLink, EmptyState, PageSkeleton } from "@/components/ui/misc";
import { fmtBytes, fmtDate, fmtDateTime, fmtNumber } from "@/lib/format";
import { listImports } from "@/services/data";

export const metadata: Metadata = { title: "Import history" };

const STATUS = { succeeded: "Imported", failed: "Failed", duplicate: "Nothing new", running: "Running" } as const;

export default function HistoryPage() {
  return (
    <Suspense fallback={<PageSkeleton />}>
      <History />
    </Suspense>
  );
}

/** Layers in the picture: more would lie too close to be told apart. */
const LAYERS = 24;

async function History() {
  await connection();
  const rows = await listImports(200);
  const recent = rows.filter(({ imp }) => imp.status !== "running").slice(0, LAYERS).reverse();
  const added = recent.reduce((n, { imp }) => n + (imp.status === "succeeded" ? imp.recordsInserted : 0), 0);
  const each = Math.max(1, Math.ceil(added / 9000));
  const layers = recent.map(({ imp }): Layer => {
    const end = imp.status === "failed" ? "failed" : imp.status === "succeeded" ? "stored" : "nothing";
    return { id: imp.id, added: imp.recordsInserted, end, date: fmtDate(imp.startedAt.toISOString().slice(0, 10)), says: end === "stored" ? `${fmtNumber(imp.recordsInserted)} added` : STATUS[imp.status as keyof typeof STATUS] };
  });
  const head = (
    <Stage
      title="Import history"
      description="Every save that was read here, and what it changed."
      tall={layers.length > 0}
      art={layers.length > 0 && <LayersLight data={{ layers, each }} label={`${layers.length} imports as layers above one another, the newest on top: ${layers.map((l) => `${l.date}, ${l.says}`).join("; ")}.`} />}
      reads={layers.length ? `Every layer is an import, the newest on top. ${each === 1 ? "Each point is a record" : `Each point is ${each} records`} it added.` : undefined}
      actions={<ButtonLink href="/data/import" variant="primary">Import a save</ButtonLink>}
    />
  );
  if (!rows.length) return <>{head}<EmptyState title="No imports yet" action={<ButtonLink href="/data/import">Import a save</ButtonLink>} /></>;
  return (
    <>
    {head}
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
    </>
  );
}
