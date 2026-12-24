import { FactGrid, StripRows } from "@/components/charts/rows";
import { StatTable, type StatCell } from "@/components/tables/stat-table";
import { EmptyState } from "@/components/ui/misc";
import { Panel } from "@/components/ui/panel";
import { attributeAverage, median, ratingOf } from "@/lib/analytics";
import { teamColor } from "@/lib/color";
import { fmtDate, fmtNumber, fmtSigned, humanize } from "@/lib/format";
import type { listDriverMarket, listDriverStates } from "@/services/extended";

type Market = Awaited<ReturnType<typeof listDriverMarket>>;
type States = Awaited<ReturnType<typeof listDriverStates>>;

/** Stored attributes against the drivers who hold a race seat, and how they moved between saved states. */
export function DriverAbility({ driverId, market, states, asOf }: { driverId: number; market: Market; states: States; asOf: string | null }) {
  const me = market.find((m) => m.driver.id === driverId);
  if (!me?.attributes.length) return <EmptyState title="No attributes stored for this driver" />;
  const grid = market.filter((m) => m.contract && m.contract.positionInTeam <= 2);
  const field = (key: string) => grid.flatMap((m) => m.attributes.find((a) => a.attribute === key)?.value ?? []);
  const attrs = [...me.attributes].sort((a, b) => a.attribute.localeCompare(b.attribute));
  const all = attrs.flatMap((a) => [a.value, ...field(a.attribute)]);
  const min = Math.max(0, Math.floor((Math.min(...all) - 2) / 10) * 10);
  const average = attributeAverage(me.attributes);
  const fieldAverage = median(grid.flatMap((m) => attributeAverage(m.attributes) ?? []));
  const color = teamColor(me.team?.color ?? null);
  const p = me.profile;
  // Only states that hold this driver's attributes; the newest is last.
  const history = states.filter((s) => Object.keys(s.state.attributes).length);

  return (
    <div className="grid grid-cols-[minmax(0,1fr)] items-start gap-14 xl:grid-cols-[minmax(0,3fr)_minmax(0,2fr)] xl:grid-rows-[auto_1fr]">
      <Panel
        level="primary"
        title="Attributes"
        chart="attributes"
        subtitle={`Among ${grid.length} drivers with a race seat`}
        source={`Stored values on ${fmtDate(asOf)}. Large dot: this driver. Small dots: the other race drivers. Line: their median.`}
      >
        <StripRows
          min={min}
          max={100}
          valueWidth="8rem"
          ticks={Array.from({ length: (100 - min) / 10 + 1 }, (_, i) => ({ at: min + i * 10, label: String(min + i * 10) })).filter((_, i, a) => a.length < 7 || i % 2 === 0)}
          rows={[...attrs]
            .sort((a, b) => b.value - a.value)
            .map((a) => {
              const xs = field(a.attribute);
              const m = median(xs);
              return { key: a.attribute, label: humanize(a.attribute), values: xs, median: m, own: a.value, ownColor: color, text: String(a.value), sub: m == null ? undefined : `${fmtSigned(a.value - m, 0)} to median` };
            })}
        />
      </Panel>
      <div className="xl:row-span-2">
        <Panel title="Profile" source="The mean of the attributes is our own summary, not the overall rating shown in the game.">
          <FactGrid
            cols={1}
            items={[
              { label: "Mean of attributes", value: fmtNumber(average, 1), note: fieldAverage == null ? undefined : `median of race drivers ${fmtNumber(fieldAverage, 1)}` },
              { label: "Improvability", value: p?.improvability ?? "—" },
              { label: "Aggression", value: p?.aggression ?? "—" },
              { label: "Marketability", value: p?.marketability ?? "—" },
              { label: "Mentality", value: p?.mentality ?? "—", note: p?.mentality == null ? undefined : "of 100" },
              { label: "Retirement age", value: p?.retirementAge ?? "—" },
            ]}
          />
        </Panel>
      </div>
        {history.length > 1 && (
          <StatTable
            id="driver-states"
            title="Between saved states"
            noun={["attribute", "attributes"]}
            source="Stored values of every state imported for this career."
            columns={[
              { key: "name", label: "Attribute" },
              ...history.map((h, i) => ({ key: `s${i}`, label: fmtDate(h.date), format: "int" as const, mute: i < history.length - 1 })),
              { key: "change", label: "Change", format: "signed" as const },
            ]}
            rows={[
              ...attrs.map((a) => {
                const at = history.map((h) => h.state.attributes[a.attribute]?.[0] ?? null);
                return { id: a.attribute, cells: { name: humanize(a.attribute), ...Object.fromEntries(at.map((v, i) => [`s${i}`, v])), change: delta(at) } };
              }),
              { id: "mean", cells: { name: { v: "Mean", tone: "strong" as const }, ...Object.fromEntries(history.map((h, i): [string, StatCell] => { const v = ratingOf(h.state.attributes); return [`s${i}`, v == null ? null : { v, t: fmtNumber(v, 1) }]; })), change: mean(history) } },
            ]}
          />
        )}
    </div>
  );
}

const tone = (d: number) => (d > 0 ? ("pos" as const) : d < 0 ? ("neg" as const) : ("mute" as const));
function delta(values: (number | null)[]): StatCell {
  const known = values.filter((v) => v != null);
  if (known.length < 2) return null;
  const d = known.at(-1)! - known[0]!;
  return { v: d, tone: tone(d) };
}
function mean(history: States): StatCell {
  const xs = history.flatMap((h) => ratingOf(h.state.attributes) ?? []);
  if (xs.length < 2) return null;
  const d = xs.at(-1)! - xs[0];
  return { v: d, t: fmtSigned(d, 1), tone: tone(d) };
}
