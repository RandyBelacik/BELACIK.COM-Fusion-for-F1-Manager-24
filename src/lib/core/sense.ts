import { ask, plain, suggest } from "./ask";
import { meant } from "./meant";
import type { Core, RecordRef } from "./model";
import { readScreen, sayScreen, screenOf } from "./screens";

/** What a line that is still being typed points at. The Core shows it before Enter is pressed. */
export type Sense = { /** The same for lines that mean the same. */ key: string; nodes: number[]; /** The thing meant most likely, or -1. */ best: number; refs: readonly RecordRef[]; /** In words, for the status line. */ says: string };

const MOST = 24;
/** Names first: every thing whose name begins with the letters. Otherwise the line is asked as it stands. */
export function sense(c: Core, line: string): Sense | null {
  const q = plain(line);
  if (q.length < 2) return null;
  const starts = (n: number) => [c.nodes[n].n, ...(c.nodes[n].a ?? [])].some((t) => { const p = plain(t); return p.startsWith(q) || p.split(" ").some((_, i, w) => w.slice(i).join(" ").startsWith(q)); });
  const named = suggest(c, line, MOST * 3).filter((n) => c.nodes[n].k !== "table" && starts(n)).slice(0, MOST);
  if (named.length) return { key: `n${named.join()}`, nodes: named, best: named[0], refs: [], says: named.length === 1 ? c.nodes[named[0]].n : `${named.length === MOST ? `${MOST} or more` : named.length} names, first ${c.nodes[named[0]].n}` };
  const window = readScreen(c, line);
  const asked = window ? null : ask(c, line, true);
  if (!asked || asked.kind === "miss") {
    // A window, by its words or by a question that one answers: what it is about lights up before it opens.
    const spec = window ?? (q.length > 5 ? readScreen(c, meant(c, line) ?? "") : null);
    const sc = spec && screenOf(c, spec);
    if (!sc || !(sc.nodes?.length || sc.refs?.length)) return null;
    return { key: `w${sayScreen(c, spec)}`, nodes: (sc.nodes ?? []).slice(0, MOST), best: -1, refs: sc.refs ?? [], says: `Window: ${sc.title}` };
  }
  const a = asked;
  if (a.kind === "node" && a.focus != null) return { key: `n${a.focus}`, nodes: [a.focus], best: a.focus, refs: [], says: c.nodes[a.focus].n };
  if (!a.nodes.length && !a.refs.length) return null;
  return { key: `a${a.title}${a.refs.length}${a.nodes.join()}`, nodes: a.nodes, best: a.nodes[0] ?? -1, refs: a.refs, says: a.value ? `${a.title}: ${a.value}` : a.title };
}
