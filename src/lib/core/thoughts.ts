import { kindOf } from "./earlier";
import { results } from "./facts";
import type { Core, RecordRef } from "./model";
import { newsOf } from "./news";
import { signals, type Signal } from "./signals";

/** A finding the Core shows by itself; `why` says what the person did that brought it to the front. `own`: it is made for them and stands in no list. */
export type Thought = Signal & { why?: string; own?: boolean };

const [LAST, MOST] = [5, 6];
/** What is new about one driver or constructor: how the last races went, and the nearest mark. The same rules as the list of those that are followed. */
function about(c: Core, i: number, why: string): Thought[] {
  const n = newsOf(c, i);
  if (!n) return [];
  const team = kindOf(c, i) === "team";
  const races = new Set(n.last.map((x) => x.race));
  const refs: RecordRef[] = results(c).filter((r) => (team ? r.teamId : r.driverId) === i && races.has(r.raceId) && r.session === "race").map((r) => r.ref);
  const key = `${c.nodes[i].k}${c.nodes[i].id}`;
  const out: Thought[] = [];
  if (n.last.length === LAST) out.push({ id: `last-${key}`, title: `${n.name}, the last ${LAST} races`, value: n.last.map((x) => x.text).join(" "), text: `${n.points.toLocaleString("en-GB")} points in ${n.year}${n.place ? `, P${n.place} in the championship` : ""}`, nodes: [i], refs, rule: `The newest ${LAST} main races, the oldest first${team ? "; of two cars the better one" : ""}.`, why, own: true });
  if (n.next && n.next.missing <= Math.max(3, n.next.mark * 0.1)) out.push({ id: `mark-${key}`, title: `${n.name}, near a mark`, value: `${n.next.missing.toLocaleString("en-GB")} to go`, text: `Until ${n.next.text}`, nodes: [i], refs, rule: "The next round number that is no more than a tenth away.", why, own: true });
  return out;
}

/**
 * What the Core goes through while nobody asks it anything. First what has to do with those the person follows, then with those opened
 * last, then every other finding. What was shown before comes after what was not.
 */
export function thoughtsOf(c: Core, followed: readonly number[], opened: readonly number[], shown: ReadonlySet<string>): Thought[] {
  const all = signals(c).filter((s) => s.refs.length);
  const person = (i: number) => c.nodes[i]?.k === "driver" || c.nodes[i]?.k === "team";
  const close = [...followed.map((i) => [i, `Because you follow ${c.nodes[i].n}`] as const), ...opened.filter((i) => person(i) && !followed.includes(i)).slice(0, MOST).map((i) => [i, `Because you opened ${c.nodes[i].n}`] as const)];
  const out = new Map<string, Thought>();
  const add = (t: Thought) => void (out.has(t.id) || out.set(t.id, t));
  for (const [i, why] of close) {
    about(c, i, why).forEach(add);
    all.filter((s) => s.nodes.includes(i)).forEach((s) => add({ ...s, why }));
  }
  all.forEach(add);
  const list = [...out.values()];
  // One after the other about somebody else, so that nobody is spoken of three times in a row.
  const lanes = [...Map.groupBy(list, (t) => t.why ?? "").entries()].sort((a, b) => Number(!a[0]) - Number(!b[0])).map(([, l]) => l);
  const mixed: Thought[] = [];
  for (let k = 0; mixed.length < list.length; k++) for (const l of lanes) if (l[k]) mixed.push(l[k]);
  return [...mixed.filter((t) => !shown.has(t.id)), ...mixed.filter((t) => shown.has(t.id))];
}
