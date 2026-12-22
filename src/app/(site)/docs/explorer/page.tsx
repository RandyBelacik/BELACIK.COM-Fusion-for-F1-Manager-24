import type { Metadata } from "next";
import Link from "next/link";
import { DocSection, DocTitle } from "@/components/site/prose";

export const metadata: Metadata = {
  title: "Data explorer",
  description: "Browse, filter, compare and query every table of an F1 Manager 24 save in your browser.",
  alternates: { canonical: "/docs/explorer" },
};

export default function ExplorerDocsPage() {
  return (
    <article>
      <DocTitle title="Data explorer" lead="Every table and field of a save as the game stored it, with what is known about each." />
      <DocSection title="Open a save">
        <p>
          Open the <Link href="/data/explorer" className="link">Data explorer</Link> and choose a file. It is read in this browser and not uploaded. The file is forgotten when you leave the page, unless you keep a copy in this browser.
        </p>
        <p>One file can hold several dated states of the career. Choose the state at the top; everything below follows it.</p>
      </DocSection>
      <DocSection title="Find a table or field">
        <p>
          The list on the left groups the tables by subject. The search looks through table names, field names and meanings, so <em>retired</em> finds <code>Races_Results.DNF</code>. Empty tables are marked.
        </p>
      </DocSection>
      <DocSection title="Records, fields, changes">
        <p>
          <strong>Records</strong> shows the rows. Sort by a column, search for a value, combine filters, and export the result as CSV. Ids are followed by the name they stand for. Select a row to see every field with its meaning and unit; the
          arrow next to a value opens the record it refers to, and a list at the end shows the records that refer back.
        </p>
        <p>
          <strong>Fields</strong> describes the columns. Select one to see its range, its most frequent values, and where Fusion stores and shows it.
        </p>
        <p>
          <strong>Changes</strong> compares the table between two states of the file: rows added, changed and removed, with the values before and after.
        </p>
      </DocSection>
      <DocSection title="Write a query">
        <p>
          Developer mode adds a SQL tab. Queries run in this browser on a copy of the database and are read-only. Results are limited to 500 rows, and long text is shortened.
        </p>
      </DocSection>
      <DocSection title="Status marks">
        <p>
          <strong>Confirmed</strong> meanings were checked against other data in a real save. <strong>Probable</strong> ones fit the data but were not proven. <strong>Unknown</strong> fields were examined without establishing what they mean. The full rule is in the{" "}
          <Link href="/docs/data" className="link">data reference</Link>.
        </p>
      </DocSection>
      <DocSection title="Remove copies">
        <p>Copies kept in this browser are listed when you open the explorer, each with a delete button. Clearing the site data of your browser removes them too.</p>
      </DocSection>
    </article>
  );
}
