import type { Metadata } from "next";
import { connection } from "next/server";
import { Suspense } from "react";
import "@/components/stage/stage-analysis.css";
import { Stage } from "@/components/stage/stage";
import { TableLight, type FieldBlock } from "@/components/stage/table-light";
import { StatTable, type StatCell, type StatColumn } from "@/components/tables/stat-table";
import { ButtonLink, PageSkeleton } from "@/components/ui/misc";
import { pickTab, Tabs } from "@/components/ui/tabs";
import { loadRegistry } from "@/ingestion/registry";
import { coverage, nextUp, STAGES, type StageCounts } from "@/ingestion/registry/coverage";
import { LINEAGE, LINEAGE_PAGES } from "@/ingestion/registry/lineage";
import { DOMAINS, SCOPE_LABEL, STATUS_LABEL } from "@/ingestion/registry/types";
import { fmtDateTime } from "@/lib/format";
import { newestProfile, resolveSeason } from "@/services/data";

export const metadata: Metadata = { title: "Field coverage" };

export default function CoveragePage(props: PageProps<"/data/coverage">) {
  return (
    <Suspense fallback={<PageSkeleton />}>
      <Coverage searchParams={props.searchParams} />
    </Suspense>
  );
}

const domainName = (d: string) => (d === "other" ? "Not described yet" : DOMAINS[d as keyof typeof DOMAINS]);
const stageColumns: StatColumn[] = STAGES.map((s, i) => ({ key: s.id, label: s.label, align: "right", title: s.hint, priority: i === 0 || i === 3 || i === 5 || i === 7 ? 3 : i === 6 || i === 1 ? 2 : 1 }));
const stageCells = (stages: StageCounts, of: number): Record<string, StatCell> =>
  Object.fromEntries(STAGES.map((s) => [s.id, { v: stages[s.id], t: `${stages[s.id]}/${of}`, heat: stages[s.id] === 0 ? undefined : Math.max(1, Math.ceil((stages[s.id] / of) * 5)) }]));

async function Coverage({ searchParams }: { searchParams: PageProps<"/data/coverage">["searchParams"] }) {
  await connection();
  const sp = await searchParams;
  const [{ season }, registry] = await Promise.all([resolveSeason(sp.season), loadRegistry()]);
  const stored = season ? await newestProfile(season.sourceId) : null;
  const { tables, empty, domains } = coverage(registry, stored?.profile ?? null);
  const next = nextUp(tables);
  const open = Object.entries(registry).flatMap(([table, t]) => {
    const present = tables.find((x) => x.table === table);
    return present ? Object.entries(t.columns).flatMap(([column, c]) => (c.status === "unknown" || c.status === "not_investigated" ? [{ table, column, c, rows: present.rows, domain: t.domain }] : [])) : [];
  });
  const items = [
    { id: "domains", label: "By subject" },
    { id: "tables", label: "By table", count: tables.length },
    { id: "fields", label: "Fields in use", count: LINEAGE.length },
    { id: "next", label: "Worth adding next", count: next.length },
    { id: "open", label: "Open questions", count: open.length },
  ];
  const tab = pickTab(items, sp.tab);
  const domain = typeof sp.domain === "string" ? sp.domain : null;
  const base = `/data/coverage?${season ? `season=${season.id}&` : ""}`;
  const fields = tables.reduce((n, t) => n + t.fields, 0);
  const rowsColumn: StatColumn[] = stored ? [{ key: "rows", label: "Rows", format: "int" }] : [];

  // How far each field that is read goes: read, stored, shown on a page, calculated with.
  const ways = Map.groupBy(LINEAGE, (l) => l.raw.split(".")[0]);
  const blocks = domains
    .filter((d) => d.fields)
    .map((d): FieldBlock => ({
      name: domainName(d.domain),
      href: `${base}tab=tables&domain=${d.domain}`,
      fields: d.fields,
      read: tables.filter((t) => t.domain === d.domain).flatMap((t) => (ways.get(t.table) ?? []).slice(0, t.fields).map((l) => 1 + Number(l.stored.length > 0) + Number(l.pages.length > 0) + Number(l.metrics.length > 0))).sort((a, b) => b - a),
    }))
    .sort((a, b) => b.read.length - a.read.length || b.fields - a.fields);
  const read = blocks.reduce((n, b) => n + b.read.length, 0);

  return (
    <>
      <Stage
        title="Field coverage"
        kicker={stored ? <><span className="min-w-0 break-all">{stored.filename}</span><span className="text-fg-3">imported {fmtDateTime(stored.at)}</span></> : "Every save examined so far"}
        description={stored ? undefined : "Import a save to count your own."}
        tall
        art={<TableLight data={blocks} label={`Every field of the save as a place on a floor, by subject. ${read} of ${fields} are read and stand up as light: ${blocks.filter((b) => b.read.length).map((b) => `${b.name} ${b.read.length} of ${b.fields}`).join(", ")}.`} />}
        reads="Every place is a field of the save, grouped by subject. One that is read stands up as light, and one step higher each when it is also stored, shown on a page or calculated with."
        meta={[{ label: "Fields", value: fields.toLocaleString("en-GB") }, { label: "Read", value: read.toLocaleString("en-GB") }, { label: "Tables with rows", value: <>{tables.length}{stored && <small>{empty.length} more are empty in this save</small>}</> }]}
        actions={<ButtonLink href="/data/explorer">Open a save in the explorer</ButtonLink>}
      />
      <Tabs items={items} current={tab} label="Coverage" href={(t) => `${base}tab=${t}`} />
      <div className="mt-4">
        {tab === "domains" && (
          <StatTable
            id="coverage-domains"
            level="primary"
            title="Stages by subject"
            noun={["subject", "subjects"]}
            sort={{ key: "fields", dir: "desc" }}
            source="Each stage counts fields of tables that hold rows. The stages are separate questions, so there is no overall percentage: a field can be understood and left out on purpose, for example a link that only joins two tables. Empty tables are filled by the game later or only during a session."
            columns={[{ key: "domain", label: "Subject" }, { key: "fields", label: "Fields", format: "int" }, { key: "empty", label: "Empty tables", format: "int", mute: true, priority: 3 }, ...stageColumns]}
            rows={domains
              .filter((d) => d.fields)
              .map((d) => ({ id: d.domain, href: `${base}tab=tables&domain=${d.domain}`, cells: { domain: { v: domainName(d.domain), sub: `${d.tables} ${d.tables === 1 ? "table" : "tables"}` }, fields: d.fields, empty: d.empty, ...stageCells(d.stages, d.fields) } }))}
          />
        )}
        {tab === "tables" && (
          <StatTable
            id="coverage-tables"
            level="primary"
            title={domain ? domainName(domain) : "Every table"}
            headActions={domain ? <ButtonLink href={`${base}tab=tables`}>Show all</ButtonLink> : undefined}
            noun={["table", "tables"]}
            sort={{ key: "extracted", dir: "desc" }}
            search="Find a table"
            source="A reason is given where a table was left out on purpose."
            columns={[{ key: "table", label: "Table" }, ...(domain ? [] : [{ key: "domain", label: "Subject", mute: true, priority: 3 as const, filter: "All subjects" }]), ...rowsColumn, { key: "scope", label: "Keeps", mute: true, priority: 3, filter: "All kinds" }, ...stageColumns, { key: "summary", label: "Contents", mute: true, hidden: !domain }, { key: "reason", label: "Left out because", mute: true, hidden: !domain }]}
            rows={tables.filter((t) => !domain || t.domain === domain).map((t) => ({ id: t.table, cells: { table: { v: t.table, title: t.summary }, domain: domainName(t.domain), rows: t.rows, scope: t.scope && SCOPE_LABEL[t.scope], ...stageCells(t.stages, t.fields), summary: t.summary, reason: t.reason } }))}
          />
        )}
        {tab === "fields" && (
          <StatTable
            id="coverage-fields"
            level="primary"
            title="From the save to the page"
            noun={["field", "fields"]}
            search="Find a field, column or metric"
            source="Meaning, transformation and check are in the column chooser. Fields without a stored column are read for a rule, a link between tables or a check. The adapter and this list are compared by an automatic test."
            columns={[
              { key: "raw", label: "Field in the save", max: "18rem" },
              { key: "status", label: "Status", filter: "All statuses", mute: true, priority: 3 },
              { key: "stored", label: "Stored in", max: "15rem" },
              { key: "metrics", label: "Calculated from it", max: "14rem", priority: 2 },
              { key: "pages", label: "Shown on", max: "13rem", priority: 2 },
              { key: "how", label: "On the way", mute: true, hidden: true },
              { key: "meaning", label: "Meaning", mute: true, hidden: true },
              { key: "check", label: "Checked by", mute: true, hidden: true },
            ]}
            rows={LINEAGE.map((l) => {
              const [table, column] = l.raw.split(".");
              const known = registry[table]?.columns[column];
              return {
                id: l.raw,
                cells: {
                  raw: { v: l.raw, title: known?.meaning ?? undefined },
                  meaning: known?.meaning,
                  status: known ? STATUS_LABEL[known.status] : null,
                  how: l.transform,
                  stored: l.stored.length ? l.stored.join(", ") : { v: l.transform ? `not stored: ${l.transform}` : "not stored: read for a rule or a check", tone: "mute" },
                  metrics: l.metrics.join(", ") || null,
                  pages: l.pages.map((p) => LINEAGE_PAGES[p].label).join(", ") || null,
                  check: l.check,
                },
              };
            })}
          />
        )}
        {tab === "next" && (
          <StatTable
            id="coverage-next"
            level="primary"
            title="Confirmed and not read yet"
            noun={["table", "tables"]}
            source="Rule: the save fills the table, its fields are confirmed, none of them is read and no reason speaks against it. History comes first, then data the game deletes at the turn of the year, then the current state."
            columns={[{ key: "n", label: "#", format: "int", mute: true }, { key: "table", label: "Table" }, { key: "domain", label: "Subject", mute: true, filter: "All subjects" }, { key: "scope", label: "Keeps", mute: true }, { key: "unused", label: "Confirmed fields", format: "int" }, ...rowsColumn, { key: "summary", label: "Contents", mute: true }]}
            rows={next.map((t, i) => ({ id: t.table, cells: { n: i + 1, table: t.table, domain: domainName(t.domain), scope: SCOPE_LABEL[t.scope!], unused: t.unused, rows: t.rows, summary: t.summary } }))}
          />
        )}
        {tab === "open" && (
          <StatTable
            id="coverage-open"
            level="primary"
            title="Fields whose meaning is not established"
            noun={["field", "fields"]}
            search="Find a field"
            source="None of these is used in a figure. The explorer shows their values and compares them between two states of a save."
            columns={[{ key: "field", label: "Field" }, { key: "domain", label: "Subject", mute: true, filter: "All subjects" }, ...rowsColumn, { key: "status", label: "Status" }, { key: "meaning", label: "What is known", mute: true }]}
            rows={open.map((f) => ({ id: `${f.table}.${f.column}`, cells: { field: `${f.table}.${f.column}`, domain: domainName(f.domain), rows: f.rows, status: STATUS_LABEL[f.c.status], meaning: f.c.meaning } }))}
          />
        )}
      </div>
    </>
  );
}
