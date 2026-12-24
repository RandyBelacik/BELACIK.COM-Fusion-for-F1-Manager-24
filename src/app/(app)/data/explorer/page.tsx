import type { Metadata } from "next";
import { connection } from "next/server";
import { Suspense } from "react";
import { SpectrumLight, type Band } from "@/components/stage/spectrum-light";
import { Stage } from "@/components/stage/stage";
import "@/components/stage/stage-analysis.css";
import { Explorer } from "@/components/explorer/explorer";
import { Skeleton } from "@/components/ui/misc";
import { loadRegistry } from "@/ingestion/registry";
import { coverage } from "@/ingestion/registry/coverage";
import { DOMAINS, type Domain } from "@/ingestion/registry/types";
import { importedFiles } from "@/services/data";

export const metadata: Metadata = { title: "Data explorer" };

/** The save is opened in the visitor's browser. The database only tells which files were imported, for links to their pages. */
export default function ExplorerPage() {
  return (
    <Suspense fallback={<><Stage title="Data explorer" /><Skeleton className="h-[calc(100dvh-9.5rem)] min-h-[560px] w-full" /></>}>
      <OpenExplorer />
    </Suspense>
  );
}

const nameOf = (d: Domain | "other") => (d === "other" ? "Other" : DOMAINS[d]);

async function OpenExplorer() {
  await connection();
  // The explorer needs no database, so it also works while that is unavailable.
  const [imported, registry] = await Promise.all([importedFiles().catch(() => ({})), loadRegistry()]);
  const known = coverage(registry, null);
  const outline = known.domains.map((d) => ({ id: d.domain, label: nameOf(d.domain), tables: d.tables, fields: d.fields, read: d.stages.extracted / d.fields })).sort((a, b) => b.fields - a.fields);
  // The picture: every table as a line, the subjects in the order of the list below.
  const place = new Map(outline.map((o, i) => [o.id, i]));
  const tables = known.tables.filter((t) => t.fields).sort((a, b) => place.get(a.domain)! - place.get(b.domain)! || b.stages.extracted - a.stages.extracted || b.fields - a.fields);
  const bands = tables.map((t): Band => ({ table: t.table, subject: nameOf(t.domain), href: `/data/coverage?tab=tables&domain=${t.domain}`, fields: t.fields, read: t.stages.extracted }));
  const subjects = outline.flatMap((o) => { const at = tables.flatMap((t, i) => (t.domain === o.id ? [i] : [])); return at.length ? [{ name: o.label, from: at[0], to: at.at(-1)! }] : []; });
  return (
    <>
      <Stage
        title="Data explorer"
        description="Every table, field and record of a save, as the game stored it, with what is known about each."
        art={<SpectrumLight data={{ bands, subjects }} label={`The ${bands.length} tables of a save as lines, by subject. An import reads from ${bands.filter((b) => b.read).length} of them.`} />}
        reads="Every line is a table, the more fields the higher. The light in it is what an import reads."
      />
      <Explorer imported={imported} outline={outline} />
    </>
  );
}
