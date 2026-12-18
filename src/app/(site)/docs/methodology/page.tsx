import type { Metadata } from "next";
import { PageHeader } from "@/components/layout/page-header";
import { Panel } from "@/components/ui/panel";
import { INSIGHT_MIN, PARAMETERS } from "@/lib/analytics";

export const metadata: Metadata = { title: "Methodology" };

const DRIVER_METRICS: [string, string][] = [
  ["Start", "A main-race result whose status is not DNS. Sprints are not counted as starts."],
  ["Win / podium", "Classified main-race finish in P1 / P1–P3."],
  ["Pole position", "Qualifying classification P1 (not the grid after penalties)."],
  ["Points", "All points recorded by the source, main race plus sprint."],
  [
    "Average finish",
    "Mean of classified main-race finishing positions. DNF, DSQ and DNS are excluded, not imputed. Shown as — when there is no classified finish.",
  ],
  ["Average grid / qualifying", "Mean recorded grid position / qualifying position."],
  ["Points per start", "Points ÷ main-race starts. Sprint points are in the numerator; the denominator is main-race starts."],
  ["DNF rate", "Main-race DNFs ÷ starts. Disqualifications are counted separately."],
  ["Positions gained", "Mean of (grid − finish) over classified finishes with a recorded grid."],
  ["Head-to-head", "Over main races both drivers started; a classified finish beats a retirement; races where neither was classified are not awarded."],
  [
    "Teammate finish margin",
    "Calculated. Median of (own finishing position − teammate's) over main races in the same team that both finished; negative means ahead. Retirements are left out, and nothing is shown below three such races.",
  ],
];

const TEAM_METRICS: [string, string][] = [
  ["Historical affiliation", "Every team metric uses the team a driver represented in that session, never the driver's current team."],
  ["Race weekends", "Distinct main races with at least one entry from the team."],
  ["Points per race", "Team points (race + sprint) ÷ race weekends."],
  ["One-two", "Main race where the team's cars finished P1 and P2."],
  ["Driver contribution", "Share of the team's points scored by each driver while driving for it."],
];

const SEASON_METRICS: [string, string][] = [
  [
    "Title fight",
    "Points still available = remaining main races × the most points one main race has paid this season + remaining sprints × the most a sprint has paid. A driver can still win the title if their points plus that total reach the leader's. Shown as open, not counted, when a sprint remains but none has been run yet. Ties on points are not resolved by countback.",
  ],
  ["Won from pole", "Main races in which the qualifying P1 also won, out of the races that have both a pole and a winner."],
  ["Form guide", "A driver's last five main-race results in round order; retirements are marked, not ranked."],
  ["Places changed", "Sum of |grid − finish| over classified finishers of one race: a rough measure of how much the order moved."],
  [
    "Standings movement (+/−)",
    "Position before the latest round with results − position after it, both from the full standings rules (points, then countback). \"new\" marks an entrant without a result before that round.",
  ],
  [
    "Range statistics",
    "In the analysis workspace, for the rounds in view: mean with minimum and maximum, population standard deviation, change (last value − first) and the least-squares trend per round (from three values). They describe the range; none is a forecast.",
  ],
];

const PADDOCK_METRICS: [string, string][] = [
  ["Pit stop time", "Stationary time: the sum of the stop's stage durations as recorded by the game. An incident delay is stored separately."],
  ["Median clean stop", "Median stationary time over stops without an incident delay, so a few very slow stops do not hide a crew's usual pace."],
  ["Stop spread (IQR)", "Interquartile range (upper minus lower quartile) of a team's clean stops; lower means more consistent. Shown from four clean stops."],
  ["Incident rate", "Stops with an incident delay ÷ all stops of the team."],
  ["Pit crew championship", "Sum of the game's fastest-pit-stop award points per team in a season."],
  [
    "Balance history",
    "Calculated backwards from the balance at the save date by removing each day's transactions. The opening balance is the result, not a stored value.",
  ],
  ["Rating", "Our own mean of a person's attributes on a 0–100 scale. Not the game's overall rating, whose weighting is not stored in the save."],
  ["Current part design", "The design fitted to the cars at the save date; when none is fitted, the newest completed design."],
  [
    "Unverified codes",
    "Contract positions other than race seats and reserve, and the units of part stat values, are shown as stored and marked where relevant.",
  ],
];

const INSIGHTS: [string, string][] = [
  ["Fastest over one lap", `Lowest median gap to pole (%), drivers with at least ${INSIGHT_MIN.pace} qualifying sessions with a lap time.`],
  ["Biggest race-day gainer", `Highest mean of grid − finish over classified finishes with a grid, at least ${INSIGHT_MIN.gainer}. Shown only when it is above zero.`],
  [
    "Most consistent finisher",
    `Lowest standard deviation of classified finishing positions, at least ${INSIGHT_MIN.consistent} finishes. Read it with the average finish: a driver who always finishes P15 is consistent too.`,
  ],
  ["In form", "Most points over the latest three completed rounds."],
  [
    "Closest teammate battle",
    `Smallest absolute median qualifying gap between two teammates who both set a lap in the same session, at least ${INSIGHT_MIN.teammates} sessions.`,
  ],
  ["Most retirements", "Most main races with status retired. The save does not record the cause."],
];

export default function MethodologyPage() {
  return (
    <div className="space-y-4">
      <PageHeader
        eyebrow="Documentation"
        title="Methodology"
        description="How data is stored and how every figure is calculated."
      />
      <div className="grid gap-4 xl:grid-cols-2">
        <div className="space-y-4">
          <Panel title="Driver metrics">
            <Definitions rows={DRIVER_METRICS} />
          </Panel>
          <Panel title="Season summary" subtitle="Overview and race pages">
            <Definitions rows={SEASON_METRICS} />
          </Panel>
          <Panel title="Season insights" subtitle="Overview page; a finding appears only when its minimum sample is met">
            <Definitions rows={INSIGHTS} />
          </Panel>
          <Panel title="Operations metrics" subtitle="Contracts, finances, facilities, car development and pit crews">
            <Definitions rows={PADDOCK_METRICS} />
          </Panel>
        </div>
        <div className="space-y-4">
          <section id="parameters" className="scroll-mt-24">
            <Panel title="Analysis parameters" subtitle="Analysis workspace, one value per driver and round">
              <dl className="divide-y divide-line">
                {PARAMETERS.map((p) => (
                  <div key={p.id} className="grid gap-1 py-2.5 sm:grid-cols-[170px_1fr]">
                    <dt className="text-[13px] font-medium">
                      {p.label}
                      <span className="block text-[11px] font-normal text-fg-3">{p.provenance === "measured" ? "Measured, from the save" : "Calculated by Fusion"}</span>
                    </dt>
                    <dd className="text-[13px] leading-5 text-fg-2">{p.formula}</dd>
                  </div>
                ))}
              </dl>
            </Panel>
          </section>
          <Panel title="Constructor metrics">
            <Definitions rows={TEAM_METRICS} />
          </Panel>
          <Panel title="Championship standings">
            <p className="text-[13px] leading-6 text-fg-2">
              Standings are derived from stored results on every request, never stored separately, so they cannot drift from the underlying data. Ordering:
              total points, then countback on main-race finishing positions (most wins, then most second places, and so on). Entrants still level share a
              position.
            </p>
          </Panel>
          <Panel title="Best value">
            <p className="text-[13px] leading-6 text-fg-2">
              In a set of comparable values (a comparison row, a qualifying session) the best value by the metric&apos;s direction is set in purple, as
              on a timing screen. Ties are all marked, judged at the precision shown; a missing value is never best; nothing is marked when fewer than two
              values are present or all are equal. Finishing positions use the podium colours instead.
            </p>
          </Panel>
          <Panel title="Missing data">
            <p className="text-[13px] leading-6 text-fg-2">
              A value that is not available is shown as —, never as 0. Metrics are calculated only from data present in the selected scope; when a source does
              not provide a field (for example grid positions), the dependent metric is unavailable rather than estimated.
            </p>
          </Panel>
          <Panel title="Data provenance">
            <p className="text-[13px] leading-6 text-fg-2">
              Each record belongs to exactly one data source: an F1 Manager 24 career, an external dataset, or the development fixture. Sources never mix. The
              development fixture is fictional: while it is loaded a banner says so on every application page, page headers carry a{" "}
              <span className="rounded-sm border border-warn/40 px-1 text-[11px] text-warn">Fixture</span> badge, and lists that mix it with real careers mark
              each of its rows.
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
