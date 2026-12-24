import { outlineOf } from "../tracks";
import { results, standings } from "./facts";
import { col, fmtCell, recordDay, type Core, type RecordRef } from "./model";
import type { Cell, Format, RecordSet } from "./types";

/** Drawings and tables at the top of a file. Each states values that the records below hold; nothing is estimated. */
export type Point = { label: string; v: number | null; node?: number; ref?: RecordRef };
export type Block =
  | { is: "numbers"; items: [label: string, value: string][] }
  | { is: "line"; title: string; f: Format; points: Point[]; /** Places: the best is at the top. */ places?: boolean }
  | { is: "bars"; title: string; note?: string; items: { label: string; v: number; max: number; /** Stored ceiling. */ to?: number; text: string; node?: number }[] }
  | { is: "table"; title: string; rows: { at: string; node: number; sub?: string; text: string; ref?: RecordRef }[]; more?: string }
  | { is: "outline"; path: string; /** From f1-circuits-svg instead of f1-circuits. */ cc?: true };

const rowsOf = (c: Core, i: number, id: string) => {
  const si = c.sets.findIndex((s) => s.id === id);
  return si < 0 ? null : { s: c.sets[si], rows: c.touching[i].filter((r) => r[0] === si).map((ref) => ({ ref, row: c.sets[si].rows[ref[1]] })) };
};
const pick = (s: RecordSet, row: Cell[], k: string) => row[col(s, k)];
const pts = (v: number) => fmtCell(Math.round(v * 10) / 10, "points");
const year = (c: Core, s: number) => c.nodes[s].a?.[0] ?? c.nodes[s].n;

function racing(c: Core, i: number, key: "driverId" | "teamId"): Block[] {
  const own = results(c).filter((r) => r[key] === i);
  const races = own.filter((r) => r.session === "race" && r.status !== "dns");
  if (!races.length) return [];
  const out: Block[] = [{
    is: "numbers",
    items: [[key === "driverId" ? "starts" : "races", fmtCell(new Set(races.map((r) => r.raceId)).size, "int")], ["wins", String(races.filter((r) => r.finishPosition === 1).length)], ["podiums", String(races.filter((r) => (r.finishPosition ?? 99) <= 3).length)], ["points", pts(own.reduce((a, r) => a + r.points, 0))]],
  }];
  if (key === "driverId" && races.length > 1) out.push({ is: "line", title: "Finishing place, race by race", f: "int", places: true, points: races.map((r) => ({ label: c.nodes[r.raceId].n, v: r.finishPosition, node: r.raceId, ref: r.ref })) });
  const seasons = [...new Set(own.map((r) => r.seasonId))].filter((s) => s >= 0);
  const table = seasons.map((s) => { const t = standings(c, s, key === "driverId" ? "driver" : "team"); return { s, top: t[0]?.points ?? 0, row: t.find((x) => x.key === i)! }; });
  out.push({ is: "bars", title: "Championship by season", note: "Bar: share of the points of the first.", items: table.map(({ s, top, row }) => ({ label: `${year(c, s)}, P${row.position}`, v: row.points, max: Math.max(1, top), text: `${pts(row.points)} pts`, node: s })) });
  return out;
}

const rated = (c: Core, i: number, id: string, title: string): Block[] => {
  const x = rowsOf(c, i, id);
  const items = (x?.rows ?? []).flatMap(({ row }) => { const v = pick(x!.s, row, "value"); const to = pick(x!.s, row, "max"); return typeof v === "number" ? [{ label: String(pick(x!.s, row, "rating")), v, max: 100, to: typeof to === "number" ? to : undefined, text: fmtCell(v, "num") }] : []; });
  return items.length ? [{ is: "bars", title, note: items.some((x) => x.to != null) ? "Thin line: the ceiling stored for it." : undefined, items: items.sort((a, b) => b.v - a.v) }] : [];
};

export function profile(c: Core, i: number): Block[] {
  const n = c.nodes[i];
  const name = (x: number) => c.nodes[x].n;
  switch (n.k) {
    case "driver": return [...racing(c, i, "driverId"), ...rated(c, i, "ratings", "Ratings")];
    case "staff": return rated(c, i, "staffratings", "Ratings");
    case "team": {
      const out = racing(c, i, "teamId");
      const b = rowsOf(c, i, "balances");
      const held = (b?.rows ?? []).map(({ row, ref }) => ({ d: recordDay(c, b!.s, row) ?? 0, label: fmtCell(pick(b!.s, row, "date"), "date"), v: pick(b!.s, row, "balance") as number | null, ref })).sort((x, y) => x.d - y.d);
      if (held.length > 1) out.push({ is: "line", title: "Balance on the dates of the saves", f: "money", points: held });
      const f = rowsOf(c, i, "facilities");
      const lev = (f?.rows ?? []).map(({ row }) => ({ label: String(pick(f!.s, row, "facility")), v: Number(pick(f!.s, row, "level")) || 0 }));
      const top = f ? Math.max(1, ...f.s.rows.map((r) => Number(pick(f.s, r, "level")) || 0)) : 1;
      if (lev.length) out.push({ is: "bars", title: "Facilities by level", note: `Bar: share of the highest level any constructor has, ${top}.`, items: lev.sort((x, y) => y.v - x.v).map((x) => ({ ...x, max: top, text: String(x.v) })) });
      return out;
    }
    case "race": {
      const list = results(c).filter((r) => r.raceId === i && r.session === "race");
      if (!list.length) return [];
      const sorted = [...list].sort((a, b) => (a.finishPosition ?? 99) - (b.finishPosition ?? 99) || (b.lapsCompleted ?? 0) - (a.lapsCompleted ?? 0));
      return [...outline(c, n.up?.find((u) => c.nodes[u].k === "circuit")), { is: "table", title: "Classification", rows: sorted.map((r) => ({ at: r.finishPosition != null ? String(r.finishPosition) : ({ dnf: "Ret", dns: "DNS", dsq: "DSQ" }[r.status as string] ?? "—"), node: r.driverId, sub: name(r.teamId), text: r.gridPosition == null ? "" : `from P${r.gridPosition}`, ref: r.ref })) }];
    }
    case "past": {
      const x = rowsOf(c, i, "finals");
      const table = (title: string, kind: string, links: string[]): Block => ({
        is: "table", title,
        rows: (x?.rows ?? []).filter(({ row }) => String(pick(x!.s, row, "table")).toLowerCase().startsWith(kind)).map(({ row, ref }) => ({ at: String(pick(x!.s, row, "position")), node: links.map((l) => row[x!.s.links.indexOf(l as never)] as number).find((v) => v >= 0) ?? -1, text: pts(Number(pick(x!.s, row, "points")) || 0), ref })).filter((r) => r.node >= 0),
      });
      return [table("Drivers' championship", "driver", ["driver", "former"]), table("Constructors' championship", "constructor", ["team"])].filter((b) => b.is === "table" && b.rows.length);
    }
    case "season": {
      const drivers = standings(c, i);
      const teams = standings(c, i, "team");
      if (!drivers.length) return [];
      return [
        { is: "table", title: "Drivers' championship", rows: drivers.map((r) => ({ at: String(r.position), node: r.key, text: pts(r.points) })) },
        { is: "table", title: "Constructors' championship", rows: teams.map((r) => ({ at: String(r.position), node: r.key, text: pts(r.points) })) },
      ];
    }
    case "circuit": {
      const held = new Set(c.below[i]);
      const wins = results(c).filter((r) => held.has(r.raceId) && r.session === "race" && r.finishPosition === 1);
      return [...outline(c, i), ...(wins.length ? [{ is: "table" as const, title: "Winners", rows: wins.map((r) => ({ at: c.nodes[r.raceId].n.slice(0, 4), node: r.driverId, sub: name(r.teamId), text: r.gridPosition == null ? "" : `from P${r.gridPosition}`, ref: r.ref })).reverse() }] : [])];
    }
    case "design": {
      // A value is set against the best design of the same part: the property alone has no unit to judge it by.
      const x = rowsOf(c, i, "designstats");
      if (!x?.rows.length) return [];
      const same = new Set(c.nodes.flatMap((d, k) => (d.k === "design" && d.a?.[0] === n.a?.[0] ? [k] : [])));
      const items = x.rows.flatMap(({ row }) => {
        const [stat, v] = [pick(x.s, row, "stat"), pick(x.s, row, "value")];
        const all = x.s.rows.filter((r) => same.has(r[0] as number) && pick(x.s, r, "stat") === stat).map((r) => Number(pick(x.s, r, "value")) || 0);
        return typeof v === "number" && Math.max(...all) > 0 ? [{ label: String(stat), v: Math.max(0, v), max: Math.max(...all), text: fmtCell(v, "num") }] : [];
      });
      return items.length ? [{ is: "bars", title: "Stored values", note: "Bar: share of the highest value any design of this part has.", items }] : [];
    }
    default: return [];
  }
}
const outline = (c: Core, circuit: number | undefined): Block[] => {
  const known = circuit == null ? null : outlineOf(c.nodes[circuit].n);
  return known ? [{ is: "outline", path: known.path, cc: known.cc }] : [];
};
