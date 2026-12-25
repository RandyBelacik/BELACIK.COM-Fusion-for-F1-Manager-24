import type { Metadata } from "next";
import Link from "next/link";
import { REPO_URL } from "@/components/site/links";
import { DocSection, DocTitle } from "@/components/site/prose";
import registry from "@/ingestion/registry/f1m24.json";
import { LINEAGE, NOT_IMPORTED } from "@/ingestion/registry/lineage";
import { DOMAINS, STATUS_HINT, STATUS_LABEL, type Registry } from "@/ingestion/registry/types";

export const metadata: Metadata = {
  title: "Data reference",
  description: "Which tables an F1 Manager 24 save contains, which ones Fusion reads, and what is not available.",
  alternates: { canonical: "/docs/data" },
};

/* Counted from the field registry and the lineage when the page is built, so the text cannot drift from the code. */
const TABLES = Object.entries(registry as unknown as Registry);
const FIELDS = TABLES.flatMap(([, t]) => Object.values(t.columns));
const READ = Map.groupBy(LINEAGE, (l) => l.raw.split(".")[0]);
const AREAS = Object.entries(DOMAINS)
  .map(([id, label]) => {
    const tables = TABLES.filter(([, t]) => t.domain === id);
    return { id, label, total: tables.length, read: tables.map(([name]) => name).filter((name) => READ.has(name)) };
  })
  .filter((a) => a.read.length);
const n = (v: number) => v.toLocaleString("en-GB");

export default function DataReferencePage() {
  return (
    <article>
      <DocTitle title="Data reference" lead="What an F1 Manager 24 save contains, what Fusion reads from it, and what is not available." />
      <DocSection title="How values are labelled">
        <dl className="grid gap-x-6 gap-y-2 sm:grid-cols-[7.5rem_1fr]">
          <dt className="font-semibold text-fg">Stored</dt>
          <dd>Copied from the save, at most converted in unit, for example seconds to a lap time.</dd>
          <dt className="font-semibold text-fg">Calculated</dt>
          <dd>
            Worked out by Fusion from stored values, with a formula in the <Link href="/docs/methodology" className="link">methodology</Link>.
          </dd>
          <dt className="font-semibold text-fg">State</dt>
          <dd>True on the in-game date of the save, such as a contract or a rating. Fusion keeps one state per imported date.</dd>
          <dt className="font-semibold text-fg">—</dt>
          <dd>Not known. The save does not hold the value, or there are too few races for the figure.</dd>
        </dl>
      </DocSection>
      <DocSection title="How long the game keeps data">
        <dl className="grid gap-x-6 gap-y-2 sm:grid-cols-[12.5rem_1fr]">
          <dt className="font-semibold text-fg">Every season of the career</dt>
          <dd>Race and sprint results, the calendar, championship tables, budgets, season objectives, pit crew awards.</dd>
          <dt className="font-semibold text-fg">Current season only</dt>
          <dd>Qualifying, practice, stages of pit stops, transactions, part designs and power units used.</dd>
          <dt className="font-semibold text-fg">Date of the save only</dt>
          <dd>Contracts, attributes, balances, facilities, parts on the cars.</dd>
        </dl>
        <p>
          What the game drops stays in Fusion once it was imported. The file can also hold backups of earlier dates of the same career; each becomes a state of its own.
        </p>
        <p>For the best history, make a separate save after the last race of every season, before the game moves on, and import all of them with “Add to its career”. Every season then keeps its qualifying, practice, pit stops and power units, and the views over a whole career have all of it.</p>
      </DocSection>
      <DocSection title="What is read">
        <p>
          The field registry lists {n(TABLES.length)} tables with {n(FIELDS.length)} fields found in the saves examined. The import reads {n(LINEAGE.length)} fields from {n(READ.size)} tables. All others can be viewed in the{" "}
          <Link href="/docs/explorer" className="link">Data explorer</Link>.
        </p>
        <div className="overflow-x-auto" tabIndex={0} role="region" aria-label="Tables read by area">
          <table className="table-data min-w-[35rem] border-y border-line">
            <thead>
              <tr>
                <th>Area</th>
                <th className="r">Tables read</th>
                <th>Save tables</th>
              </tr>
            </thead>
            <tbody>
              {AREAS.map((a) => (
                <tr key={a.id}>
                  <td className="align-top! py-1.5! font-medium text-fg">{a.label}</td>
                  <td className="r num align-top! py-1.5!">
                    {a.read.length} of {a.total}
                  </td>
                  <td className="whitespace-normal! py-1.5! font-mono text-[0.71875rem] leading-5">{a.read.join(", ")}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
        <p>Championship standings are calculated from the results on every request and compared with the game&apos;s own tables at import.</p>
      </DocSection>
      <DocSection title="How sure the meanings are">
        <p>The game does not document its tables. Each field in the registry has one of these statuses, and a name alone never makes a meaning confirmed.</p>
        <dl className="grid gap-x-6 gap-y-2 sm:grid-cols-[10rem_1fr]">
          {(["confirmed", "probable", "unknown", "deprecated"] as const).map((s) => (
            <div key={s} className="contents">
              <dt className="font-semibold text-fg">
                {STATUS_LABEL[s]} <span className="num font-normal text-fg-3">{n(FIELDS.filter((f) => f.status === s).length)}</span>
              </dt>
              <dd>{STATUS_HINT[s]}</dd>
            </div>
          ))}
        </dl>
      </DocSection>
      <DocSection title="Not available">
        <ul className="list-disc space-y-1 pl-5">
          <li>Lap and sector times: the tables exist but held no rows in any save examined. Whether a save made during a session fills them is not known.</li>
          <li>Telemetry, car positions, fuel and tyre wear over a race: not found.</li>
          <li>The cause of a retirement: no field identified.</li>
          <li>What a single part design was worth on track: the save holds part values and results, not the link between them.</li>
        </ul>
      </DocSection>
      <DocSection title="Left out on purpose">
        <dl className="space-y-2">
          {Object.entries(NOT_IMPORTED).map(([table, why]) => (
            <div key={table}>
              <dt>
                <code>{table}</code>
              </dt>
              <dd>{why}</dd>
            </div>
          ))}
        </dl>
      </DocSection>
      <DocSection title="Full dictionary">
        <p>
          Every table and field with type, unit, meaning and status:{" "}
          <a href={`${REPO_URL}/blob/main/docs/DATA_DICTIONARY.md`} className="link" target="_blank" rel="noopener noreferrer">
            docs/DATA_DICTIONARY.md
          </a>
          . For a career you imported, <Link href="/data/coverage" className="link">Field coverage</Link> shows the same for your save.
        </p>
      </DocSection>
    </article>
  );
}
