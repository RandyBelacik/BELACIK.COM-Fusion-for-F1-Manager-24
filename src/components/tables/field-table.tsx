import { StatTable, type StatRow } from "./stat-table";
import { median } from "@/lib/analytics";

export type FieldMetric = {
  key: string;
  label: string;
  better: "high" | "low";
  value: number | null;
  /** Values of everyone in the ranking, the entrant included. */
  field: number[];
  text: (v: number) => string;
  note?: string;
  /** The page that explains the figure. */
  href?: string;
  /** The value of the entrant next in the table. */
  rival?: number | null;
};

const rankOf = (m: FieldMetric) => 1 + m.field.filter((v) => (m.better === "high" ? v > m.value! : v < m.value!)).length;

/** Places a value between the worst (0) and the best (1) of the field. */
const scale = (m: FieldMetric) => {
  const [lo, hi] = [Math.min(...m.field, m.value!), Math.max(...m.field, m.value!)];
  return (v: number) => (hi === lo ? 1 : m.better === "high" ? (v - lo) / (hi - lo) : (hi - v) / (hi - lo));
};

/** One entrant's figures with their rank, next to the rival in the table, the field median and the best value. */
export function FieldTable({ id, metrics, ranked = true, rival, color, subtitle, lead, source, level }: { id: string; metrics: FieldMetric[]; ranked?: boolean; rival?: { name: string; position: number }; /** Colour of the entrant on the strip. */ color?: string; subtitle: string; /** What matters most, said before the ranks. */ lead?: string; source: string; level?: "primary" }) {
  const shown = metrics.filter((m) => m.value != null && m.field.length > 2);
  if (!shown.length) return null;
  // The places in the field, as a share of it: names what to look at first.
  const places = shown.map((m) => ({ m, rank: rankOf(m), share: (rankOf(m) - 1) / (m.field.length - 1) }));
  const [best, worst] = [places.reduce((a, b) => (b.share < a.share ? b : a)), places.reduce((a, b) => (b.share > a.share ? b : a))];
  const names = (share: number) => {
    const same = places.filter((p) => p.share === share);
    return `${same.slice(0, 2).map((p) => p.m.label.toLowerCase().replace(/^q1/, "Q1")).join(" and ")}${same.length > 2 ? ` and ${same.length - 2} more` : ""} (${same[0].rank} of ${same[0].m.field.length})`;
  };
  const strip = (m: FieldMetric, rank: number) => ({
    field: m.field.map(scale(m)),
    own: scale(m)(m.value!),
    ownColor: color,
    rival: m.rival == null ? undefined : scale(m)(m.rival),
    label: `${m.label}: ${m.text(m.value!)}, ${ranked ? `${rank} of ${m.field.length}, ` : ""}best ${m.text(m.better === "high" ? Math.max(...m.field) : Math.min(...m.field))}, median ${m.text(median(m.field)!)}`,
  });
  const rows: StatRow[] = places.map(({ m, rank }) => ({
    id: m.key,
    cells: {
      metric: { v: m.label, sub: m.note, href: m.href, strip: strip(m, rank) },
      value: { v: m.value, t: m.text(m.value!) },
      rank: ranked ? { v: rank, t: `${rank} of ${m.field.length}`, tone: rank === 1 ? "best" : undefined } : null,
      strip: { v: null, strip: strip(m, rank) },
      rival: m.rival == null ? null : { v: m.rival, t: m.text(m.rival) },
      median: { v: median(m.field), t: m.text(median(m.field)!) },
      best: { v: m.better === "high" ? Math.max(...m.field) : Math.min(...m.field), t: m.text(m.better === "high" ? Math.max(...m.field) : Math.min(...m.field)) },
    },
  }));
  return (
    <StatTable
      id={id}
      level={level}
      title="Against the field"
      subtitle={[lead, ranked && best.rank !== worst.rank ? `Best rank: ${names(best.share)}, lowest: ${names(worst.share)}.` : !lead && subtitle].filter(Boolean).join(" ")}
      noun={["metric", "metrics"]}
      columns={[
        { key: "metric", label: "Metric" },
        { key: "value", label: "Value", align: "right", strong: true },
        { key: "rank", label: "Rank", align: "right", firstDir: "asc", priority: rival ? 2 : undefined },
        { key: "strip", label: "Worst to best", noExport: true, title: `One dot per entrant. Filled: this one${rival ? `, ring: P${rival.position}` : ""}`, priority: 2 },
        ...(rival ? [{ key: "rival", label: `P${rival.position}`, align: "right" as const, title: `${rival.name}, next in the championship` }] : []),
        { key: "median", label: "Field median", align: "right", mute: true, priority: rival ? 3 : 2 },
        { key: "best", label: "Field best", align: "right", mute: true, priority: 3 },
      ]}
      rows={rows}
      source={`${ranked && best.rank !== worst.rank ? `${subtitle}. ` : ""}${source}`}
    />
  );
}
