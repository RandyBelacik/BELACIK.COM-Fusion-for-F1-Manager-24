import { computeTeamStats } from "@/lib/analytics/team-stats";
import { isCashNeutral, SPENDING_GROUPS } from "@/lib/analytics";
import { fmtNumber } from "@/lib/format";
import { results, standings } from "../facts";
import { fmtCell, isoDay, ofKind, type Core } from "../model";
import { brief, C, factOf, heat, name, num, pickControl, placeText, raced, raceName, reach, roundAxis, rowsOf, seasonsRun, SPANS, sum, table, tidy, until, yearOf } from "./base";
import type { Block, Control, MatrixCell, ScreenDef, Series, Tone } from "./types";

const teamsOf = (c: Core) => [...raced(c, "team")].sort((a, b) => name(c, a).localeCompare(name(c, b)));
/** A type of transaction in the form the analytics know it by. */
const slug = (s: unknown) => String(s ?? "").toLowerCase().replace(/ /g, "_");
const words = (s: string) => s.replace(/_/g, " ").replace(/^\w/, (w) => w.toUpperCase());

/** Values of the parts on a car, against the same part of every other constructor. */
function values(c: Core, part: string, of: "fitted" | "expertise") {
  if (of === "expertise") {
    const rows = rowsOf(c, "expertise").filter((r) => r.at("part") === part);
    return { stats: [...new Set(rows.map((r) => String(r.at("stat"))))], at: (t: number, s: string) => { const r = rows.find((q) => q.link("team") === t && q.at("stat") === s); return r ? { v: num(r.at("value")), node: t } : null; } };
  }
  const on = new Map(rowsOf(c, "fitted").filter((r) => r.at("part") === part && r.at("car") === 1).map((r) => [r.link("team"), r.link("design")]));
  const rows = rowsOf(c, "designstats").filter((r) => [...on.values()].includes(r.link("design")));
  return { stats: [...new Set(rows.map((r) => String(r.at("stat"))))], at: (t: number, s: string) => { const r = rows.find((q) => q.link("design") === on.get(t) && q.at("stat") === s); return r ? { v: num(r.at("unit")) ?? num(r.at("value")), node: r.link("design") } : null; } };
}
const partsOf = (c: Core) => [...new Set([...rowsOf(c, "fitted"), ...rowsOf(c, "expertise")].map((r) => String(r.at("part"))))];

const team: ScreenDef = {
  id: "team", words: ["constructor profile", "constructor", "team"], label: "Constructor", about: "Both cars race by race, money, headquarters and people of one constructor", group: "Championship", season: true, takes: { kinds: ["team"], max: 1 }, words2: SPANS,
  views: [["season", "Overview"], ["cars", "Both cars"], ["money", "Money"], ["base", "Headquarters"], ["people", "People"]],
  has: (c) => raced(c, "team").length > 0,
  build(c, x) {
    const t = x.nodes[0] ?? c.career.playerTeam ?? standings(c, x.season, "team")[0]?.key;
    if (t == null || t < 0) return null;
    const own = until(results(c), x.until).filter((r) => r.teamId === t);
    const known = seasonsRun(c).filter((s) => own.some((r) => r.seasonId === s));
    const newest = known.includes(x.season) ? x.season : (known.at(-1) ?? x.season);
    const { all, season, controls, seasons, races } = reach(c, { ...x, season: newest }, "all", known, (r) => r.teamId === t);
    const list = all ? own : own.filter((r) => r.seasonId === season);
    const s = computeTeamStats(t, list);
    const places = seasons.map((y) => ({ y, p: standings(c, y, "team", x.until).find((r) => r.key === t)?.position ?? null }));
    const best = Math.min(...places.flatMap((r) => r.p ?? []), Infinity);
    const drivers = s.driverContribution.map((d) => d.driverId);
    const tint = c.nodes[t].c;
    const bal = rowsOf(c, "balances").filter((r) => r.link("team") === t && r.day != null).sort((a, b) => a.day! - b.day!);
    const budgets = rowsOf(c, "budgets").filter((r) => r.link("team") === t).sort((a, b) => Number(a.at("season")) - Number(b.at("season")));
    const fac = rowsOf(c, "facilities").filter((r) => r.link("team") === t);
    const people = rowsOf(c, "contracts").filter((r) => r.link("team") === t);
    return {
      title: name(c, t), sub: all ? `Every season, best place P${best}` : `${yearOf(c, season)}${places[0]?.p ? `, P${places[0].p} of the constructors` : ""}`, href: c.nodes[t].href, nodes: [t, ...drivers.slice(0, 2)], refs: c.touching[t],
      controls: [...controls, pickControl(c, "node", "Constructor", teamsOf(c).includes(t) ? teamsOf(c) : [t, ...teamsOf(c)], [t])],
      views: [
        ...(list.length ? [{ id: "season", label: "Overview", blocks: [
          { is: "figures" as const, items: [{ label: "Points", value: fmtCell(s.points, "points") }, { label: "Wins", value: String(s.wins) }, { label: "Podiums", value: String(s.podiums) }, { label: "One-twos", value: String(s.oneTwos) }, { label: "Average finish", value: fmtNumber(s.avgFinish, 1) }, { label: "Retired", value: String(s.dnfs) }] },
          ...(all ? [{ is: "bars" as const, f: "points" as const, title: "Points by season and driver, sprints included", keys: drivers.map((d) => ({ name: brief(c, d) })), items: places.map(({ y, p }) => { const v = drivers.map((d) => tidy(sum(list.filter((q) => q.seasonId === y && q.driverId === d).map((q) => q.points)))); return { label: yearOf(c, y), node: y, color: tint, v, text: `${fmtCell(tidy(sum(v)), "points")}${p ? `, P${p}` : ""}` }; }) }] : [{ is: "bars" as const, f: "points" as const, title: "Points in every round by driver, sprints included", keys: drivers.map((d) => ({ name: brief(c, d) })), items: races.map((r) => ({ label: raceName(c, r), node: r, color: tint, v: drivers.map((d) => tidy(sum(list.filter((q) => q.raceId === r && q.driverId === d).map((q) => q.points)))) })) }]),
        ] }, { id: "cars", label: "Both cars", blocks: [
          { is: "lines" as const, title: "Finishing places", x: roundAxis(c, races), y: { label: "Place", f: "int" as const, places: true }, series: drivers.map((d, i): Series => ({ name: brief(c, d), node: d, color: tint, dash: i > 0, v: races.map((r) => list.find((q) => q.raceId === r && q.driverId === d && q.session === "race")?.finishPosition ?? null) })) },
          table([C("Race", "node"), ...drivers.slice(0, all ? 4 : 3).map((d) => C(brief(c, d), "text")), C("Points", "points", { bar: true })], races.map((r) => ({ node: r, v: [r, ...drivers.slice(0, all ? 4 : 3).map((d) => { const q = list.find((k) => k.raceId === r && k.driverId === d && k.session === "race"); return q ? placeText(q) : null; }), tidy(sum(list.filter((q) => q.raceId === r).map((q) => q.points)))] })).reverse()),
        ] }] : []),
        ...(budgets.length || bal.length ? [{ id: "money", label: "Money", blocks: [
          ...(bal.length ? [{ is: "figures" as const, items: [{ label: "Balance", value: fmtCell(bal.at(-1)!.at("balance"), "money"), sub: fmtCell(bal.at(-1)!.at("date"), "date") }, ...(budgets.length ? [{ label: "Income this season", value: fmtCell(budgets.at(-1)!.at("income"), "money") }, { label: "Spent this season", value: fmtCell(budgets.at(-1)!.at("spending"), "money") }] : [])] }] : []),
          ...(budgets.length ? [{ is: "bars" as const, f: "money" as const, title: "Income and spending by season", keys: [{ name: "Income" }, { name: "Spending" }], items: budgets.map((r) => ({ label: String(r.at("season")), color: tint, v: [num(r.at("income")) ?? 0, num(r.at("spending")) ?? 0] })), note: "Season totals as the game keeps them; not a sum of the two." }] : []),
          ...(cash(c, [t]) ? [cash(c, [t])!] : []),
        ] }] : []),
        ...(fac.length ? [{ id: "base", label: "Headquarters", blocks: [table([C("Facility", "text"), C("Level", "int", { bar: true }), C("Condition", "share")], [...fac].sort((a, b) => (num(b.at("level")) ?? 0) - (num(a.at("level")) ?? 0)).map((r) => ({ ref: r.ref, color: tint, v: [r.at("facility"), r.at("level"), r.at("condition")] })))] }] : []),
        ...(people.length ? [{ id: "people", label: "People", blocks: [table([C("Name", "node"), C("Role", "text"), C("Salary a year", "money", { bar: true }), C("Ends after", "code")], people.map((r) => ({ r, n: Math.max(r.link("driver"), r.link("staff")) })).filter((r) => r.n >= 0).sort((a, b) => Number(c.nodes[a.n].k === "staff") - Number(c.nodes[b.n].k === "staff") || (num(b.r.at("salary")) ?? 0) - (num(a.r.at("salary")) ?? 0)).map(({ r, n }) => ({ node: n, ref: r.ref, color: tint, v: [n, c.nodes[n].k === "staff" ? (c.nodes[n].d ?? null) : r.at("seat"), r.at("salary"), r.at("end")] })))] }] : []),
      ],
    };
  },
};

/** Money booked since the first stored transaction, day by day. */
function cash(c: Core, teams: number[]): Block | null {
  const txns = rowsOf(c, "money").filter((r) => teams.includes(r.link("team")) && r.day != null && !isCashNeutral({ amount: num(r.at("amount")) ?? 0, category: slug(r.at("category")) }));
  const days = [...new Set(txns.map((r) => r.day!))].sort((a, b) => a - b);
  if (days.length < 3) return null;
  return {
    is: "lines", title: "Cash booked, added up from the first stored transaction", steps: true, x: days.map((d) => ({ label: fmtCell(isoDay(d), "date"), short: isoDay(d).slice(2, 7) })), y: { label: "Booked", f: "money" },
    series: teams.map((t, i) => { let total = 0; const by = Map.groupBy(txns.filter((r) => r.link("team") === t), (r) => r.day!); return { name: name(c, t), node: t, color: c.nodes[t].c, quiet: i >= 4, v: days.map((d) => (total += sum((by.get(d) ?? []).map((r) => num(r.at("amount")) ?? 0)))) }; }),
  };
}

const finances: ScreenDef = {
  id: "finances", words: ["finances", "finance", "ledger"], label: "Finances", about: "Balances, income, spending by purpose and every transaction", group: "Operations", size: "wide",
  views: [["table", "Table"], ["spending", "Spending"], ["income", "Income"], ["cash", "Cash"], ["largest", "Transactions"]],
  has: (c) => rowsOf(c, "money").length + rowsOf(c, "balances").length > 0,
  build(c) {
    const txns = rowsOf(c, "money");
    const bal = rowsOf(c, "balances");
    const last = Math.max(0, ...bal.map((r) => r.day ?? 0));
    const now = new Map(bal.filter((r) => r.day === last).map((r) => [r.link("team"), r]));
    const teams = teamsOf(c).sort((a, b) => (num(now.get(b)?.at("balance")) ?? 0) - (num(now.get(a)?.at("balance")) ?? 0));
    const season = seasonsRun(c).at(-1) ?? -1;
    const budget = new Map(rowsOf(c, "budgets").filter((r) => String(r.at("season")) === yearOf(c, season)).map((r) => [r.link("team"), r]));
    const group = (sign: 1 | -1): Block => {
      const rows = txns.filter((r) => Math.sign(num(r.at("amount")) ?? 0) === sign && !isCashNeutral({ amount: num(r.at("amount")) ?? 0, category: slug(r.at("category")) }));
      const kind = (r: (typeof rows)[number]) => (sign < 0 ? words(SPENDING_GROUPS[slug(r.at("category"))] ?? "Other") : String(r.at("category")));
      const kinds = [...Map.groupBy(rows, kind)].map(([k, l]) => ({ k, v: sum(l.map((r) => Math.abs(num(r.at("amount"))!))) })).sort((a, b) => b.v - a.v).map((r) => r.k);
      const keys = kinds.slice(0, 7);
      const rest = kinds.length > 7;
      const amount = (t: number, ok: (k: string) => boolean) => sum(rows.filter((r) => r.link("team") === t && ok(kind(r))).map((r) => Math.abs(num(r.at("amount"))!)));
      return { is: "bars", f: "money", title: `${sign < 0 ? "Spending" : "Income"} by purpose, stored transactions`, keys: [...keys.map((k) => ({ name: k })), ...(rest ? [{ name: "Other" }] : [])], items: teams.map((t) => ({ label: name(c, t), node: t, color: c.nodes[t].c, v: [...keys.map((k) => amount(t, (q) => q === k)), ...(rest ? [amount(t, (q) => !keys.includes(q))] : [])] })).sort((a, b) => sum(b.v) - sum(a.v)), note: txns.length ? "The game deletes transactions of earlier seasons." : undefined };
    };
    const flow = cash(c, teams);
    return {
      title: "Finances", sub: last ? `Balances on ${fmtCell(isoDay(last), "date")}` : undefined, href: "/paddock/finances", nodes: teams, refs: [...now.values()].map((r) => r.ref),
      views: [
        { id: "table", label: "Table", blocks: [table([C("Constructor", "node"), C("Balance", "money", { best: "high" }), C(`Opened ${yearOf(c, season)} with`, "money"), C("Income", "money", { bar: true }), C("Spending", "money", { bar: true }), C("Result", "money", { signed: true, best: "high" })], teams.map((t) => { const b = budget.get(t); const [i, s] = [num(b?.at("income")), num(b?.at("spending"))]; return { node: t, color: c.nodes[t].c, ref: now.get(t)?.ref, v: [t, now.get(t)?.at("balance") ?? null, b?.at("opening") ?? null, i, s, i != null && s != null ? i - s : null] }; }))] },
        ...(txns.length ? [{ id: "spending", label: "Spending", blocks: [group(-1)] }, { id: "income", label: "Income", blocks: [group(1)] }] : []),
        ...(flow ? [{ id: "cash", label: "Cash", blocks: [flow] }] : []),
        ...(txns.length ? [{ id: "largest", label: "Transactions", blocks: [table([C("Date", "date"), C("Constructor", "node"), C("Category", "text"), C("Amount", "money", { signed: true }), C("Counts to the cap", "bool")], [...txns].sort((a, b) => Math.abs(num(b.at("amount")) ?? 0) - Math.abs(num(a.at("amount")) ?? 0)).map((r) => ({ node: r.link("team"), color: c.nodes[r.link("team")]?.c, ref: r.ref, v: [r.at("date"), r.link("team"), r.at("category"), r.at("amount"), r.at("capped")] })))] }] : []),
      ],
    };
  },
};

const car: ScreenDef = {
  id: "car", words: ["car performance", "car values", "car"], label: "Car values", about: "Stored values of the parts on every car, side by side", group: "Operations", size: "wide", takes: { kinds: ["team"], max: 4 },
  views: [["field", "The field"], ["radar", "Radar"], ["table", "Table"]],
  has: (c) => rowsOf(c, "fitted").length + rowsOf(c, "expertise").length > 0,
  build(c, x) {
    const parts = partsOf(c);
    const part = parts.find((p) => p === x.opt("part")) ?? parts.find((p) => p === "Floor") ?? parts[0];
    const of = x.opt("of") === "expertise" || !rowsOf(c, "fitted").length ? "expertise" : "fitted";
    const v = values(c, part, of);
    const teams = teamsOf(c).filter((t) => v.stats.some((s) => v.at(t, s)?.v != null));
    if (!teams.length) return null;
    const range = new Map(v.stats.map((s) => { const l = teams.flatMap((t) => v.at(t, s)?.v ?? []); return [s, [Math.min(...l), Math.max(...l)] as [number, number]]; }));
    const score = (t: number) => sum(v.stats.map((s) => { const [lo, hi] = range.get(s)!; const n = v.at(t, s)?.v; return n == null || hi === lo ? 0 : (n - lo) / (hi - lo); }));
    const chosen = x.nodes.length ? x.nodes.filter((t) => teams.includes(t)) : [...new Set([...(c.career.playerTeam != null && teams.includes(c.career.playerTeam) ? [c.career.playerTeam] : []), ...[...teams].sort((a, b) => score(b) - score(a))])].slice(0, 3);
    const share = (t: number, s: string) => { const [lo, hi] = range.get(s)!; const n = v.at(t, s)?.v; return n == null ? null : hi === lo ? 1 : (n - lo) / (hi - lo); };
    return {
      title: `${part}, ${of === "fitted" ? "fitted to the first car" : "design expertise"}`, sub: "Values on the scale of the game. Which direction is better is not said here for every value; the car page explains each", href: "/car", nodes: chosen,
      controls: [{ id: "part", label: "Part", value: part, options: parts.map((p): [string, string] => [p, p]) }, ...(rowsOf(c, "expertise").length && rowsOf(c, "fitted").length ? [{ id: "of", label: "Values of", value: of, options: [["fitted", "Fitted part"], ["expertise", "Expertise"]] as [string, string][] }] : []), pickControl(c, "node", "On the radar", teams, chosen, 4)],
      views: [
        { id: "field", label: "The field", blocks: [{ is: "matrix", corner: "Constructor", cols: v.stats.map((s) => ({ label: s, short: s })), rows: teams.map((t) => ({ label: name(c, t), node: t, color: c.nodes[t].c })), cells: teams.map((t) => v.stats.map((s): MatrixCell | null => { const r = v.at(t, s); return r?.v == null ? null : { t: fmtCell(r.v, "num"), tone: heat(r.v, ...range.get(s)!), tip: `${name(c, t)}, ${s.toLowerCase()}: ${fmtCell(r.v, "num")}`, node: r.node }; })), legend: [[1, "Lowest"], [5, "Highest"]] as [Tone, string][], note: "Shade: within the column. No total is drawn, because no source says how much each value counts." }] },
        ...(v.stats.length > 2 ? [{ id: "radar", label: "Radar", blocks: [{ is: "radar" as const, title: "Between the lowest and the highest value of the field", axes: v.stats.map((s) => ({ label: s, max: 1 })), series: chosen.map((t) => ({ name: name(c, t), node: t, color: c.nodes[t].c, v: v.stats.map((s) => share(t, s)) })) }] }] : []),
        { id: "table", label: "Table", blocks: [table([C("Constructor", "node"), C("Design", "node"), ...v.stats.map((s) => C(s, "num"))], teams.map((t) => { const d = v.at(t, v.stats[0])?.node ?? -1; return { node: t, color: c.nodes[t].c, v: [t, of === "fitted" ? d : -1, ...v.stats.map((s) => v.at(t, s)?.v ?? null)] }; }))] },
      ],
    };
  },
};

const development: ScreenDef = {
  id: "development", words: ["car development", "development", "upgrades"], label: "Car development", about: "Part designs over the season, what they cost and what they changed", group: "Operations", size: "wide", takes: { kinds: ["team"], max: 1 },
  views: [["designs", "Designs"], ["course", "Course"], ["cost", "Cost"]],
  has: (c) => ofKind(c, "design").length > 0,
  build(c, x) {
    const one = x.nodes[0] ?? -1;
    const all = ofKind(c, "design");
    const parts = [...new Set(all.map((d) => c.nodes[d].a?.[0] ?? ""))].filter(Boolean);
    const part = parts.find((p) => p === x.opt("part")) ?? parts.find((p) => p === "Floor") ?? parts[0];
    const teamOf = (d: number) => c.nodes[d].up?.[0] ?? -1;
    const stats = rowsOf(c, "designstats");
    const names = [...new Set(stats.filter((r) => c.nodes[r.link("design")]?.a?.[0] === part).map((r) => String(r.at("stat"))))];
    const stat = names.find((s) => s === x.opt("stat")) ?? names[0];
    const val = new Map(stats.filter((r) => r.at("stat") === stat).map((r) => [r.link("design"), num(r.at("unit")) ?? num(r.at("value"))]));
    const done = all.filter((d) => factOf(c, d, "Finished") != null);
    const mine = done.filter((d) => c.nodes[d].a?.[0] === part && val.get(d) != null);
    const days = [...new Set(mine.map((d) => String(factOf(c, d, "Finished"))))].sort();
    const teams = teamsOf(c).filter((t) => mine.some((d) => teamOf(d) === t));
    const course: Series[] = teams.map((t) => ({ name: name(c, t), node: t, color: c.nodes[t].c, quiet: one >= 0 ? t !== one : teams.length > 6 && t !== c.career.playerTeam, v: days.map((d) => { const now = mine.filter((k) => teamOf(k) === t && String(factOf(c, k, "Finished")) <= d).sort((a, b) => String(factOf(c, a, "Finished")).localeCompare(String(factOf(c, b, "Finished")))).at(-1); return now == null ? null : val.get(now)!; }) }));
    const list = all.filter((d) => one < 0 || teamOf(d) === one).sort((a, b) => (c.nodes[b].t ?? "").localeCompare(c.nodes[a].t ?? ""));
    const cost = teamsOf(c).map((t) => ({ t, l: all.filter((d) => teamOf(d) === t) })).map((r) => ({ ...r, v: [sum(r.l.map((d) => num(factOf(c, d, "Design cost")) ?? 0)), sum(r.l.map((d) => num(factOf(c, d, "Build cost")) ?? 0))] })).filter((r) => sum(r.v) > 0).sort((a, b) => sum(b.v) - sum(a.v));
    const pick: Control[] = [{ id: "part", label: "Part", value: part, options: parts.map((p): [string, string] => [p, p]) }, ...(names.length ? [{ id: "stat", label: "Value", value: stat, options: names.map((s): [string, string] => [s, s]) }] : []), { ...pickControl(c, "node", "Constructor", teamsOf(c), one >= 0 ? [one] : []), options: [["", "All"], ...pickControl(c, "node", "", teamsOf(c), []).options] }];
    return {
      title: one >= 0 ? `Development, ${name(c, one)}` : "Car development", sub: `${list.length} part designs`, href: one >= 0 ? `/teams/${c.nodes[one].id}?tab=car` : "/paddock/development", controls: pick, nodes: list,
      views: [
        { id: "designs", label: "Designs", blocks: [table([C("Design", "node"), C("Constructor", "node"), C("Started", "date"), C("Finished", "date"), C("Work done", "share"), C("Design cost", "money", { bar: true }), C("Build cost", "money"), C("On cars", "int")], list.map((d) => ({ node: d, color: c.nodes[teamOf(d)]?.c, v: [d, teamOf(d), factOf(c, d, "Started"), factOf(c, d, "Finished"), factOf(c, d, "Work done"), factOf(c, d, "Design cost"), factOf(c, d, "Build cost"), factOf(c, d, "Cars it is fitted to")] })))] },
        ...(days.length > 1 ? [{ id: "course", label: "Course", blocks: [{ is: "lines" as const, title: `${part}: ${stat.toLowerCase()} of the newest finished design`, steps: true, x: days.map((d) => ({ label: fmtCell(d, "date"), short: d.slice(2, 7) })), y: { label: stat, f: "num" as const }, series: course }] }] : []),
        ...(cost.length ? [{ id: "cost", label: "Cost", blocks: [{ is: "bars" as const, f: "money" as const, title: "Design and build cost of the stored designs", keys: [{ name: "Design" }, { name: "Build" }], items: cost.map((r) => ({ label: name(c, r.t), node: r.t, color: c.nodes[r.t].c, v: r.v, text: `${r.l.length} designs` })) }] }] : []),
      ],
    };
  },
};

const facilities: ScreenDef = {
  id: "facilities", words: ["headquarters", "facilities", "buildings"], label: "Facilities", about: "Level and condition of every building of every constructor", group: "Operations", size: "wide",
  views: [["levels", "Levels"], ["condition", "Condition"], ["upgrades", "Upgrades"]],
  has: (c) => rowsOf(c, "facilities").length > 0,
  build(c) {
    const rows = rowsOf(c, "facilities");
    const kinds = [...new Set(rows.map((r) => String(r.at("facility"))))];
    const of = (t: number, k: string) => rows.find((r) => r.link("team") === t && r.at("facility") === k);
    const teams = teamsOf(c).filter((t) => rows.some((r) => r.link("team") === t)).sort((a, b) => sum(kinds.map((k) => num(of(b, k)?.at("level")) ?? 0)) - sum(kinds.map((k) => num(of(a, k)?.at("level")) ?? 0)));
    const top = Math.max(...rows.map((r) => num(r.at("level")) ?? 0));
    const matrix = (cell: (r: NonNullable<ReturnType<typeof of>>) => { t: string; tone: Tone; tip: string } | null, legend: [Tone, string][]): Block => ({ is: "matrix", corner: "Constructor", cols: kinds.map((k) => ({ label: k, short: k })), rows: teams.map((t) => ({ label: name(c, t), node: t, color: c.nodes[t].c })), cells: teams.map((t) => kinds.map((k) => { const r = of(t, k); const v = r ? cell(r) : null; return v ? { ...v, tip: `${name(c, t)}, ${k}: ${v.tip}`, node: t } : null; })), legend });
    const done = rowsOf(c, "upgrades").filter((r) => r.day != null).sort((a, b) => b.day! - a.day!);
    return {
      title: "Facilities", sub: "At the date of the save, the constructor with the most levels first", href: "/paddock/facilities", nodes: teams, refs: rows.map((r) => r.ref),
      views: [
        { id: "levels", label: "Levels", blocks: [matrix((r) => { const v = num(r.at("level")); return v == null ? null : { t: String(v), tone: heat(v, 0, top), tip: `level ${v}` }; }, [[1, "Low"], [5, "High"]])] },
        { id: "condition", label: "Condition", blocks: [matrix((r) => { const v = num(r.at("condition")); return v == null ? null : { t: `${Math.round(v * 100)}`, tone: heat(v, 0, 1), tip: `${Math.round(v * 100)}%` }; }, [[1, "Worn"], [5, "New"]])] },
        ...(done.length ? [{ id: "upgrades", label: "Upgrades", blocks: [table([C("Finished", "date"), C("Constructor", "node"), C("Facility", "text"), C("Level")], done.map((r) => ({ node: r.link("team"), color: c.nodes[r.link("team")]?.c, ref: r.ref, v: [r.at("date"), r.link("team"), r.at("facility"), r.at("level")] })))] }] : []),
      ],
    };
  },
};

const board: ScreenDef = {
  id: "objectives", words: ["board objectives", "objectives"], label: "Board objectives", about: "The championship place each board asks for, against the place held", group: "Operations",
  views: [["table", "Table"]],
  has: (c) => rowsOf(c, "objectives").length > 0,
  build(c, x) {
    const rows = [...rowsOf(c, "objectives")].sort((a, b) => Number(b.at("season")) - Number(a.at("season")) || (num(a.at("target")) ?? 99) - (num(b.at("target")) ?? 99));
    const at = (t: number, y: string) => { const s = seasonsRun(c).find((k) => yearOf(c, k) === y); return s == null ? null : (standings(c, s, "team", x.until).find((r) => r.key === t)?.position ?? null); };
    return {
      title: "Board objectives", sub: "What came of them is the game's own verdict", href: "/teams", nodes: [...new Set(rows.map((r) => r.link("team")))], refs: rows.map((r) => r.ref),
      views: [{ id: "table", label: "Table", blocks: [table([C("Season", "code"), C("Constructor", "node"), C("Asked for"), C("Place held"), C("Difference", "int", { signed: true, tip: "Asked for minus held; above zero is better" }), C("Outcome", "text")], rows.map((r) => { const h = at(r.link("team"), String(r.at("season"))); const t = num(r.at("target")); return { node: r.link("team"), color: c.nodes[r.link("team")]?.c, ref: r.ref, v: [r.at("season"), r.link("team"), t, h, h != null && t != null ? t - h : null, r.at("outcome")] }; }))] }],
    };
  },
};
export const FACTORY: ScreenDef[] = [car, development, finances, facilities, board];
export const TEAM = team;
