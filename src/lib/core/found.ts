import { classified, ELO_MIN, eloOrder, runs, SCALES, standingsUnder } from "@/lib/analytics/patterns";
import { driverStandings } from "@/lib/analytics/standings";
import type { Note } from "./about";
import { finished, first, once, results, seasonOf, standings, type CoreResult } from "./facts";
import { fmtCell, type Core, type RecordRef } from "./model";
import { seasonsRun, yearOf } from "./screens/base";
import { changesOf, eloOf, titleOf } from "./screens/patterns";
import type { Signal } from "./signals";

/** Findings and notes that rest on the patterns of the results. The figures are those of the windows, never worked out twice. */
const refs = (l: CoreResult[]): RecordRef[] => l.map((r) => r.ref);
const pct = (v: number) => `${Math.round(v * 100)}%`;
const races = (c: Core) => once(c, "main starts", () => results(c).filter((r) => r.session === "race" && r.status !== "dns"));
const nth = (n: number) => `${n}${n % 100 > 10 && n % 100 < 14 ? "th" : (["th", "st", "nd", "rd"][n % 10] ?? "th")}`;

export function patternSignals(c: Core): Signal[] {
  const out: Signal[] = [];
  const name = (i: number) => c.nodes[i].n;
  const all = races(c);
  const seasons = seasonsRun(c);
  if (!all.length) return out;

  const elo = eloOf(c, "mates");
  const order = eloOrder(elo);
  if (order.length >= 5) {
    const [[d, e], [d2, e2]] = order;
    out.push({ id: "elo", title: "Strongest against teammates", text: `${name(d)}, rated over ${e.races} races; next ${name(d2)} with ${Math.round(e2.rating).toLocaleString("en-GB")}`, value: Math.round(e.rating).toLocaleString("en-GB"), nodes: [d], refs: refs(all.filter((r) => r.driverId === d)), line: "elo rating", rule: `Highest Elo rating from finishing orders against teammates, from ${ELO_MIN} compared races on. A model of Fusion, not a value of the game.` });
  }

  const over = seasons.filter((s) => finished(c, s));
  const early = over.flatMap((s) => { const t = titleOf(c, s, "driver"); const n = t?.rounds.length ?? 0; return t?.clinchRound != null && t.clinchRound < n ? [{ s, d: t.rounds.at(-1)!.leader, at: t.clinchRound, n }] : []; }).sort((a, b) => a.at / a.n - b.at / b.n)[0];
  if (early) out.push({ id: "early", title: over.length > 1 ? "Title decided earliest" : "When the title was decided", text: `${name(early.d)}, ${name(early.s)}, with ${early.n - early.at} ${early.n - early.at === 1 ? "round" : "rounds"} left`, value: `round ${early.at}`, nodes: [early.d, early.s], refs: refs(results(c).filter((r) => r.seasonId === early.s && r.driverId === early.d)), line: `title race ${yearOf(c, early.s)}`, rule: "The round after which nobody could catch the leader with the points that were left." });

  const mixed = changesOf(c);
  if (mixed.length >= 5) {
    const { top, same, more } = first([...mixed].sort((a, b) => b.v - a.v), (x) => x.v);
    if (top) out.push({ id: "shuffled", title: "Race that turned the grid around most", text: `${name(top.race)}${more}`, value: pct(top.v), nodes: same.map((x) => x.race), refs: refs(all.filter((r) => same.some((x) => x.race === r.raceId))), line: `order changes ${yearOf(c, seasonOf(c, top.race) ?? -1)}`, rule: "Share of the pairs of classified cars that finished in the other order than they started." });
  }

  // Another champion, had the same finishes been worth the points of another era.
  for (const s of over) {
    // Measured against the main races of the save, so that a sprint is never taken for the effect of a scale.
    const list = results(c).filter((r) => r.seasonId === s && r.session === "race");
    const [won] = driverStandings(list);
    if (won?.key !== standings(c, s)[0]?.key) continue;
    const other = SCALES.filter((x) => x.id !== "wins" && x.id !== SCALES[0].id).flatMap((x) => { const t = standingsUnder(list, x); return t[0] && t[0].key !== won?.key && t[1] && t[0].points > t[1].points ? [{ x, d: t[0].key }] : []; })[0];
    if (!won || !other) continue;
    out.push({ id: `scale-${yearOf(c, s)}`, title: "Another champion under other points", text: `${name(other.d)} instead of ${name(won.key)}, ${name(s)}, under ${other.x.label}`, value: other.x.short, nodes: [other.d, won.key, s], refs: refs(list.filter((r) => r.driverId === other.d || r.driverId === won.key)), line: `points systems ${yearOf(c, s)}`, rule: "The main races of a finished season counted with the points of another era. Everyone would have raced differently under them." });
    break;
  }

  // The main races alone would have crowned someone else.
  for (const s of over) {
    const list = results(c).filter((r) => r.seasonId === s);
    const sprints = list.filter((r) => r.session === "sprint");
    const [won] = standings(c, s);
    const [a, b] = driverStandings(list.filter((r) => r.session === "race"));
    if (!sprints.length || !won || !a || a.key === won.key || (b && a.points === b.points)) continue;
    const of = (d: number) => sprints.filter((r) => r.driverId === d).reduce((t, r) => t + r.points, 0);
    out.push({ id: "sprinted", title: "Title won in the sprints", text: `${name(won.key)} scored ${fmtCell(of(won.key), "points")} points in the sprints of the ${name(s)}, ${name(a.key)} ${fmtCell(of(a.key), "points")}. The main races alone would have made ${name(a.key)} champion`, value: `+${fmtCell(of(won.key) - of(a.key), "points")}`, nodes: [won.key, a.key, s], refs: refs(sprints.filter((r) => r.driverId === won.key || r.driverId === a.key)), line: `points systems ${yearOf(c, s)}`, rule: "Finished seasons in which the points of the main races alone give another champion than all points." });
    break;
  }

  const share = over.flatMap((s) => { const w = all.filter((r) => r.seasonId === s && r.finishPosition === 1); const n = new Set(w.map((r) => r.raceId)).size; const [d, l] = [...Map.groupBy(w, (r) => r.driverId)].sort((a, b) => b[1].length - a[1].length)[0] ?? []; return d != null && l && n >= 5 ? [{ s, d, l, v: l.length / n, n }] : []; }).sort((a, b) => b.v - a.v)[0];
  if (share && share.v >= 0.4) out.push({ id: "share", title: "Season one driver ruled", text: `${name(share.d)} won ${share.l.length} of ${share.n} races, ${name(share.s)}`, value: pct(share.v), nodes: [share.d, share.s], refs: refs(share.l), line: `balance of power ${yearOf(c, share.s)}`, rule: "Largest share of the main races of a finished season won by one driver." });

  const wins = all.filter((r) => classified(r) && r.finishPosition === 1 && r.gridPosition != null);
  if (wins.length >= 5) { const pole = wins.filter((r) => r.gridPosition === 1); out.push({ id: "pole", title: "Won from the first place on the grid", text: `${pole.length} of ${wins.length} races`, value: pct(pole.length / wins.length), nodes: [...new Set(pole.map((r) => r.driverId))], refs: refs(pole), line: "grid value", rule: "Main races whose winner started first, of all with a stored grid place of the winner." }); }

  // What still goes on: the longest run in the points that the last start did not end.
  const lately = new Set(all.filter((r) => r.seasonId === all.at(-1)!.seasonId).map((r) => r.driverId));
  const now = [...Map.groupBy(all, (r) => r.driverId)].filter(([d]) => lately.has(d)).map(([d, l]) => ({ d, l: runs(l, (r) => r.points > 0).now })).sort((a, b) => b.l.length - a.l.length);
  const { top: on, same: going, more } = first(now, (x) => x.l.length);
  if (on && on.l.length >= 3) out.push({ id: "now", title: "Longest run that still goes on", text: `${name(on.d)}, in the points since ${name(on.l[0].raceId)}${more}`, value: `${on.l.length} races`, nodes: going.map((x) => x.d), refs: refs(going.flatMap((x) => x.l)), line: "streaks", rule: "Consecutive starts in main races with at least one point, up to the last start." });
  return out;
}

/** The same for one thing: a driver's rating, how far a race turned its grid around, when a title was decided. */
export function patternNotes(c: Core, i: number): Note[] {
  const n = c.nodes[i];
  if (n.k === "driver") {
    const order = eloOrder(eloOf(c, "mates"));
    const at = order.findIndex(([d]) => d === i);
    if (at < 0) return [];
    const e = order[at][1];
    return [{ id: "elo", title: "Elo rating against teammates", value: Math.round(e.rating).toLocaleString("en-GB"), text: `${nth(at + 1)} of ${order.length}, highest ${Math.round(e.peak).toLocaleString("en-GB")}`, nodes: [i], refs: refs(races(c).filter((r) => r.driverId === i)), line: `elo rating ${n.n}`, rule: `A model of Fusion from finishing orders, from ${ELO_MIN} compared races on.` }];
  }
  if (n.k === "race") {
    const list = [...changesOf(c)].sort((a, b) => b.v - a.v);
    const own = list.find((x) => x.race === i);
    if (!own || list.length < 3) return [];
    return [{ id: "shuffled", title: "Pairs that changed places", value: pct(own.v), text: `${nth(list.filter((x) => x.v > own.v).length + 1)} most of ${list.length} races`, nodes: [i], refs: refs(races(c).filter((r) => r.raceId === i)), line: "order changes", rule: "Share of the pairs of classified cars that finished in the other order than they started." }];
  }
  if (n.k === "season" && seasonsRun(c).includes(i)) {
    const t = titleOf(c, i, "driver");
    if (!t?.rounds.length) return [];
    const last = t.rounds.at(-1)!;
    const list = refs(results(c).filter((r) => r.seasonId === i && r.driverId === last.leader));
    const line = `title race ${yearOf(c, i)}`;
    return [
      t.clinchRound != null ? { id: "clinch", title: "Title decided after", value: `round ${t.clinchRound}`, text: c.nodes[last.leader].n, nodes: [i, last.leader], refs: list, line, rule: "The round after which nobody could catch the leader with the points that were left." }
        : { id: "clinch", title: "Can still win the title", value: `${last.alive} drivers`, text: `${fmtCell(last.available, "points")} points are left`, nodes: [i], refs: list, line, rule: "Drivers who can reach the points of the leader with everything that is left." },
      { id: "changes", title: "Changes of the lead", value: String(t.leadChanges), text: `${t.leaders} ${t.leaders === 1 ? "driver" : "drivers"} led the table`, nodes: [i, ...new Set(t.rounds.map((r) => r.leader))], refs: list, line, rule: "Rounds after which someone else led the championship than before." },
    ];
  }
  return [];
}

/** The windows that say most about a thing, as lines of the console. */
export function windowsAbout(c: Core, i: number): string[] {
  const n = c.nodes[i];
  const raced = races(c).some((r) => r.driverId === i || r.teamId === i);
  if (n.k === "driver") return raced ? [`driver profile ${n.n}`, `analysis ${n.n}`, `elo rating ${n.n}`, `form ${n.n}`] : [];
  if (n.k === "team") return raced ? [`constructor profile ${n.n}`, `car performance ${n.n}`, `form ${n.n}`] : [];
  if (n.k === "race") return races(c).some((r) => r.raceId === i) ? [`race ${n.n}`] : [];
  if (n.k === "season") {
    const run = seasonsRun(c);
    const at = run.indexOf(i);
    if (at < 0) return [];
    const [y, other] = [yearOf(c, i), at > 0 ? run[at - 1] : run[at + 1]];
    return [`standings ${y}`, `title race ${y}`, ...(other != null ? [`compare seasons ${[y, yearOf(c, other)].sort().join(" ")}`] : []), `balance of power ${y}`, `order changes ${y}`];
  }
  return [];
}
