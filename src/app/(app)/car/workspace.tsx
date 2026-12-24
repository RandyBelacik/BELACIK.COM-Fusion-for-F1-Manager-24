"use client";

import clsx from "clsx";
import { X } from "lucide-react";
import Link from "next/link";
import { usePathname, useSearchParams } from "next/navigation";
import { useCallback, useEffect, useMemo, useRef, type ReactNode } from "react";
import { DevelopmentChart } from "@/components/car/development-chart";
import { FieldStrip } from "@/components/car/field-strip";
import { areaInfo } from "@/components/car/car-stage";
import { GAME_PARTS, OTHER_AREAS, type CarArea, type CarView, type GamePart } from "@/components/car/car-drawing";
import { PartIcon } from "@/components/car/part-icon";
import { conditionColor, plainColor, rampColor } from "@/components/car/scale";
import { Layer, OriginTag } from "@/components/car/tags";
import { SERIES_COLORS } from "@/components/charts/palette";
import { CarLight, type CarLightData } from "@/components/stage/car-light";
import { Stage } from "@/components/stage/stage";
import { EmptyState, TeamSwatch } from "@/components/ui/misc";
import { Panel } from "@/components/ui/panel";
import { Segmented } from "@/components/ui/popover";
import {
  allocationLeft,
  designChange,
  designOn,
  developmentByDay,
  fieldOf,
  fieldStanding,
  fitOf,
  notFitted,
  referenceDesigns,
  type CarData,
  type CarDesign,
  type FieldStanding,
} from "@/lib/analytics/car";
import { byStatOrder, canRank, DIRECTION_LABEL, NOT_STORED, PART_INFO, STAT_INFO, STAT_ORDER, statInfo, type StatInfo } from "@/lib/car-knowledge";
import { resolveSeriesColors } from "@/lib/color";
import { fmtDate, fmtNumber, fmtSigned } from "@/lib/format";
import type { PowerUnitUse } from "@/services/car";

type Team = { id: number; name: string; color: string | null };
type Limits = { engines: number | null; ers: number | null; gearboxes: number | null };
const VIEWS: { id: CarView; label: string }[] = [
  { id: "bodywork", label: "Bodywork" },
  { id: "cutaway", label: "Cutaway" },
  { id: "exploded", label: "Exploded" },
];
const AREAS: CarArea[] = [...GAME_PARTS, ...OTHER_AREAS];
const isPart = (id: CarArea | null): id is GamePart => (GAME_PARTS as readonly string[]).includes(id ?? "");

const digits = (v: number) => (Math.abs(v) < 20 ? 2 : 0);
/** The value as the game shows it; the raw one where the save has nothing else. */
function fmtStat(info: StatInfo, d: CarDesign, stat: string): { text: string; raw: boolean } {
  const v = d.shown[stat];
  if (v != null) return { text: info.scale === "percent" ? `${fmtNumber(v, 1)} %` : fmtNumber(v, digits(v)), raw: false };
  return { text: d.values[stat] == null ? "—" : fmtNumber(d.values[stat], 0), raw: true };
}
/** Lower case inside a sentence, but DRS stays DRS. */
const lower = (s: string) => (/^[A-Z]{2}/.test(s) ? s : s[0].toLowerCase() + s.slice(1));
const rankText = (s: FieldStanding) => `${s.tied ? "joint " : ""}P${s.rank}`;

export function CarWorkspace({ data, use, teams, ownTeam, asOf, season, limits, head }: { data: CarData; use: PowerUnitUse[]; teams: Team[]; ownTeam: number | null; asOf: string | null; season: { id: number; year: number }; limits: Limits; /** What stands around the title. */ head: { title: string; kicker?: string; badge?: ReactNode } }) {
  const pathname = usePathname();
  const params = useSearchParams();
  const pick = <T,>(key: string, all: readonly T[], read: (raw: string) => T, fallback: T): T => {
    const raw = params.get(key);
    const v = raw == null ? fallback : read(raw);
    return all.includes(v) ? v : fallback;
  };
  const ids = teams.map((t) => t.id);
  const byId = useMemo(() => new Map(teams.map((t) => [t.id, t])), [teams]);
  const teamId = pick("team", ids, Number, ownTeam != null && ids.includes(ownTeam) ? ownTeam : ids[0]);
  const car = pick("car", [1, 2], Number, 1);
  const vs = pick<number | null>("vs", [...ids.filter((i) => i !== teamId), null], Number, null);
  const view = pick("view", VIEWS.map((v) => v.id), (r) => r as CarView, "bodywork");
  /** Without `part`, or with `part=none`, it is the car as a whole: nothing is picked on it. */
  const area = pick<CarArea | null>("part", [...AREAS, null], (r) => (r === "none" ? null : (r as CarArea)), null);
  const lens = pick("lens", ["livery", "condition", ...STAT_ORDER], String, "livery");

  // The view lives in the address, so it can be shared; all data is already here.
  const set = useCallback(
    (next: Record<string, string | number | null>) => {
      const sp = new URLSearchParams(window.location.search);
      for (const [k, v] of Object.entries(next)) {
        if (v == null) sp.delete(k);
        else sp.set(k, String(v));
      }
      window.history.replaceState(null, "", `${pathname}?${sp}`);
    },
    [pathname],
  );

  const team = byId.get(teamId)!;
  const cells = useMemo(() => {
    const out: { part: GamePart; stat: string; info: StatInfo; design: CarDesign; standing: FieldStanding | null }[] = [];
    for (const part of GAME_PARTS) {
      const design = designOn(data, teamId, car, part);
      if (!design) continue;
      for (const stat of Object.keys(design.values).sort(byStatOrder)) out.push({ part, stat, info: statInfo(part, stat), design, standing: fieldStanding(fieldOf(data, car, part, stat), teamId) });
    }
    return out;
  }, [data, teamId, car]);
  const statsHere = [...new Set(cells.map((c) => c.stat))].sort(byStatOrder);
  const ownStats = cells.filter((c) => c.part === area).map((c) => c.stat);
  const statParam = params.get("stat");
  const stat = statParam && ownStats.includes(statParam) ? statParam : ownStats.includes(lens) ? lens : (ownStats[0] ?? null);

  const lensInfo = STAT_INFO[lens];
  const { tint, values } = useMemo(() => {
    const values: Partial<Record<CarArea, string>> = {};
    if (lens === "livery" || lens === "condition") {
      const tint: Partial<Record<CarArea, string>> = {};
      for (const part of GAME_PARTS) {
        const fit = fitOf(data, teamId, car, part);
        const design = designOn(data, teamId, car, part);
        if (fit?.condition != null) tint[part] = conditionColor(fit.condition);
        values[part] = lens === "condition" ? (fit?.condition == null ? "not stored" : `${fmtNumber(fit.condition * 100)} %`) : design ? `Design ${design.number}` : "not stored";
      }
      return { tint: lens === "condition" ? tint : null, values };
    }
    const tint: Partial<Record<CarArea, string>> = {};
    for (const part of GAME_PARTS) values[part] = "no such value";
    for (const c of cells.filter((x) => x.stat === lens)) {
      const at = c.standing?.at ?? 0.5;
      tint[c.part] = canRank(c.info) ? rampColor(at) : plainColor(at);
      values[c.part] = `${fmtStat(c.info, c.design, c.stat).text}${canRank(c.info) && c.standing ? `, ${rankText(c.standing)}` : ""}`;
    }
    return { tint, values };
  }, [lens, cells, data, teamId, car]);

  // The panel follows the colour: a part that has the value, the best placed one unless the open part has it.
  const colourBy = (next: string) => {
    const having = cells.filter((c) => c.stat === next).sort((a, b) => (a.standing?.rank ?? 99) - (b.standing?.rank ?? 99));
    const part = having.find((c) => c.part === area)?.part ?? having[0]?.part;
    set({ lens: next === "livery" ? null : next, ...(part ? { part, stat: next } : {}) });
  };
  // A second press lets the part go.
  const select = useCallback((id: CarArea) => set({ part: id === area ? null : id, stat: null }), [set, area]);

  // On a narrow screen the row of parts is longer than the screen: the chosen one is brought into it.
  const row = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const [box, on] = [row.current, row.current?.querySelector<HTMLElement>("[aria-pressed=true]")];
    if (box && on && box.scrollWidth > box.clientWidth) box.scrollTo({ left: on.offsetLeft - (box.clientWidth - on.offsetWidth) / 2 });
  }, [area]);
  const picture = useMemo<CarLightData>(
    () => ({ color: team.color, view, on: area, tinted: tint != null, tags: AREAS.map((id) => ({ area: id, name: areaInfo(id).short, value: values[id] ?? "nothing stored", color: tint?.[id] })) }),
    [team.color, view, area, tint, values],
  );

  return (
    <div className="car-page">
      <Stage
        {...head}
        color={team.color}
        tall
        art={<CarLight data={picture} onPick={select} label={`Car ${car} of ${team.name}${area ? `, ${areaInfo(area).label.toLowerCase()} picked` : ""}. The buttons under the picture hold its parts and their values.`} />}
        reads={<LensLegend lens={lens} info={lensInfo} />}
      >
        <div className="car-choice no-print">
          <select aria-label="Constructor" className="field display" value={teamId} onChange={(e) => set({ team: e.target.value, vs: Number(e.target.value) === vs ? null : vs })}>
            {teams.map((t) => (
              <option key={t.id} value={t.id}>
                {t.name}
                {t.id === ownTeam ? " (yours)" : ""}
              </option>
            ))}
          </select>
          <Segmented label="Car" value={String(car)} options={[{ id: "1", label: "Car 1" }, { id: "2", label: "Car 2" }]} onChange={(v) => set({ car: v })} />
          <Segmented label="View of the car" value={view} options={VIEWS} onChange={(v) => set({ view: v === "bodywork" ? null : v })} />
          <label className="flex items-center gap-2 text-xs text-fg-2">
            Colour
            <select className="field field-sm w-44" value={lens} onChange={(e) => colourBy(e.target.value)}>
              <option value="livery">the livery</option>
              <option value="condition">condition of the parts</option>
              <optgroup label="Rank in the field">
                {statsHere.map((s) => (
                  <option key={s} value={s}>
                    {STAT_INFO[s]?.label ?? s}
                  </option>
                ))}
              </optgroup>
            </select>
          </label>
        </div>
      </Stage>
      <div ref={row} className="car-picks" role="group" aria-label="Part of the car" data-scroll>
        {AREAS.map((id) => (
          <button key={id} type="button" aria-pressed={id === area} onClick={() => select(id)}>
            <PartIcon id={id} size={20} />
            <span className="car-pick-name">{areaInfo(id).short}</span>
            <span className="num car-pick-value" style={tint?.[id] ? { boxShadow: `inset 0 -3px 0 ${tint[id]}` } : undefined}>{values[id] ?? "Not stored"}</span>
          </button>
        ))}
      </div>
      <div className="car-desk">
        {area ? (
          <Inspector
            data={data} area={area} stat={stat} team={team} teams={byId} car={car} vs={vs} asOf={asOf} onStat={(s) => set({ stat: s })} onClose={() => set({ part: null, stat: null })}
            against={
              <label className="flex items-center gap-2 text-xs text-fg-3">
                against
                <select className="field field-sm w-40" value={vs ?? ""} onChange={(e) => set({ vs: e.target.value || null })}>
                  <option value="">the field</option>
                  {teams
                    .filter((t) => t.id !== teamId)
                    .map((t) => (
                      <option key={t.id} value={t.id}>
                        {t.name}
                      </option>
                    ))}
                </select>
              </label>
            }
          />
        ) : (
          <WholeCar data={data} cells={cells} team={team} car={car} onSelect={select} />
        )}
        {isPart(area) && stat && <Meaning info={statInfo(area, stat)} />}
      </div>

      <div className="space-y-10">
        <Profile cells={cells} area={area} stat={stat} team={team} car={car} onPick={(part, s) => set({ part, stat: s })} />

        <div className="grid grid-cols-[minmax(0,1fr)] items-start gap-8 xl:grid-cols-[minmax(0,3fr)_minmax(0,2fr)]">
          <Development data={data} area={area} stat={stat} team={team} other={vs == null ? null : byId.get(vs)!} asOf={asOf} year={season.year} />
          <Condition data={data} use={use} limits={limits} team={team} car={car} onPick={(c, part) => set({ car: c, part, stat: null })} />
        </div>

        <Panel title="What a save cannot tell about a car" source="More on the values and their sources in the documentation.">
          <dl className="grid gap-x-8 gap-y-3 pt-1 sm:grid-cols-2 xl:grid-cols-5">
            {NOT_STORED.map(([k, why]) => (
              <div key={k}>
                <dt className="text-[13px] font-semibold">{k}</dt>
                <dd className="mt-0.5 text-xs leading-5 text-fg-2">{why}</dd>
              </div>
            ))}
          </dl>
          <p className="mt-3 text-xs text-fg-3">
            <Link className="link" href="/docs/methodology#car">
              How the car figures are calculated
            </Link>{" "}
            and{" "}
            <Link className="link" href={`/paddock/development?season=${season.id}`}>
              design costs and expertise of every constructor
            </Link>
          </p>
        </Panel>
      </div>
    </div>
  );
}

function LensLegend({ lens, info }: { lens: string; info?: StatInfo }) {
  const same = "The same drawing for every constructor, to the 2022 to 2025 rules: the save holds no shapes.";
  if (lens === "livery") return <>Press a part to see its values. {same}</>;
  const ranked = lens === "condition" || (info && canRank(info));
  const steps = Array.from({ length: 9 }, (_, i) => (lens === "condition" ? conditionColor(i / 8) : ranked ? rampColor(i / 8) : plainColor(i / 8)));
  return (
    <>
      <span className="mb-1 flex items-center justify-end gap-2 text-fg-2 max-md:justify-start">
        <span>{lens === "condition" ? "Worn out" : ranked ? "Last of the field" : "Lowest of the field"}</span>
        <span aria-hidden className="flex h-2.5 w-28">
          {steps.map((c) => (
            <span key={c} className="flex-1" style={{ background: c }} />
          ))}
        </span>
        <span>{lens === "condition" ? "As new" : ranked ? "First" : "Highest"}</span>
      </span>
      {info && !ranked && `${DIRECTION_LABEL[info.direction]}. `}
      {same}
    </>
  );
}

function Inspector({ data, area, stat, team, teams, car, vs, asOf, against, onStat, onClose }: { data: CarData; area: CarArea; stat: string | null; team: Team; teams: Map<number, Team>; car: number; vs: number | null; asOf: string | null; against: ReactNode; onStat: (s: string) => void; onClose: () => void }) {
  const about = areaInfo(area);
  const part = isPart(area) ? area : null;
  const fit = part && fitOf(data, team.id, car, part);
  const design = part && designOn(data, team.id, car, part);
  const bought = part === "engine" || part === "ers" || part === "gearbox";
  const refs = design && !bought ? referenceDesigns(data, design) : null;
  const waiting = design && !bought ? notFitted(data, design) : [];
  const rival = part && vs != null ? designOn(data, vs, car, part) : null;
  const stats = design ? Object.keys(design.values).sort(byStatOrder) : [];
  const age = design?.completed && asOf && !bought ? Math.round((Date.parse(asOf) - Date.parse(design.completed)) / 86_400_000) : null;
  return (
    <aside className="inspector" aria-label={`${about.label}, details`}>
      <div className="flex items-start gap-3">
        <div className="min-w-0 flex-1">
          <h2 className="display car-title">{about.label}</h2>
          <p className="mt-2 max-w-[44rem] text-[13px] leading-5 text-fg-2">{about.does}</p>
        </div>
        <button type="button" className="icon-btn shrink-0" aria-label="Let go of the part" title="Let go of the part" onClick={onClose}>
          <X className="size-4" />
        </button>
      </div>

      {design ? (
        <>
          <dl className="car-facts">
            <Fact label={bought ? "Supplier design" : "Design"} value={`No. ${design.number}`} note={design.completed && !bought ? `finished ${fmtDate(design.completed)}` : undefined} />
            <Fact label="Condition" value={fit?.condition == null ? "—" : `${fmtNumber(fit.condition * 100)} %`} note={fit?.fault ? `${fit.fault} fault` : "no fault stored"} warn={!!fit?.fault} />
            <Fact label={bought ? "Season" : "Finished"} value={bought ? "Fixed" : age == null ? "—" : `${age} days ago`} note={bought ? "not developed" : waiting.length ? `${waiting.length} newer not on this car` : "newest design"} warn={waiting.length > 0} />
          </dl>
          <div className="flex flex-wrap items-center justify-between gap-2 border-b border-line-strong pb-2">
            <OriginTag origin="game" />
            <span className="flex flex-wrap items-center gap-x-4 gap-y-2">
              {against}
              <span className="flex items-center gap-1.5 text-[11px] text-fg-3">
                <OriginTag origin="calculated" /> change, rank
              </span>
            </span>
          </div>
          <ul className="stat-list">
            {stats.map((s) => {
              const info = statInfo(part!, s);
              const v = fmtStat(info, design, s);
              const field = fieldOf(data, car, part!, s);
              const standing = fieldStanding(field, team.id);
              const prev = refs?.previous ? designChange(design, refs.previous, s) : null;
              const change = vs != null ? (rival ? designChange(design, rival, s) : null) : prev;
              const on = s === stat;
              return (
                <li key={s}>
                  <button type="button" aria-pressed={on} onClick={() => onStat(s)} className={clsx("stat-row", on && "is-on")}>
                    <span className="text-left text-fg-2">{info.label}</span>
                    <span className="num text-right font-semibold">{v.text}</span>
                    <span className={clsx("num text-right text-xs", !change || !canRank(info) || Math.abs(change.change) < 0.005 ? "text-fg-3" : change.change > 0 ? "text-pos" : "text-neg")}>{change ? fmtSigned(change.change, change.scale === "raw" ? 0 : info.scale === "percent" ? 1 : digits(change.change)) : ""}</span>
                    <FieldStrip field={field} own={team.id} other={vs} teams={teams} />
                    <span className="num text-right text-xs">{standing && canRank(info) ? <span title={`${standing.rank} of ${standing.of}`}>{rankText(standing)}</span> : <span className="text-fg-3">n/r</span>}</span>
                  </button>
                </li>
              );
            })}
          </ul>
          <p className="pt-1.5 text-[11px] leading-4 text-fg-3">
            {vs != null ? `Change is the difference to ${teams.get(vs)!.name}.` : refs?.previous ? `Change is against design ${refs.previous.number}.` : bought ? "One specification for the whole season." : "The first design of the season, so there is no change."} The strip runs from the lowest to the highest car {car} of the field. n/r: not ranked.
            {design && fmtStat(statInfo(part!, stats[0] ?? ""), design, stats[0] ?? "").raw && " This career holds only the raw values, on a scale from 0 to 1,000."}
          </p>
        </>
      ) : (
        <div className="space-y-4 pt-4">
          <Layer origin="unmeasured">{part ? "The save holds no design for this part on this car." : about.note}</Layer>
          {!part && area === "tyres" && (
            <Layer origin="real">
              Grip follows load, but not in proportion: a tyre with twice the load gives less than twice the force. That is why a car with more downforce still needs tyres in the right temperature window. Tyre preservation, stored for the front wing and the suspension, is the closest the save comes.
            </Layer>
          )}
          {!part && area === "cockpit" && <Layer origin="real">The halo protects the head of the driver and has the same shape on every car, so no constructor gains anything from it.</Layer>}
        </div>
      )}
      {part && about.note && <p className="mt-3 border-t border-line pt-2 text-[11px] leading-4 text-fg-3">{about.note}</p>}
    </aside>
  );
}

/** Nothing is picked: every part of the car in one list, with its condition and its best placed value. */
function WholeCar({ data, cells, team, car, onSelect }: { data: CarData; cells: { part: GamePart; info: StatInfo; standing: FieldStanding | null }[]; team: Team; car: number; onSelect: (id: CarArea) => void }) {
  return (
    <aside className="inspector is-whole" aria-label="The whole car, details">
      <h2 className="display car-title">Car {car} of {team.name}</h2>
      <p className="mt-2 text-[13px] leading-5 text-fg-2">Every part with its best placed value in the field. Press one to open it; a second press lets it go.</p>
      <ul className="whole-list">
        {GAME_PARTS.map((p) => {
          const fit = fitOf(data, team.id, car, p);
          const design = designOn(data, team.id, car, p);
          const best = cells.filter((c) => c.part === p && c.standing && canRank(c.info)).sort((a, b) => a.standing!.rank - b.standing!.rank)[0];
          return (
            <li key={p}>
              <button type="button" className="whole-row" onClick={() => onSelect(p)}>
                <PartIcon id={p} />
                <span className="min-w-0 text-left">
                  <span className="block font-semibold">{PART_INFO[p].short}</span>
                  <span className="block truncate text-[11px] text-fg-3">{best ? `${rankText(best.standing!)} for ${lower(best.info.label)}` : design ? "No value to rank" : "No design stored"}</span>
                </span>
                <span className={clsx("num text-right", fit?.fault ? "text-warn" : "")}>{fit?.condition == null ? "—" : `${fmtNumber(fit.condition * 100)} %`}</span>
              </button>
            </li>
          );
        })}
      </ul>
      <p className="pt-1.5 text-[11px] leading-4 text-fg-3">Condition on the right. The line under a part names its best placed value in the field, calculated from the stored values.</p>
    </aside>
  );
}

function Fact({ label, value, note, warn }: { label: string; value: string; note?: string; warn?: boolean }) {
  return (
    <div className="min-w-0">
      <dt className="text-[12px] text-fg-2">{label}</dt>
      <dd className="car-fact">{value}</dd>
      {note && <dd className={clsx("text-[11px] leading-4", warn ? "text-warn" : "text-fg-3")}>{note}</dd>}
    </div>
  );
}

/** The second layer: what the chosen value means on a real car and where its meaning ends. */
function Meaning({ info }: { info: StatInfo }) {
  return (
    <section className="meaning" aria-live="polite">
      <header className="flex flex-wrap items-baseline justify-between gap-x-4 gap-y-1">
        <h3 className="display text-[20px] font-bold leading-6">{info.label}</h3>
        <p className="text-xs text-fg-3">
          {DIRECTION_LABEL[info.direction]}
          {info.feeds.length > 0 && `. In the game it feeds ${info.feeds.join(" and ").toLowerCase()}; how strongly is not published`}.
        </p>
      </header>
      <div className="meaning-grid">
        <Layer origin="real">
          {info.real}
          {info.law && (
            <span className="mt-3 block">
              <span className="display block text-[22px] leading-7 text-fg">
                {info.law.formula.split("_").map((x, i) => (i ? <sub key={i}>{x}</sub> : x))}
              </span>
              <span className="block text-xs">{info.law.where}</span>
            </span>
          )}
        </Layer>
        <Layer origin="unmeasured">{info.unknowable}</Layer>
        <Layer origin="no-conversion">{info.law ? info.law.missing : info.scale === "percent" ? "The percentage is a position on the game's own scale. No source links it to a physical unit." : "The unit is not confirmed by any source, so the figure stands without one."}</Layer>
      </div>
    </section>
  );
}

/** Rank of every value on the car. One row per value, one column per part. */
function Profile({ cells, area, stat, team, car, onPick }: { cells: { part: GamePart; stat: string; info: StatInfo; design: CarDesign; standing: FieldStanding | null }[]; area: CarArea | null; stat: string | null; team: Team; car: number; onPick: (part: GamePart, stat: string) => void }) {
  const ranked = cells.filter((c) => c.standing && canRank(c.info));
  if (!ranked.length) return <EmptyState title="No values to rank">A rank needs the same value from at least three constructors.</EmptyState>;
  const stats = [...new Set(ranked.map((c) => c.stat))].sort(byStatOrder);
  const parts = GAME_PARTS.filter((p) => ranked.some((c) => c.part === p));
  const of = Math.max(...ranked.map((c) => c.standing!.of));
  const byRank = [...ranked].sort((a, b) => a.standing!.rank - b.standing!.rank || (b.standing!.at ?? 0) - (a.standing!.at ?? 0));
  const name = (c: (typeof ranked)[number]) => `${PART_INFO[c.part].short.toLowerCase()} ${lower(c.info.label)} (${rankText(c.standing!)})`;
  return (
    <Panel
      level="primary"
      title={`Where car ${car} of ${team.name} stands`}
      subtitle={`Rank of each stored value among ${of} constructors`}
      flush
      source="Calculated from the designs on car 1 or car 2 of every constructor. The ranks are not added up: how much a part or value counts is not published."
    >
      <p className="px-3 pb-2 text-[13px] leading-5 text-fg-2">
        Strongest: <b className="font-semibold text-fg">{byRank.slice(0, 3).map(name).join(", ")}</b>. Weakest: <b className="font-semibold text-fg">{byRank.slice(-3).reverse().map(name).join(", ")}</b>.
      </p>
      <div data-scroll className="cq relative overflow-x-auto" tabIndex={0} role="region" aria-label="Ranks by part and value">
        <table className="table-data profile pin-first">
          <thead>
            <tr>
              <th scope="col">Value</th>
              {parts.map((p) => (
                <th key={p} scope="col" className="text-center!" title={PART_INFO[p].short}>
                  <span className="inline-flex items-center gap-1.5">
                    <PartIcon id={p} size={14} />
                    <span className="part-name">{PART_INFO[p].short}</span>
                  </span>
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            {stats.map((s) => (
              <tr key={s}>
                <th scope="row">{STAT_INFO[s]?.label ?? s}</th>
                {parts.map((p) => {
                  const c = ranked.find((x) => x.part === p && x.stat === s);
                  if (!c) return <td key={p} />;
                  const on = p === area && s === stat;
                  return (
                    <td key={p} className="p-0.5!">
                      <button
                        type="button"
                        aria-pressed={on}
                        onClick={() => onPick(p, s)}
                        title={`${PART_INFO[p].short}, ${c.info.label}: ${fmtStat(c.info, c.design, s).text}`}
                        className={clsx("rank-cell num", on && "is-on")}
                        style={{ background: c.standing!.at == null ? undefined : `color-mix(in oklab, ${rampColor(c.standing!.at)} 62%, var(--color-panel))` }}
                      >
                        {c.standing!.tied && <span className="sr-only">joint </span>}
                        {c.standing!.rank}
                      </button>
                    </td>
                  );
                })}
              </tr>
            ))}
          </tbody>
        </table>
        <ul className="part-key" aria-hidden>
          {parts.map((p) => (
            <li key={p} className="flex items-center gap-1.5">
              <PartIcon id={p} size={14} /> {PART_INFO[p].short}
            </li>
          ))}
        </ul>
      </div>
    </Panel>
  );
}

function Development({ data, area, stat, team, other, asOf, year }: { data: CarData; area: CarArea | null; stat: string | null; team: Team; other: Team | null; asOf: string | null; year: number }) {
  const part = isPart(area) ? area : null;
  const info = part && stat ? statInfo(part, stat) : null;
  const bought = part === "engine" || part === "ers" || part === "gearbox";
  const series = useMemo(() => (part && stat && !bought ? developmentByDay(data, part, stat, team.id, other?.id ?? null, asOf) : null), [data, part, stat, bought, team.id, other?.id, asOf]);
  const colors = useMemo(() => resolveSeriesColors([team, ...(other ? [other] : [])].map((t) => ({ color: t.color, team: t.id })), SERIES_COLORS).colors, [team, other]);
  const shown = info?.scale === "percent" && data.designs.some((d) => d.part === part && d.shown[stat!] != null);
  const format = useCallback((v: number) => (shown ? `${fmtNumber(v, 1)} %` : fmtNumber(v, digits(v))), [shown]);
  const own = useMemo(() => ({ id: team.id, name: team.name, color: colors[0] }), [team, colors]);
  const rival = useMemo(() => (other ? { id: other.id, name: other.name, color: colors[1] } : null), [other, colors]);
  const title = info && part ? `${PART_INFO[part].short}, ${lower(info.label)}, ${year}` : "Development";
  return (
    <Panel title={info ? `Development: ${title}` : "Development"} source="Each step is a finished design. A finished design is not always on the car; the inspector shows the one that is.">
      {series && series.days.length > 1 ? (
        <DevelopmentChart series={series} own={own} other={rival} title={title} unit={shown ? "Game value in percent" : "Game value on its own scale"} format={format} />
      ) : (
        <p className="py-6 text-[13px] text-fg-2">{bought ? "The power unit and gearbox are bought for the whole season. The save holds one specification, so there is no development to draw." : "Select a part with stored values to see its development over the season."}</p>
      )}
    </Panel>
  );
}

function Condition({ data, use, limits, team, car, onPick }: { data: CarData; use: PowerUnitUse[]; limits: Limits; team: Team; car: number; onPick: (car: number, part: GamePart) => void }) {
  const units: { key: keyof Limits; label: string }[] = [
    { key: "engines", label: "Engines" },
    { key: "ers", label: "Energy recovery" },
    { key: "gearboxes", label: "Gearboxes" },
  ];
  return (
    <div className="space-y-8">
      <Panel title="Condition of both cars" subtitle={team.name} flush source="Stored for the parts on each car on the date of the save.">
        <table className="table-data">
          <thead>
            <tr>
              <th scope="col">Part</th>
              <th scope="col">Car 1</th>
              <th scope="col">Car 2</th>
            </tr>
          </thead>
          <tbody>
            {GAME_PARTS.map((p) => (
              <tr key={p}>
                <th scope="row">
                  <span className="flex items-center gap-2">
                    <PartIcon id={p} className="text-fg-3" /> {PART_INFO[p].short}
                  </span>
                </th>
                {[1, 2].map((c) => {
                  const fit = fitOf(data, team.id, c, p);
                  const v = fit?.condition;
                  return (
                    <td key={c}>
                      {v == null ? (
                        <span className="text-fg-3">—</span>
                      ) : (
                        <button type="button" onClick={() => onPick(c, p)} aria-label={`Car ${c}, ${PART_INFO[p].short}: ${Math.round(v * 100)} %${fit?.fault ? `, ${fit.fault} fault` : ""}`} className="flex w-full items-center gap-2 hover:text-accent">
                          <span aria-hidden className="relative h-2 min-w-10 flex-1 bg-elevated">
                            <span className="absolute inset-y-0 left-0" style={{ width: `${v * 100}%`, background: rampColor(v) }} />
                          </span>
                          <span className={clsx("num w-9 text-right text-xs", fit?.fault ? "text-warn" : c === car ? "font-semibold" : "text-fg-2")}>{Math.round(v * 100)} %</span>
                        </button>
                      )}
                    </td>
                  );
                })}
              </tr>
            ))}
          </tbody>
        </table>
      </Panel>
      {use.some((u) => u.teamId === team.id) && (
        <Panel title="Power unit allocation" subtitle="Used this season, of the number the rules of the career allow" source="Counts are stored per race weekend. What is left is calculated.">
          <div className="grid grid-cols-2 gap-6 pt-1">
            {[1, 2].map((c) => {
              const u = use.find((x) => x.teamId === team.id && x.car === c);
              return (
                <div key={c}>
                  <p className="mb-1.5 flex items-center gap-2 text-xs font-semibold">
                    <TeamSwatch color={team.color} /> Car {c}
                  </p>
                  <dl className="space-y-1.5 text-[13px]">
                    {units.map((x) => {
                      const used = u?.[x.key];
                      const limit = limits[x.key];
                      const left = used == null ? null : allocationLeft(used, limit);
                      return (
                        <div key={x.key} className="grid grid-cols-[minmax(0,1fr)_auto] items-center gap-x-2">
                          <dt className="truncate text-xs text-fg-2">{x.label}</dt>
                          <dd className="num text-xs">
                            {used == null ? "—" : `${used}${limit == null ? "" : ` of ${limit}`}`}
                            {left != null && <span className={clsx("ml-1.5", left < 0 ? "text-neg" : "text-fg-3")}>{left < 0 ? `${-left} over` : `${left} left`}</span>}
                          </dd>
                          {used != null && limit != null && (
                            <dd aria-hidden className="col-span-2 flex gap-0.5">
                              {Array.from({ length: Math.max(limit, used) }, (_, i) => (
                                <span key={i} className={clsx("h-1.5 flex-1", i >= limit ? "bg-neg" : i < used ? "bg-fg-2" : "bg-elevated")} />
                              ))}
                            </dd>
                          )}
                        </div>
                      );
                    })}
                  </dl>
                </div>
              );
            })}
          </div>
        </Panel>
      )}
    </div>
  );
}
