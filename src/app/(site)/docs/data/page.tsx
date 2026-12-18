import type { Metadata } from "next";
import { DocSection, DocTitle } from "@/components/site/prose";
import { REPO_URL } from "@/components/site/links";

export const metadata: Metadata = { title: "Data reference" };

/** Summary of docs/DATA_INVENTORY.md: what is read, how it is classified, and what is not there. */
const AREAS: { area: string; tables: string; kind: string; shown: string }[] = [
  { area: "Drivers, teams, circuits", tables: "Staff_BasicData, Staff_DriverData, Teams, Teams_Colours, Races_Tracks, Countries", kind: "Measured", shown: "Everywhere" },
  { area: "Race and sprint results", tables: "Races, Races_Results, Races_SprintResults", kind: "Measured", shown: "Championship, profiles, analysis" },
  { area: "Qualifying", tables: "Races_QualifyingResults (final stage reached, best lap)", kind: "Measured", shown: "Race pages, analysis" },
  { area: "Practice", tables: "Races_PracticeResults (best lap, laps, time on track)", kind: "Measured", shown: "Race pages, driver profiles" },
  { area: "Pit stops", tables: "Races_PitStopTimings, Races_PitStopResults", kind: "Measured", shown: "Operations: pit crews, race pages" },
  { area: "Ratings and profiles", tables: "Staff_PerformanceStats, Staff_GameData, Staff_DriverData", kind: "Snapshot", shown: "Driver profiles" },
  { area: "Contracts", tables: "Staff_Contracts", kind: "Snapshot", shown: "Operations: contracts and market" },
  { area: "Career records", tables: "Staff_Driver_RaceRecordBeforeGameStart, …PerSeason", kind: "Snapshot", shown: "Driver profiles" },
  { area: "Finances", tables: "Finance_TeamBalance, Finance_Transactions", kind: "Snapshot", shown: "Operations: finances, team profiles" },
  { area: "Facilities", tables: "Buildings_HQ, Buildings", kind: "Snapshot", shown: "Operations: facilities, team profiles" },
  { area: "Car development", tables: "Parts_Designs, Parts_Designs_StatValues, Parts_CarLoadout", kind: "Snapshot", shown: "Operations: car development" },
];

export default function DataReferencePage() {
  return (
    <article>
      <DocTitle
        title="Data reference"
        lead="What Fusion reads from an F1 Manager 24 save, how each value is classified, and what the save does not contain."
      />
      <DocSection title="Classification">
        <dl className="grid gap-x-6 gap-y-2 sm:grid-cols-[120px_1fr]">
          <dt className="font-semibold text-fg">Measured</dt>
          <dd>Copied from the save as the game stores it, at most converted in unit (seconds to milliseconds).</dd>
          <dt className="font-semibold text-fg">Snapshot</dt>
          <dd>Describes the career at the save&apos;s in-game date. Replaced, not versioned, on every import, so it has no history.</dd>
          <dt className="font-semibold text-fg">Calculated</dt>
          <dd>Computed by Fusion from measured values, each with a published formula: standings, averages, gaps, form, distributions.</dd>
        </dl>
      </DocSection>
      <DocSection title="What is read">
        <div className="-mx-1 overflow-x-auto">
          <table className="table-data min-w-[640px] border-y border-line">
            <thead>
              <tr>
                <th>Area</th>
                <th>Save tables</th>
                <th>Kind</th>
                <th>Shown in</th>
              </tr>
            </thead>
            <tbody>
              {AREAS.map((a) => (
                <tr key={a.area}>
                  <td className="font-medium text-fg">{a.area}</td>
                  <td className="whitespace-normal! font-mono text-[11.5px]">{a.tables}</td>
                  <td>{a.kind}</td>
                  <td className="whitespace-normal!">{a.shown}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
        <p>
          Standings are never stored: they are derived from results on each request. Results keep the team of that session, so a driver who changed teams is
          counted for the right constructor.
        </p>
      </DocSection>
      <DocSection title="Not in the save">
        <ul className="list-disc space-y-1 pl-5">
          <li>Lap-by-lap times, sectors, telemetry, tyre stints, fuel and weather.</li>
          <li>Race gaps or intervals in seconds; only finishing positions and status.</li>
          <li>Causes of retirements, penalties or incidents.</li>
          <li>History of ratings, finances, facilities or designs (one snapshot per import).</li>
        </ul>
        <p>Fusion therefore shows no race pace, degradation or undercut analysis, and it never estimates or predicts a value.</p>
      </DocSection>
      <DocSection title="Shown as stored, meaning unverified">
        <p>
          Contract positions other than race seat and reserve, the units of car part values and whether higher is better, building effects and transaction
          categories are displayed as the game stores them and marked where it matters.
        </p>
      </DocSection>
      <DocSection title="Full inventory">
        <p>
          Every table, field, relationship, existing calculation and the list of fields not yet used is in{" "}
          <a href={`${REPO_URL}/blob/main/docs/DATA_INVENTORY.md`} className="link" target="_blank" rel="noopener noreferrer">
            docs/DATA_INVENTORY.md
          </a>
          .
        </p>
      </DocSection>
    </article>
  );
}
