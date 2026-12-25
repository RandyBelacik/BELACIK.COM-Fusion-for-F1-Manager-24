import { circuitOf, results } from "../facts";
import { CAREER, DESIGNS, designsFor, posterOf } from "../poster";
import { brief, keyOf, name, raced, raceName, reach, SPANS, until, yearOf } from "./base";
import type { ScreenDef } from "./types";

/** The career, a season, a race, a driver or a constructor as one picture to keep. */
export const POSTER: ScreenDef = {
  id: "poster", words: ["poster", "portrait"], label: "Poster", about: "The entire career, a season, a race, a driver or a constructor as one picture, in twenty-six designs, to print, save and share", group: "Championship", season: true, size: "tall", takes: { kinds: ["driver", "team", "race"], max: 1 },
  words2: { ...SPANS, ...Object.fromEntries(DESIGNS.map((d): [string, [string, string]] => [d.id, ["design", d.id]])) }, views: [["poster", "Poster"]],
  has: (c) => results(c).some((r) => r.session === "race"),
  build(c, x) {
    const r = reach(c, x, "all");
    const one = x.nodes[0];
    const of = one ?? (r.all ? CAREER : x.season);
    const p = posterOf(c, of, x.until);
    if (!p) return null;
    const who = (["driver", "team"] as const).flatMap((kind) => [...raced(c, kind)].sort((a, b) => name(c, a).localeCompare(name(c, b))).map((i): [string, string, string] => [keyOf(c, i), name(c, i), kind === "driver" ? "Drivers" : "Constructors"]));
    // The newest race first, as everywhere.
    const races = [...new Map(until(results(c), x.until).filter((q) => q.session === "race").map((q) => [q.raceId, q.seasonId]))].reverse().map(([i, s]): [string, string, string] => [keyOf(c, i), `${raceName(c, i).replace(/ Grand Prix$/, "")} ${yearOf(c, s)}`, `Races of ${yearOf(c, s)}`]);
    const picked = one != null ? keyOf(c, one) : "";
    const design = x.opt("design");
    return {
      title: p.kind === "career" ? "The entire career as a poster" : p.kind === "season" ? `Season ${yearOf(c, of)} as a poster` : p.kind === "race" ? `${name(c, of)} as a poster` : `${p.title} as a poster`, sub: p.sub, href: `/poster${one != null ? `?of=${encodeURIComponent(picked)}` : `?${r.query}`}`,
      nodes: p.kind === "race" ? [of, circuitOf(c, of), ...p.rays.slice(0, 3).map((q) => q.who)].filter((i) => i >= 0) : [...(of >= 0 ? [of] : []), ...p.courses.slice(0, 3).map((l) => l.node)],
      refs: results(c).filter((q) => p.kind === "career" || (p.kind === "season" ? q.seasonId : p.kind === "race" ? q.raceId : p.kind === "team" ? q.teamId : q.driverId) === of).map((q) => q.ref),
      controls: [{ id: "node", label: "Of", value: picked, options: [["", r.all ? "The entire career" : `The season ${brief(c, x.season)}`], ...who, ...races] }, ...(one == null ? r.controls : [])],
      views: [{ id: "poster", label: "Poster", blocks: [{ is: "poster", node: of, until: x.until, ...(designsFor(p.kind).some((d) => d.id === design) ? { design } : {}) }] }],
    };
  },
};
