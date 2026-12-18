import type { Metadata } from "next";
import Link from "next/link";
import { DocSection, DocTitle } from "@/components/site/prose";
import { WORKSPACE_RETENTION_DAYS } from "@/ingestion/workspaces";

export const metadata: Metadata = { title: "Getting started" };

export default function DocsIndexPage() {
  return (
    <article>
      <DocTitle
        title="Getting started"
        lead="How to bring an F1 Manager 24 career into Fusion, what happens to the file, and where to read how every figure is calculated."
      />
      <DocSection title="1. Find your save">
        <p>
          F1 Manager 24 on Windows usually keeps career saves in <code>%LOCALAPPDATA%\F1Manager24\Saved\SaveGames\</code>, as files ending in{" "}
          <code>.sav</code>. Fusion reads the save format of game build 1.11.0, on which the mapping was verified; other builds may import with warnings.
        </p>
      </DocSection>
      <DocSection title="2. Import it">
        <p>
          Open <Link href="/data/import" className="link">Import a save</Link> and choose the file. The game database inside the save is unpacked and mapped in your
          browser; only the extracted records are sent to the server, where they are validated again and stored in one transaction. Importing the same career
          again updates it.
        </p>
        <p>
          Every attempt is listed in <Link href="/data/history" className="link">Import history</Link> with its row counts and warnings, for example tables the
          save did not contain.
        </p>
      </DocSection>
      <DocSection title="3. Read the career">
        <p>
          The application is organised in five areas: <strong>Championship</strong> (overview, seasons, calendar and results), <strong>Drivers</strong>,{" "}
          <strong>Constructors</strong>, <strong>Analysis</strong> (analysis workspace and comparisons) and <strong>Operations</strong> (contracts, finances, car
          development, facilities, pit crews). Press <code>Ctrl K</code> anywhere to search, or <code>?</code> for keyboard shortcuts.
        </p>
        <p>
          No save at hand? Load the demo career from <Link href="/data/sources" className="link">Workspace and sources</Link>. It is fictional and marked as such on
          every page.
        </p>
      </DocSection>
      <DocSection id="privacy" title="Privacy and workspaces">
        <p>
          There are no accounts. Your first import creates a private workspace, remembered by a cookie in this browser. The workspace page shows a private link
          that opens the same workspace on another device; anyone with the link can see its data, so share it only on purpose.
        </p>
        <p>
          Workspaces not opened for {WORKSPACE_RETENTION_DAYS} days are deleted. You can delete a single career or the whole workspace yourself at any time. The
          save file itself is never uploaded or stored.
        </p>
      </DocSection>
      <DocSection title="Methodology and data">
        <p>
          <Link href="/docs/methodology" className="link">Methodology</Link> defines every metric, parameter and finding.{" "}
          <Link href="/docs/data" className="link">Data reference</Link> lists what is read from the save, what is calculated, and what the save does not contain.
        </p>
      </DocSection>
    </article>
  );
}
