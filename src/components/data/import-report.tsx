"use client";

import { useState } from "react";
import { CircleCheck, Copy, TriangleAlert } from "lucide-react";
import type { ImportSummaryJson } from "@/db/schema";
import { buttonClass, TableWrap } from "@/components/ui/misc";
import { Panel } from "@/components/ui/panel";
import { fmtDate, fmtNumber, humanize } from "@/lib/format";
import { SAVE_TIP } from "@/lib/save-tip";

const ENTITY: Record<string, string> = {
  raceResults: "Race and sprint results",
  qualifyingStages: "Qualifying stage laps",
  pitCrewAttributes: "Pit crew attributes",
  pitStopStages: "Pit stop stages",
  pitStopAwards: "Pit crew awards",
  partDesignStats: "Part values",
  carParts: "Parts fitted to cars",
  teams: "Constructors",
  staffMembers: "Staff",
  teamBudgets: "Constructor budgets",
  teamFinances: "Constructor balances",
  teamExpertise: "Design expertise",
  teamFacilities: "Facilities",
  teamObjectives: "Season objectives",
  careerRecords: "Career records",
  pastStandings: "Final tables before the career",
  pastRaces: "Races before the career",
  pastResults: "Results before the career",
  pastTeamTotals: "Constructor totals before the career",
  careerSnapshots: "Dated states",
  powertrainUsage: "Power unit use",
  financeTransactions: "Ledger entries",
};
/** "raceResults" and "race_results" both read "Race results". */
const entityName = (key: string) => ENTITY[key] ?? humanize(key.replace(/([a-z])([A-Z])/g, "$1_$2").toLowerCase());

const MATCH = {
  new: "A new career was created.",
  same: "The save belongs to a career you already have.",
  adopted: "Recognised as a career imported before saves carried an identity: its races agree with yours.",
  timeline: "The save starts like a career you have but its results differ, so it was kept apart as its own career.",
  apart: "The save carries the same number as a career you have, but the two share no race: both were started from the same file, such as a season mod. It was kept as a career of its own.",
  separate: "Stored as a career of its own, beside the others.",
  replaced: "The save took the place of the career that was here.",
} as const;

/** What an import read, checked and changed. The status word stands above it; nothing here repeats it. */
export function ImportReportView({ summary, importId }: { summary: ImportSummaryJson; importId: number }) {
  const r = summary.report;
  const main = r?.states.find((s) => s.primary);
  const failed = r?.checks.filter((c) => !c.passed) ?? [];
  const passed = r?.checks.filter((c) => c.passed) ?? [];
  const entities = Object.entries(summary.entities)
    .filter(([, c]) => c.extracted)
    .sort((a, b) => b[1].inserted + b[1].updated - (a[1].inserted + a[1].updated) || b[1].extracted - a[1].extracted);
  const unknown = r ? [...r.tables.unknown.map((t) => `${t} (table)`), ...r.columns.unknown] : [];
  return (
    <div className="grid grid-cols-[minmax(0,1fr)] items-start gap-6 lg:grid-cols-2">
      <div className="min-w-0 space-y-6">
        {r && (
          <Panel title="The save">
            <p className="text-[0.8125rem] text-fg-2">
              {r.match === "replaced" && r.replaced ? `The save took the place of ${r.replaced}.` : r.match && MATCH[r.match]} {r.older && "It is older than the newest state of the career, so it only filled gaps."}
            </p>
            <div className="mt-2">
            <TableWrap>
              <table className="table-data">
              <thead>
                <tr>
                  <th>States in the file</th>
                  <th className="r">Season</th>
                  <th className="r">Rounds run</th>
                  <th>Origin</th>
                </tr>
              </thead>
              <tbody>
                {r.states.map((s) => (
                  <tr key={`${s.asOfDate}-${s.completedRounds}`}>
                    <td className="num">{fmtDate(s.asOfDate)}</td>
                    <td className="r num">{s.season}</td>
                    <td className="r num">{s.completedRounds}</td>
                    <td className="text-fg-2">{s.primary ? "The save itself" : "Backup kept by the game"}</td>
                  </tr>
                ))}
              </tbody>
              </table>
            </TableWrap>
            </div>
            {main && (
              <p className="mt-2 text-[0.8125rem] text-fg-2">
                Its qualifying, practice and pit stops cover {main.season} only. {SAVE_TIP}
              </p>
            )}
            <p className="mt-2 text-xs text-fg-3">
              Game version {r.gameVersion ?? "not stated"}. {fmtNumber(r.tables.total)} tables with {fmtNumber(r.columns.total)} fields, {fmtNumber(r.tables.empty)} of the tables are empty{r.tables.read ? `, ${fmtNumber(r.tables.read)} are read` : ""}.
              {r.durationMs != null && ` Read in ${fmtNumber(r.durationMs / 1000, 1)} s.`}
            </p>
          </Panel>
        )}
        {failed.length > 0 && (
          <Panel title="Warnings">
            <ul className="space-y-1.5 text-[0.8125rem]">
              {failed.map((c) => (
                <Line key={c.label} tone="warn" label={c.label} text={c.detail} />
              ))}
            </ul>
          </Panel>
        )}
        {passed.length > 0 && (
          <Panel title="Checks passed" subtitle={`${passed.length} of ${r!.checks.length}`}>
            <ul className="space-y-1.5 text-[0.8125rem]">
              {passed.map((c) => (
                <Line key={c.label} tone="pos" label={c.label} text={c.detail} />
              ))}
            </ul>
          </Panel>
        )}
        {(summary.warnings.length > 0 || r?.editedByTool || (r?.missing.length ?? 0) > 0) && (
          <Panel title="Notes">
            <ul className="list-disc space-y-1 pl-5 text-[0.8125rem] text-fg-2">
              {summary.warnings.map((w) => (
                <li key={w}>{w}</li>
              ))}
              {r?.editedByTool && <li>The file says that an external save tool changed it. Its values are imported as they are.</li>}
              {r && r.missing.length > 0 && <li>Optional tables this save does not have: {r.missing.join(", ")}.</li>}
            </ul>
          </Panel>
        )}
        {unknown.length > 0 && <Unknown items={unknown} importId={importId} version={r!.gameVersion} />}
      </div>
      <Panel title="What changed" flush source="Unchanged records were already stored with the same values.">
        <TableWrap>
          <table className="table-data">
            <thead>
              <tr>
                <th>Records</th>
                <th className="r">Read</th>
                <th className="r">Added</th>
                <th className="r">Updated</th>
                <th className="r">Unchanged</th>
              </tr>
            </thead>
            <tbody>
              {entities.map(([k, c]) => (
                <tr key={k}>
                  <td>{entityName(k)}</td>
                  {[c.extracted, c.inserted, c.updated, c.skipped].map((n, i) => (
                    <td key={i} className={`r num ${n === 0 || i === 3 ? "text-fg-3" : ""}`}>
                      {fmtNumber(n)}
                    </td>
                  ))}
                </tr>
              ))}
            </tbody>
          </table>
        </TableWrap>
      </Panel>
    </div>
  );
}

function Line({ tone, label, text }: { tone: "pos" | "warn"; label: string; text: string }) {
  const Icon = tone === "pos" ? CircleCheck : TriangleAlert;
  return (
    <li className="flex gap-2">
      <Icon className={`mt-0.5 size-4 shrink-0 ${tone === "pos" ? "text-pos" : "text-warn"}`} strokeWidth={1.75} aria-label={tone === "pos" ? "Passed" : "Warning"} />
      <span>
        <span className="font-medium">{label}.</span> <span className="text-fg-2">{text}</span>
      </span>
    </li>
  );
}

/** Tables and fields no examined save had. The copied text holds names only, never values. */
function Unknown({ items, importId, version }: { items: string[]; importId: number; version: string | null }) {
  const [copied, setCopied] = useState(false);
  return (
    <Panel
      title="Not recognised"
      subtitle={`${items.length} names`}
      actions={
        <button
          type="button"
          className={buttonClass("secondary", "sm")}
          onClick={() => navigator.clipboard?.writeText([`Import ${importId}, game version ${version ?? "not stated"}`, ...items].join("\n")).then(() => setCopied(true), () => setCopied(false))}
        >
          <Copy className="size-3.5" strokeWidth={1.75} aria-hidden /> {copied ? "Copied" : "Copy the list"}
        </button>
      }
      source="These names were in none of the saves examined so far. They are not imported and not used; the list holds names only."
    >
      <p className="max-h-40 overflow-y-auto font-mono text-xs leading-5 text-fg-2">{items.join(", ")}</p>
    </Panel>
  );
}
