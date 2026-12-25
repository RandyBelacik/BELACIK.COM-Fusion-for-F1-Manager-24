import type { Metadata } from "next";
import Link from "next/link";
import { DocSection, DocTitle } from "@/components/site/prose";
import "@/components/site/site-art.css";
import { PathLight, type PathData } from "@/components/stage/path-light";
import { loadRegistry } from "@/ingestion/registry";
import { LINEAGE, LINEAGE_PAGES } from "@/ingestion/registry/lineage";
import { DOMAINS } from "@/ingestion/registry/types";
import { WORKSPACE_RETENTION_DAYS } from "@/ingestion/workspaces";

export const metadata: Metadata = {
  title: "Getting started",
  description: "Find your F1 Manager 24 save, import it, and see what is stored and where.",
  alternates: { canonical: "/docs" },
};

const STORED: [string, string][] = [
  ["The save file", "On your device. It is opened in the browser and not uploaded. A copy stays in this browser only if you ask for one at import or in the Data explorer."],
  ["The extracted career", "In the database, in your workspace: results, sessions, drivers, staff, contracts, finances, facilities and car parts, with the date of the save."],
  ["A profile of the file", "In the database: names of tables and fields, row counts, and the smallest and largest number of numeric fields. No text from the save, and no ranges from the tables about you."],
  ["Not imported", "The name and logos you typed, in-game mail, and seasons before your career."],
];

/** Every field that is read, from the subject it belongs to to the pages that show it, as the register of the adapter names them. */
async function pathOfFields(): Promise<PathData> {
  const registry = await loadRegistry();
  const shown = LINEAGE.filter((l) => l.pages.length);
  const by = <T,>(list: T[]) => [...Map.groupBy(list, (x) => x)].sort((a, b) => b[1].length - a[1].length).map(([x]) => x);
  const domain = (raw: string) => registry[raw.split(".")[0]].domain;
  const [from, to] = [by(shown.map((l) => domain(l.raw))), by(shown.flatMap((l) => l.pages))];
  return {
    from: from.map((d) => DOMAINS[d]),
    to: to.map((page) => ({ name: LINEAGE_PAGES[page].label, href: LINEAGE_PAGES[page].href })),
    threads: shown.flatMap((l) => l.pages.map((page): [number, number] => [from.indexOf(domain(l.raw)), to.indexOf(page)])).sort((a, b) => a[0] - b[0] || a[1] - b[1]),
  };
}

export default async function DocsIndexPage() {
  const path = await pathOfFields();
  const fields = LINEAGE.filter((l) => l.pages.length).length;
  return (
    <article>
      <DocTitle title="Getting started" lead="Bring a career into Fusion and keep it up to date." />
      <figure className="site-art is-path">
        <PathLight data={path} label={`How ${fields} fields of a save reach the pages of Fusion. Subjects of the save: ${path.from.join(", ")}. Pages: ${path.to.map((t) => t.name).join(", ")}.`} />
        <figcaption>From the save to the page: {fields} fields that are read, each a thread from its subject through the database to every page that shows it.</figcaption>
      </figure>
      <DocSection title="1. Find the save">
        <p>
          On Windows, F1 Manager 24 usually keeps careers in <code className="break-all">%LOCALAPPDATA%\F1Manager24\Saved\SaveGames\</code> as files ending in <code>.sav</code>. The mapping is checked on game version 1.11.0. Another version may
          import with notes, or stop with an error that lists what is missing.
        </p>
      </DocSection>
      <DocSection title="2. Import it">
        <p>
          Open <Link href="/data/import" className="link">Import a save</Link> and choose the file. Your browser unpacks it and sends the extracted career to the server, which validates it and stores all of it or none of it.
        </p>
        <p>
          The import report shows what was read, added and changed, the dated states found in the file, and whether the points added up from the results match the game&apos;s own championship tables. Every report stays in{" "}
          <Link href="/data/history" className="link">Import history</Link>.
        </p>
      </DocSection>
      <DocSection title="3. Import again">
        <p>
          A new save replaces the career you have, unless you choose otherwise on the import page. <em>Add to its career</em> joins several saves of one career: a later save adds its new races and its state on that date, an older one fills
          gaps and overwrites nothing. <em>Keep as another career</em> leaves both side by side.
        </p>
        <p>
          When you add a save, its career is found by the identifier in the file and by the races it has run, not by its name. If its results differ from the career it belongs to, it is kept apart.
        </p>
        <p>
          To keep every season in full, add a save at least once each season: when a new one starts, the game removes the qualifying, practice, pit stops and transactions of the old one from the save; what you imported before stays here.
        </p>
      </DocSection>
      <DocSection title="4. Read the career">
        <p>
          After an import you stand in <Link href="/core" className="link">the Core</Link>: every record of the career as one body. Click a point to open its file, follow a link to the next, or ask the console a question such as <code>most wins 2025</code>.
          What you choose you let go by clicking it again, by clicking empty space or with <code>Esc</code>. <i>Show</i> tells the career in scenes, and the play button replays it with the championship of each day.
          Type <code>help</code> there for the manual. It takes some learning; everything in it is also on the ordinary pages.
        </p>
        <p>
          Core, Championship, Analysis, Operations and Data are in the rail on the left. The season you choose at the top applies to every page. Follow a name to go deeper: championship, constructor, driver, race, session. Press <code>Ctrl K</code> to
          search and <code>?</code> for keyboard shortcuts.
        </p>
        <p>
          <Link href="/car" className="link">Car engineering</Link> shows the car part by part: what the save stores, how it compares and what it means on a real car. Every chart has its tools in the corner: change its look, save it as a PNG or copy its
          values. The starting look of all charts, light or dark and the accent are under <Link href="/settings" className="link">Appearance and charts</Link>.
        </p>
        <p>
          Every table exports to CSV and lets you choose its columns. The Report button of a season opens a version made for paper or PDF.
        </p>
        <p>
          No save? Load the demo career from <Link href="/data/sources#demo" className="link">Workspace and careers</Link>. It is fictional and marked as a demo.
        </p>
      </DocSection>
      <DocSection id="privacy" title="Privacy and workspaces">
        <dl className="border-t border-line">
          {STORED.map(([k, v]) => (
            <div key={k} className="grid gap-x-6 border-b border-line py-2 sm:grid-cols-[11.25rem_1fr]">
              <dt className="font-semibold text-fg">{k}</dt>
              <dd>{v}</dd>
            </div>
          ))}
        </dl>
        <p>
          There are no accounts. Your first import creates a workspace, remembered by a cookie in this browser. Its private link opens the same workspace on another device, and anyone who has the link can read, change and delete it. A lost link
          cannot be recovered.
        </p>
        <p>
          Workspaces nobody opens for {WORKSPACE_RETENTION_DAYS} days are deleted. You can delete one career or the whole workspace at any time. Copies kept in this browser are deleted separately, in the Data explorer.
        </p>
      </DocSection>
    </article>
  );
}
