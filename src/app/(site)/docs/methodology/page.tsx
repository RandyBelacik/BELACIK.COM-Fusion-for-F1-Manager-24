import type { Metadata } from "next";
import { DocSection, DocTitle } from "@/components/site/prose";
import { METRIC_GROUPS, PARAMETERS } from "@/lib/analytics";

export const metadata: Metadata = {
  title: "Methodology",
  description: "The definition and formula of every metric in Fusion.",
  alternates: { canonical: "/docs/methodology" },
};

const RULES: [string, string][] = [
  ["Stored, calculated, not available", "A figure is either stored by the game or calculated by Fusion with a formula on this page. Nothing is estimated, interpolated or predicted. What a save does not hold is not shown."],
  ["Missing is not zero", "A value that is not known is shown as —. A mean of nothing is not a number, and a retirement is never counted as a position."],
  ["Small samples", "Medians and spreads need a smallest number of races, stated with each metric. Below it nothing is shown. Shares of small samples are shown as counts."],
  ["Scope", "Values next to each other always cover the same races. Careers never mix, and a driver's results stay with the team of that race."],
  ["Best value", "Purple marks the best value of a comparable set, as on a timing screen. Ties are judged at the precision shown; nothing is marked when all values are equal."],
];

export default function MethodologyPage() {
  return (
    <>
      <DocTitle title="Methodology" lead="How every figure is calculated, from which data, and what it does not say." />
      <nav aria-label="On this page" className="flex flex-wrap gap-x-5 gap-y-1 border-b border-line py-3 text-[0.8125rem]">
        {[...METRIC_GROUPS, { id: "parameters", title: "Analysis parameters" }].map((g) => (
          <a key={g.id} href={`#${g.id}`} className="link inline-flex min-h-6 items-center">
            {g.title}
          </a>
        ))}
      </nav>
      <DocSection title="Rules for every figure">
        <dl className="space-y-3">
          {RULES.map(([k, v]) => (
            <div key={k}>
              <dt className="font-semibold text-fg">{k}</dt>
              <dd>{v}</dd>
            </div>
          ))}
        </dl>
      </DocSection>
      {METRIC_GROUPS.map((g) => (
        <DocSection key={g.id} id={g.id} title={g.title}>
          <p>{g.intro}</p>
          <dl className="divide-y divide-line border-t border-line">
            {g.metrics.map((m) => (
              <div key={m.name} className="py-3">
                <dt className="flex flex-wrap items-baseline justify-between gap-x-4">
                  <span className="font-semibold text-fg">{m.name}</span>
                  <span className="text-xs text-fg-3">{m.unit}</span>
                </dt>
                <dd className="mt-0.5 text-fg">{m.formula}</dd>
                <dd className="mt-0.5 text-[0.8125rem] leading-5">
                  {m.reading} <span className="text-fg-3">{m.missing}</span>
                </dd>
              </div>
            ))}
          </dl>
        </DocSection>
      ))}
      <DocSection id="parameters" title="Analysis parameters">
        <p>The analysis workspace plots one value per driver and completed round.</p>
        <dl className="divide-y divide-line border-t border-line">
          {PARAMETERS.map((p) => (
            <div key={p.id} className="py-3">
              <dt className="flex flex-wrap items-baseline justify-between gap-x-4">
                <span className="font-semibold text-fg">{p.label}</span>
                <span className="text-xs text-fg-3">{p.provenance === "measured" ? "Stored by the game" : "Calculated"}</span>
              </dt>
              <dd className="mt-0.5">{p.formula}</dd>
            </div>
          ))}
        </dl>
      </DocSection>
    </>
  );
}
