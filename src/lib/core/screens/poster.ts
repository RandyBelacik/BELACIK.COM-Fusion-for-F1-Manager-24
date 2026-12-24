import { results } from "../facts";
import { CAREER, posterOf } from "../poster";
import { keyOf, name, raced, reach, SPANS, yearOf } from "./base";
import type { ScreenDef } from "./types";

/** The career, a season, a driver or a constructor as one picture to keep. */
export const POSTER: ScreenDef = {
  id: "poster", words: ["poster", "portrait"], label: "Poster", about: "The entire career, a season, a driver or a constructor drawn from its races, to save and share", group: "Championship", season: true, size: "tall", takes: { kinds: ["driver", "team"], max: 1 },
  words2: SPANS, views: [["poster", "Poster"]],
  has: (c) => results(c).some((r) => r.session === "race"),
  build(c, x) {
    const r = reach(c, x, "all");
    const one = x.nodes[0];
    const of = one ?? (r.all ? CAREER : x.season);
    const p = posterOf(c, of, x.until);
    if (!p) return null;
    const who = (["driver", "team"] as const).flatMap((kind) => [...raced(c, kind)].sort((a, b) => name(c, a).localeCompare(name(c, b))).map((i): [string, string] => [keyOf(c, i), name(c, i)]));
    const picked = one != null ? keyOf(c, one) : "";
    return {
      title: p.kind === "career" ? "The entire career as a poster" : p.kind === "season" ? `Season ${yearOf(c, of)} as a poster` : `${p.title} as a poster`, sub: p.sub, href: `/poster${one != null ? `?of=${encodeURIComponent(picked)}` : `?${r.query}`}`,
      nodes: [...(of >= 0 ? [of] : []), ...p.courses.slice(0, 3).map((l) => l.node)], refs: results(c).filter((q) => p.kind === "career" || (p.kind === "season" ? q.seasonId : p.kind === "team" ? q.teamId : q.driverId) === of).map((q) => q.ref),
      controls: [{ id: "node", label: "Of", value: picked, options: [["", "All drivers"], ...who] }, ...(one == null ? r.controls : [])],
      views: [{ id: "poster", label: "Poster", blocks: [{ is: "poster", node: of, until: x.until }] }],
    };
  },
};
