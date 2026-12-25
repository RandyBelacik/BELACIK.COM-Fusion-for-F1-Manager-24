"use client";

import clsx from "clsx";
import { X } from "lucide-react";
import Link from "next/link";
import { usePathname, useSearchParams } from "next/navigation";
import { useCallback, useMemo, useRef, useState, type CSSProperties, type ReactNode } from "react";
import { DevelopmentChart } from "@/components/car/development-chart";
import { FieldStrip } from "@/components/car/field-strip";
import { GAME_PARTS, OTHER_AREAS, type CarArea, type CarView, type GamePart } from "@/components/car/car-drawing";
import { PartIcon } from "@/components/car/part-icon";
import { conditionColor, plainColor, rampColor } from "@/components/car/scale";
import { Layer, OriginTag } from "@/components/car/tags";
import { SERIES_COLORS } from "@/components/charts/palette";
import { CarLight, type CarBand, type CarLightData } from "@/components/stage/car-light";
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
import { areaInfo, byStatOrder, canRank, DIRECTION_LABEL, NOT_STORED, PART_INFO, STAT_INFO, STAT_ORDER, statInfo, type StatInfo } from "@/lib/car-knowledge";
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

type Cell = { part: GamePart; stat: string; info: StatInfo; design: CarDesign; standing: FieldStanding | null };
type Ranked = Cell & { standing: FieldStanding };
type Near = { area?: CarArea; stat?: string } | null;
/** Best placed first; of two equal ranks the one with fewer beside it. */
const byRank = (a: Ranked, b: Ranked) => a.standing.rank - b.standing.rank || Number(a.standing.tied) - Number(b.standing.tied) || (b.standing.at ?? 0) - (a.standing.at ?? 0);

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
  /** The part that was picked. Without one the picture shows the whole car and the desk its best placed part. */
  const picked = pick<CarArea | null>("part", [...AREAS, null], (r) => (r === "none" ? null : (r as CarArea)), null);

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
    const out: Cell[] = [];
    for (const part of GAME_PARTS) {
      const design = designOn(data, teamId, car, part);
      if (!design) continue;
      for (const stat of Object.keys(design.values).sort(byStatOrder)) out.push({ part, stat, info: statInfo(part, stat), design, standing: fieldStanding(fieldOf(data, car, part, stat), teamId) });
    }
    return out;
  }, [data, teamId, car]);
  const ranked = useMemo(() => cells.filter((c): c is Ranked => !!c.standing && canRank(c.info)).sort(byRank), [cells]);
  /** What the colours of the car stand for. Where nothing can be ranked it keeps its livery. */
  const lens = pick("lens", ["ranks", "livery", "condition", ...STAT_ORDER], String, "ranks");
  const best = ranked.length > 0 ? ranked[0] : cells[0];
  const area: CarArea = picked ?? best?.part ?? "front_wing";
  const statsHere = [...new Set(cells.map((c) => c.stat))].sort(byStatOrder);
  const ownStats = cells.filter((c) => c.part === area).map((c) => c.stat);
  const statParam = params.get("stat");
  const stat = [statParam, lens, ranked.find((c) => c.part === area)?.stat].find((x) => x != null && ownStats.includes(x)) ?? ownStats[0] ?? null;
  /** What is pointed at on the page lights in the picture, and the other way round. */
  const [near, setNear] = useState<Near>(null);
  const [under, setUnder] = useState<CarArea | null>(null);

  const lensInfo = STAT_INFO[lens];
  const { tint, bands, values } = useMemo(() => {
    const values: Partial<Record<CarArea, string>> = {};
    const tint: Partial<Record<CarArea, string>> = {};
    const bands: Partial<Record<CarArea, CarBand[]>> = {};
    if (lens === "ranks" && ranked.length) {
      for (const part of GAME_PARTS) {
        const own = ranked.filter((c) => c.part === part);
        if (!own.length) continue;
        const [top, low] = [own[0].standing, own[own.length - 1].standing];
        values[part] = top.rank === low.rank ? `${own.length > 1 ? "all " : ""}P${top.rank}` : `P${top.rank} to P${low.rank}`;
        bands[part] = [...own].sort((a, b) => byStatOrder(a.stat, b.stat)).map((c) => ({ stat: c.stat, color: rampColor(c.standing.at ?? 0.5), heat: c.standing.at ?? 0.5 }));
      }
      return { tint: null, bands, values };
    }
    if (lens === "livery" || lens === "condition" || lens === "ranks") {
      for (const part of GAME_PARTS) {
        const fit = fitOf(data, teamId, car, part);
        const design = designOn(data, teamId, car, part);
        if (fit?.condition != null) tint[part] = conditionColor(fit.condition);
        values[part] = lens === "condition" ? (fit?.condition == null ? "not stored" : `${fmtNumber(fit.condition * 100)} %`) : design ? `Design ${design.number}` : "not stored";
      }
      return { tint: lens === "condition" ? tint : null, bands: null, values };
    }
    for (const part of GAME_PARTS) values[part] = "no such value";
    for (const c of cells.filter((x) => x.stat === lens)) {
      const at = c.standing?.at ?? 0.5;
      tint[c.part] = canRank(c.info) ? rampColor(at) : plainColor(at);
      values[c.part] = `${fmtStat(c.info, c.design, c.stat).text}${canRank(c.info) && c.standing ? `, ${rankText(c.standing)}` : ""}`;
    }
    return { tint, bands: null, values };
  }, [lens, cells, ranked, data, teamId, car]);

  // The panel follows the colour: a part that has the value, the best placed one unless the open part has it.
  const colourBy = (next: string) => {
    const having = cells.filter((c) => c.stat === next).sort((a, b) => (a.standing?.rank ?? 99) - (b.standing?.rank ?? 99));
    const part = having.find((c) => c.part === area)?.part ?? having[0]?.part;
    set({ lens: next === "ranks" ? null : next, ...(part ? { part, stat: next } : {}) });
  };
  // A second press lets the part go.
  const select = useCallback((id: CarArea) => set({ part: id === picked ? null : id, stat: null }), [set, picked]);
  // What is opened from the ranks stands below them: it is brought into the picture when it is not there.
  const desk = useRef<HTMLDivElement>(null);
  const open = (part: CarArea, s: string | null) => {
    set({ part, stat: s });
    const top = desk.current!.getBoundingClientRect().top;
    if (top > window.innerHeight * 0.72) window.scrollBy({ top: top - window.innerHeight * 0.4, behavior: matchMedia("(prefers-reduced-motion: reduce)").matches || document.documentElement.dataset.motion === "off" ? "auto" : "smooth" });
  };
  const picture = useMemo<CarLightData>(
    () => ({ color: team.color, view, on: picked, near, middle: true, tinted: bands ? "ranks" : tint ? "value" : false, tags: AREAS.map((id) => ({ area: id, name: areaInfo(id).short, value: values[id] ?? "nothing stored", color: tint?.[id], bands: bands?.[id] })) }),
    [team.color, view, picked, near, tint, bands, values],
  );

  return (
    <div className="car-page">
      <Stage
        {...head}
        color={team.color}
        tall
        art={<CarLight data={picture} onPick={select} onPoint={setUnder} label={`Car ${car} of ${team.name}${picked ? `, ${areaInfo(picked).label.toLowerCase()} picked` : ""}. The buttons under the picture hold its parts and their values.`} />}
        reads={<LensLegend lens={bands || lens !== "ranks" ? lens : "livery"} info={lensInfo} />}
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
              <option value="ranks">rank of every value</option>
              <option value="livery">the livery</option>
              <option value="condition">condition of the parts</option>
              <optgroup label="Rank of one value">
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
      <Unrolled ranked={ranked} values={bands ? null : values} area={picked} stat={params.get("stat") ? stat : null} team={team} car={car} under={under} near={near} onPoint={setNear} onPick={open} onPart={(id) => (id === picked ? select(id) : open(id, null))} />
      <div ref={desk} className="car-desk">
        <Inspector
          data={data} area={area} stat={stat} team={team} teams={byId} car={car} vs={vs} asOf={asOf} onStat={(s) => set({ part: area, stat: s })} onClose={picked ? () => set({ part: null, stat: null }) : undefined}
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
        {isPart(area) && stat && <Meaning info={statInfo(area, stat)} />}
      </div>

      <div className="space-y-10">
        <Development data={data} area={area} stat={stat} team={team} other={vs == null ? null : byId.get(vs)!} asOf={asOf} year={season.year} />
        <Condition data={data} use={use} limits={limits} team={team} under={under} onPoint={setNear} onPick={(c, part) => set({ car: c, part, stat: null })} />

        <Panel title="What a save cannot tell about a car" source="More on the values and their sources in the documentation.">
          <dl className="grid gap-x-8 gap-y-3 pt-1 sm:grid-cols-2 xl:grid-cols-5">
            {NOT_STORED.map(([k, why]) => (
              <div key={k}>
                <dt className="text-[0.8125rem] font-semibold">{k}</dt>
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
  if (lens === "ranks") return <>Each band is one value of the part, by its rank among the constructors: pink is first, blue is last. The shape of the car is drawn by Fusion, not stored.</>;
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

function Inspector({ data, area, stat, team, teams, car, vs, asOf, against, onStat, onClose }: { data: CarData; area: CarArea; stat: string | null; team: Team; teams: Map<number, Team>; car: number; vs: number | null; asOf: string | null; against: ReactNode; onStat: (s: string) => void; /** Only what was picked can be let go. */ onClose?: () => void }) {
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
          <p className="mt-2 max-w-[44rem] text-[0.8125rem] leading-5 text-fg-2">{about.does}</p>
        </div>
        {onClose && (
          <button type="button" className="icon-btn shrink-0" aria-label="Let go of the part" title="Let go of the part" onClick={onClose}>
            <X className="size-4" />
          </button>
        )}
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
              <span className="flex items-center gap-1.5 text-[0.6875rem] text-fg-3">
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
          <p className="pt-1.5 text-[0.6875rem] leading-4 text-fg-3">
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
      {part && about.note && <p className="mt-3 border-t border-line pt-2 text-[0.6875rem] leading-4 text-fg-3">{about.note}</p>}
    </aside>
  );
}

function Fact({ label, value, note, warn }: { label: string; value: string; note?: string; warn?: boolean }) {
  return (
    <div className="min-w-0">
      <dt className="text-[0.75rem] text-fg-2">{label}</dt>
      <dd className="car-fact">{value}</dd>
      {note && <dd className={clsx("text-[0.6875rem] leading-4", warn ? "text-warn" : "text-fg-3")}>{note}</dd>}
    </div>
  );
}

/** The second layer: what the chosen value means on a real car and where its meaning ends. */
function Meaning({ info }: { info: StatInfo }) {
  return (
    <section className="meaning" aria-live="polite">
      <header className="flex flex-wrap items-baseline justify-between gap-x-4 gap-y-1">
        <h3 className="display text-[1.25rem] font-bold leading-6">{info.label}</h3>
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
              <span className="display block text-[1.375rem] leading-7 text-fg">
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

/** The car unrolled: under each part its values, the best placed first. The same ranks as the bands of the picture. */
function Unrolled({ ranked, values, area, stat, team, car, under, near, onPoint, onPick, onPart }: { ranked: Ranked[]; /** What the picture says of each part when its colours are not the ranks. */ values: Partial<Record<CarArea, string>> | null; area: CarArea | null; stat: string | null; team: Team; car: number; under: CarArea | null; near: Near; onPoint: (n: Near) => void; onPick: (part: GamePart, stat: string) => void; onPart: (id: CarArea) => void }) {
  if (!ranked.length)
    return (
      <section className="unroll">
        <EmptyState title="No values to rank">A rank needs the same value from at least three constructors.</EmptyState>
        <div className="unroll-rest">
          {AREAS.map((id) => (
            <button key={id} type="button" aria-pressed={id === area} onClick={() => onPart(id)}>
              <PartIcon id={id} /> {areaInfo(id).short}
            </button>
          ))}
        </div>
      </section>
    );
  const of = Math.max(...ranked.map((c) => c.standing.of));
  const ends = ranked.length > 1 ? [ranked[0], ranked[ranked.length - 1]] : [];
  const lit = (id: CarArea) => under === id || undefined;
  return (
    <section className="unroll" onPointerLeave={() => onPoint(null)}>
      <h2 className="sr-only">
        Where car {car} of {team.name} stands among {of} constructors
      </h2>
      {ends.length > 0 && (
        <div className="unroll-ends">
          {ends.map((c, i) => {
            const same = ranked.filter((x) => x.standing.rank === c.standing.rank).length;
            return (
            <button key={i} type="button" data-row onPointerEnter={() => onPoint({ area: c.part, stat: c.stat })} onFocus={() => onPoint({ area: c.part, stat: c.stat })} onBlur={() => onPoint(null)} onClick={() => onPick(c.part, c.stat)} style={{ "--rank": rampColor(c.standing.at ?? 0.5) } as CSSProperties}>
              <span className="unroll-big num">P{c.standing.rank}</span>
              <span className="min-w-0">
                <span className="unroll-end-name">
                  {PART_INFO[c.part].short}, {lower(c.info.label)}
                </span>
                <span className="unroll-end-note">
                  {i ? "Lowest" : "Best"} place of car {car} among {of} constructors
                  {same > 1 && `, one of ${same} values there`}
                </span>
              </span>
            </button>
            );
          })}
        </div>
      )}
      <div className="unroll-parts" onPointerLeave={() => onPoint(null)}>
        {GAME_PARTS.map((p) => {
          const own = ranked.filter((c) => c.part === p);
          return (
            <div key={p} className="unroll-part" data-lit={lit(p)}>
              <button type="button" className="unroll-head" aria-pressed={p === area} onPointerEnter={() => onPoint({ area: p })} onFocus={() => onPoint({ area: p })} onBlur={() => onPoint(null)} onClick={() => onPart(p)}>
                <PartIcon id={p} size={20} />
                <span>{PART_INFO[p].short}</span>
                {values && <small className="num">{values[p]}</small>}
              </button>
              <ul>
                {own.map((c) => (
                  <li key={c.stat}>
                    <button
                      type="button"
                      data-row
                      data-lit={(near?.stat === c.stat && near.area === p) || undefined}
                      aria-pressed={p === area && c.stat === stat}
                      onPointerEnter={() => onPoint({ area: p, stat: c.stat })}
                      onFocus={() => onPoint({ area: p, stat: c.stat })}
                      onBlur={() => onPoint(null)}
                      onClick={() => onPick(p, c.stat)}
                      style={{ "--rank": rampColor(c.standing.at ?? 0.5), "--at": c.standing.at ?? 0 } as CSSProperties}
                    >
                      <span className="unroll-rank num">
                        <span className="sr-only">{rankText(c.standing)}</span>
                        <span aria-hidden>{c.standing.rank}</span>
                      </span>
                      <span className="unroll-stat">
                        {c.info.short}
                        <span className="num">{fmtStat(c.info, c.design, c.stat).text}</span>
                      </span>
                    </button>
                  </li>
                ))}
                {!own.length && <li className="unroll-none">No value to rank</li>}
              </ul>
            </div>
          );
        })}
      </div>
      <p className="unroll-foot">
        <span>
          Calculated from the designs on car {car} of every constructor. The ranks are not added up: how much a part or value counts is not published. Nothing is stored for
        </span>
        {OTHER_AREAS.map((id) => (
          <button key={id} type="button" aria-pressed={id === area} onPointerEnter={() => onPoint({ area: id })} onClick={() => onPart(id)}>
            <PartIcon id={id} /> {areaInfo(id).short}
          </button>
        ))}
      </p>
    </section>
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
  // Without a second design there is nothing to draw, and what the part is says so already.
  if (!series || series.days.length < 2) return null;
  return (
    <Panel title={`Development: ${title}`} source="Each step is a finished design. A finished design is not always on the car; the part above shows the one that is.">
      <DevelopmentChart series={series} own={own} other={rival} title={title} unit={shown ? "Game value in percent" : "Game value on its own scale"} format={format} />
    </Panel>
  );
}

function Condition({ data, use, limits, team, under, onPoint, onPick }: { data: CarData; use: PowerUnitUse[]; limits: Limits; team: Team; under: CarArea | null; onPoint: (n: Near) => void; onPick: (car: number, part: GamePart) => void }) {
  const units: { key: keyof Limits; label: string }[] = [
    { key: "engines", label: "Engines" },
    { key: "ers", label: "Energy recovery" },
    { key: "gearboxes", label: "Gearboxes" },
  ];
  const worn = (x: { fits: ReturnType<typeof fitOf>[] }) => Math.min(...x.fits.map((f) => f?.condition ?? Infinity));
  const rows = GAME_PARTS.map((part) => ({ part, fits: [1, 2].map((c) => fitOf(data, team.id, c, part)) })).sort((a, b) => worn(a) - worn(b) || 0);
  return (
    <div className="car-pair">
      <Panel title="Condition of both cars" subtitle={`${team.name}, the most worn part first`} flush source="Stored for the parts on each car on the date of the save.">
        <table className="wear" onPointerLeave={() => onPoint(null)}>
          <thead>
            <tr>
              <th scope="col">Car 1</th>
              <th scope="col">Part</th>
              <th scope="col">Car 2</th>
            </tr>
          </thead>
          <tbody>
            {rows.map(({ part: p, fits }) => {
              const cell = (c: number) => {
                const fit = fits[c - 1];
                const v = fit?.condition;
                if (v == null) return <td className="wear-none">—</td>;
                return (
                  <td>
                    <button type="button" onClick={() => onPick(c, p)} onFocus={() => onPoint({ area: p })} onBlur={() => onPoint(null)} aria-label={`Car ${c}, ${PART_INFO[p].short}: ${Math.round(v * 100)} %${fit?.fault ? `, ${fit.fault} fault` : ""}`} style={{ "--at": v, "--rank": conditionColor(v) } as CSSProperties}>
                      <span className="num">{Math.round(v * 100)} %</span>
                      {fit?.fault && <small>{fit.fault} fault</small>}
                    </button>
                  </td>
                );
              };
              return (
                <tr key={p} data-lit={under === p || undefined} onPointerEnter={() => onPoint({ area: p })}>
                  {cell(1)}
                  <th scope="row">
                    <PartIcon id={p} />
                    {PART_INFO[p].short}
                  </th>
                  {cell(2)}
                </tr>
              );
            })}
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
                  <dl className="space-y-1.5 text-[0.8125rem]">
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
