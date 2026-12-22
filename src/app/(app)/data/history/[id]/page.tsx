import type { Metadata } from "next";
import { connection } from "next/server";
import { notFound } from "next/navigation";
import { Suspense } from "react";
import { FactGrid } from "@/components/charts/rows";
import { ImportReportView } from "@/components/data/import-report";
import { PageHeader } from "@/components/layout/page-header";
import { StatusBadge } from "@/components/ui/badge";
import { ButtonLink, PageSkeleton } from "@/components/ui/misc";
import { fmtBytes, fmtDateTime, fmtNumber } from "@/lib/format";
import { getImport } from "@/services/data";

export const metadata: Metadata = { title: "Import" };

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
  const row = Number.isSafeInteger(id) && id > 0 ? await getImport(id) : undefined;
  if (!row) notFound();
  const { imp, sourceName } = row;
  const seconds = imp.finishedAt ? (imp.finishedAt.getTime() - imp.startedAt.getTime()) / 1000 : null;
  return (
    <>
      <PageHeader
        title={
          <>
            {imp.filename} <StatusBadge status={imp.status} />
          </>
        }
        description={[sourceName?.replace(/^F1 Manager 24 · /, ""), fmtDateTime(imp.startedAt)].filter(Boolean).join(", ")}
        actions={imp.status === "succeeded" && <ButtonLink href="/dashboard">Open the career</ButtonLink>}
      />
      <div className="space-y-6">
        {imp.error && (
          <p role="alert" className={`max-w-4xl whitespace-pre-wrap rounded-sm border px-3 py-2 text-[13px] ${imp.status === "failed" ? "border-neg/40 text-neg" : "border-line-strong text-fg-2"}`}>
            {imp.error}
          </p>
        )}
        {imp.summary && <ImportReportView summary={imp.summary} importId={imp.id} />}
        <details className="panel-secondary px-3 py-2 text-[13px]">
          <summary className="cursor-pointer font-semibold">Technical details</summary>
          <div className="mt-2">
            <FactGrid
              items={[
                { label: "Import number", value: imp.id },
                { label: "Reader", value: `${imp.adapter}, version ${imp.adapterVersion}` },
                { label: "File size", value: fmtBytes(imp.fileBytes) },
                { label: "Saved in", value: seconds == null ? "—" : `${fmtNumber(seconds, 1)} s` },
              ]}
            />
            <p className="mt-2 break-all text-xs text-fg-3">
              SHA-256 <span className="font-mono">{imp.fileSha256}</span>
            </p>
          </div>
        </details>
      </div>
    </>
  );
}
