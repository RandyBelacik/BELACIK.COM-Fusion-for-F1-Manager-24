import type { Metadata } from "next";
import { PageHeader } from "@/components/layout/page-header";
import { Panel } from "@/components/ui/panel";

export const metadata: Metadata = { title: "Methodology" };

const DRIVER_METRICS: [string, string][] = [
  ["Start", "A main-race result whose status is not DNS. Sprints are not counted as starts."],
  ["Win / podium", "Classified main-race finish in P1 / P1–P3."],
  ["Pole position", "Qualifying classification P1 (not the grid after penalties)."],
  ["Points", "All points recorded by the source, main race plus sprint."],
  ["Average finish", "Mean of classified main-race finishing positions. DNF, DSQ and DNS are excluded, not imputed. Shown as — when there is no classified finish."],
  ["Average grid / qualifying", "Mean recorded grid position / qualifying position."],
  ["Points per start", "Points ÷ main-race starts. Sprint points are in the numerator; the denominator is main-race starts."],
  ["DNF rate", "Main-race DNFs ÷ starts. Disqualifications are counted separately."],
  ["Positions gained", "Mean of (grid − finish) over classified finishes with a recorded grid."],
  ["Head-to-head", "Over main races both drivers started; a classified finish beats a retirement; races where neither was classified are not awarded."],
];

const TEAM_METRICS: [string, string][] = [
  ["Historical affiliation", "Every team metric uses the team a driver represented in that session, never the driver's current team."],
  ["Race weekends", "Distinct main races with at least one entry from the team."],
  ["Points per race", "Team points (race + sprint) ÷ race weekends."],
  ["One-two", "Main race where the team's cars finished P1 and P2."],
  ["Driver contribution", "Share of the team's points scored by each driver while driving for it."],
];

export default function AboutPage() {
  return (
    <div className="space-y-4">
      <PageHeader
        eyebrow="System"
        title="Methodology"
        description="How Motorsport Lens stores data and calculates every figure. The same definitions are implemented in src/lib/analytics and documented in docs/ANALYTICS_METHODOLOGY.md."
      />
      <div className="grid gap-4 xl:grid-cols-2">
        <Panel title="Driver metrics">
          <Definitions rows={DRIVER_METRICS} />
        </Panel>
        <div className="space-y-4">
          <Panel title="Constructor metrics">
            <Definitions rows={TEAM_METRICS} />
          </Panel>
          <Panel title="Championship standings">
            <p className="text-[13px] leading-6 text-fg-2">
              Standings are derived from stored results on every request, never stored separately, so they cannot drift from the underlying data. Ordering: total points, then countback on main-race finishing positions (most wins, then most second places, and so on). Entrants still level share a position.
            </p>
          </Panel>
          <Panel title="Missing data">
            <p className="text-[13px] leading-6 text-fg-2">
              A value that is not available is shown as —, never as 0. Metrics are calculated only from data present in the selected scope; when a source does not provide a field (for example grid positions), the dependent metric is unavailable rather than estimated.
            </p>
          </Panel>
          <Panel title="Data provenance">
            <p className="text-[13px] leading-6 text-fg-2">
              Each record belongs to exactly one data source: an F1 Manager 24 career, an external dataset, or the development fixture. Sources never mix. The development fixture is fictional and is always marked <span className="rounded-sm border border-warn/40 px-1 font-mono text-[10px] text-warn">FIXTURE</span>.
            </p>
          </Panel>
        </div>
      </div>
    </div>
  );
}

function Definitions({ rows }: { rows: [string, string][] }) {
  return (
    <dl className="divide-y divide-line">
      {rows.map(([term, def]) => (
        <div key={term} className="grid gap-1 py-2.5 sm:grid-cols-[170px_1fr]">
          <dt className="text-[13px] font-medium">{term}</dt>
          <dd className="text-[13px] leading-5 text-fg-2">{def}</dd>
        </div>
      ))}
    </dl>
  );
}
