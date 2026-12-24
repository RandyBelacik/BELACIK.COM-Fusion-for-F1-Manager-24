import clsx from "clsx";
import { PART_ORDER } from "@/components/extended/labels";
import { fmtDate, fmtMoney, humanize } from "@/lib/format";
import type { listDesigns } from "@/services/extended";

type Design = Awaited<ReturnType<typeof listDesigns>>[number];
const day = (iso: string) => Date.parse(iso) / 86_400_000;

/** When each part was designed: a bar from the start of a design to its completion, with the races as ticks. */
export function DesignTimeline({ designs, races, from, to }: { designs: Design[]; races: { round: number; name: string; date: string | null; completed: boolean }[]; from: string; to: string }) {
  const [a, b] = [day(from), day(to)];
  const at = (iso: string) => Math.max(0, Math.min(100, ((day(iso) - a) / (b - a || 1)) * 100));
  const dated = designs.filter((d) => d.createdDate && (d.completedDate ?? to) >= from && d.createdDate <= to);
  const parts = [...new Set(dated.map((d) => d.partType))].sort((x, y) => PART_ORDER.indexOf(x) - PART_ORDER.indexOf(y));
  const months: { label: string; at: number }[] = [];
  for (let d = new Date(`${from.slice(0, 7)}-01T00:00:00Z`); d.toISOString().slice(0, 10) <= to; d.setUTCMonth(d.getUTCMonth() + 1)) {
    const iso = d.toISOString().slice(0, 10);
    if (iso >= from) months.push({ label: d.toLocaleDateString("en-GB", { month: "short", timeZone: "UTC" }), at: at(iso) });
  }
  const ticks = races.filter((r) => r.completed && r.date && r.date >= from && r.date <= to);
  return (
    <div data-scroll className="overflow-x-auto px-[var(--inset,0.75rem)] pb-2" tabIndex={0} role="region" aria-label="Design timeline">
      <div className="min-w-[44rem] text-[13px]">
        <div className="grid grid-cols-[7.5rem_1fr] gap-3" aria-hidden>
          <span />
          <span className="relative h-5 text-[11px] text-fg-3">
            {months.map((m) => (
              <span key={m.at} className="absolute" style={{ left: `${m.at}%` }}>
                {m.label}
              </span>
            ))}
          </span>
        </div>
        <ul>
          {parts.map((p) => (
            <li key={p} className="grid grid-cols-[7.5rem_1fr] items-center gap-3 border-t border-line">
              <span className="text-fg-2">{humanize(p)}</span>
              <span className="relative block h-[calc(2.25rem*var(--row,1))]">
                {months.map((m) => (
                  <span key={m.at} className="absolute inset-y-0 w-px bg-line" style={{ left: `${m.at}%` }} aria-hidden />
                ))}
                {ticks.map((r) => (
                  <span key={r.round} className="absolute bottom-0 h-1.5 w-px bg-fg-3" style={{ left: `${at(r.date!)}%` }} aria-hidden />
                ))}
                {dated
                  .filter((d) => d.partType === p)
                  .map((d) => {
                    const start = at(d.createdDate!);
                    const end = d.completedDate ? at(d.completedDate) : 100;
                    const text = `Design ${d.designNumber}: started ${fmtDate(d.createdDate)}, ${d.completedDate ? `finished ${fmtDate(d.completedDate)}` : `in progress, ${Math.round((d.progress ?? 0) * 100)} %`}, ${fmtMoney(d.designCost)}${d.fitted ? `, fitted to ${d.fitted === 2 ? "both cars" : "one car"}` : ""}`;
                    return (
                      <span
                        key={d.id}
                        title={text}
                        className={clsx("absolute top-1.5 flex h-5 items-center overflow-hidden rounded-[2px] border px-1 text-[11px] leading-none", d.fitted ? "border-fg-2 bg-fg-2 font-semibold text-bg" : d.completedDate ? "border-line-strong bg-elevated text-fg-2" : "border-dashed border-fg-3 text-fg-2")}
                        style={{ left: `${start}%`, width: `max(1.25rem, ${end - start}%)` }}
                      >
                        <span className="num" aria-hidden>
                          {d.designNumber}
                        </span>
                        <span className="sr-only">{text}</span>
                      </span>
                    );
                  })}
              </span>
            </li>
          ))}
        </ul>
        <ul className="flex flex-wrap gap-x-4 border-t border-line pt-2 text-xs text-fg-3" aria-label="Legend">
          <li className="flex items-center gap-1.5">
            <span className="h-3 w-5 rounded-[2px] bg-fg-2" aria-hidden /> On the car
          </li>
          <li className="flex items-center gap-1.5">
            <span className="h-3 w-5 rounded-[2px] border border-line-strong bg-elevated" aria-hidden /> Finished
          </li>
          <li className="flex items-center gap-1.5">
            <span className="h-3 w-5 rounded-[2px] border border-dashed border-fg-3" aria-hidden /> In progress
          </li>
          <li className="flex items-center gap-1.5">
            <span className="h-2 w-px bg-fg-3" aria-hidden /> Race
          </li>
        </ul>
      </div>
    </div>
  );
}
