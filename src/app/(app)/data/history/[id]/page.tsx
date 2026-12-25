import type { Metadata } from "next";
import { connection } from "next/server";
import { notFound } from "next/navigation";
import { Suspense } from "react";
import { ImportReportView } from "@/components/data/import-report";
import { Stage } from "@/components/stage/stage";
import "@/components/stage/stage-analysis.css";
import { StatusBadge } from "@/components/ui/badge";
import { ButtonLink, PageSkeleton } from "@/components/ui/misc";
import { fmtBytes, fmtDateTime, fmtNumber } from "@/lib/format";
import { getImport } from "@/services/data";

export const metadata: Metadata = { title: "Import" };

export default function ImportDetailPage(props: PageProps<"/data/history/[id]">) {
  return (
    <Suspense fallback={<PageSkeleton bare />}>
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
      <Stage
        title={imp.filename}
        kicker={<>{sourceName && <span>{sourceName.replace(/^F1 Manager 24 · /, "")}</span>}<span className="text-fg-3">{fmtDateTime(imp.startedAt)}</span><StatusBadge status={imp.status} /></>}
        meta={imp.status === "succeeded" ? [{ label: "Records read", value: fmtNumber(imp.recordsExtracted) }, { label: "Added", value: fmtNumber(imp.recordsInserted) }, { label: "Updated", value: fmtNumber(imp.recordsUpdated) }] : undefined}
        actions={imp.status === "succeeded" && <ButtonLink href="/core">Open the career</ButtonLink>}
      />
      <div className="space-y-8">
        {imp.error && (
          <p role="alert" className={`note max-w-4xl whitespace-pre-wrap ${imp.status === "failed" ? "is-bad text-neg" : "text-fg-2"}`}>
            {imp.error}
          </p>
        )}
        {imp.summary && <ImportReportView summary={imp.summary} importId={imp.id} />}
        <details className="text-[0.8125rem]">
          <summary className="leaf-title cursor-pointer">Technical details</summary>
          <dl className="leaf-facts">
            {[["Import number", imp.id], ["Reader", `${imp.adapter}, version ${imp.adapterVersion}`], ["File size", fmtBytes(imp.fileBytes)], ["Saved in", seconds == null ? "—" : `${fmtNumber(seconds, 1)} s`]].map(([k, v]) => (
              <div key={k}>
                <dt>{k}</dt>
                <dd className="num">{v}</dd>
              </div>
            ))}
          </dl>
          <p className="mt-4 break-all text-xs text-fg-3">
            SHA-256 <span className="font-mono">{imp.fileSha256}</span>
          </p>
        </details>
      </div>
    </>
  );
}
