import { plain, takeNames } from "./ask";
import type { Core } from "./model";
import { readScreen, sayScreen, screenDef, screenOf } from "./screens";
import { seasonsAll, yearOf } from "./screens/base";

/**
 * Questions in everyday words and the window that answers them. The console tries these rules last, when a line is
 * neither a name nor a query, and always says which line it took it for. First match wins, so the narrow ones stand first.
 */
const RULES: [when: RegExp, line: string][] = [
  [/\b(would|could) have won\b|\b(old|other|different|another|under|with the) (points|scoring)\b|\bpoints (of|from|system|systems|scale)\b|\bwith (19|20)\d\d points\b/, "points systems"],
  [/\b(rain|raining|wet|safety cars?|vsc|weather)\b/, "rain and safety cars"],
  [/\b(youngest|oldest|how old|ages?|rookies?)\b/, "ages"],
  [/\b(title|championship|champion)\b.*\b(decided|clinch(ed)?|sealed|settled|close|closest|open|fight|battle|lead|win|won|lost)\b|\b(decided|clinch(ed)?|close|win|lose|leads?)\b.*\b(title|championship)\b|\b(can|could|able to) still\b|\bstill (win|catch)\b/, "title race"],
  [/\b(who leads|leader|leading|on top)\b/, "standings"],
  [/\b(worth|value|matter|matters|importan\w+)\b.*\b(pole|grid|qualifying|start)\b|\b(pole|grid|start)\b.*\b(worth|matters?|convert\w*|importan\w+)\b/, "grid value"],
  [/\b(shuffled?|chaotic|chaos|unpredictable|crazy|craziest|wildest|mixed up|turned around)\b/, "order changes"],
  [/\b(who beats|beats?|beaten|nemesis|head to heads?)\b/, "head to head"],
  [/\b(streaks?|in a row|consecutive|unbeaten|series|runs?)\b/, "streaks"],
  [/\b(in form|form|momentum|hot|on fire|recent|lately|last races)\b/, "form"],
  [/\b(dominan\w+|dominat\w+|one sided|balanced?|competitive|monopoly|how even)\b/, "balance of power"],
  [/\b(suits?|favou?rite|specialists?|street|which circuits?|which tracks?|where is|where does)\b/, "circuit form"],
  [/\b(strongest|greatest|goat|most skilled|power ranking|who is better|better driver)\b/, "elo rating"],
  [/\b(fastest|quickest|best|strongest) cars?\b/, "car performance"],
  [/\b(upgrades?|improved?|developed) (the )?car\b|\bnew parts\b/, "car development"],
  [/\b(reliab\w+|break(s|ing)? down|broke|failures?|unreliable)\b/, "reliability"],
  [/\b(expir\w+|out of contract|free agents?|transfers?|paid|earns?|highest salary)\b/, "market"],
  [/\b(rich|richest|budget|spends?|spent|money|profit|bankrupt)\b/, "finances"],
  [/\b(pit ?stops?|pit crews?|pitting)\b/, "pit crews"],
];

/** The line of the window that answers a question in everyday words, or null. */
export function meant(c: Core, line: string): string | null {
  const q = plain(line);
  const own = seasonsAll(c).map((s) => yearOf(c, s));
  const years = [...new Set([...q.matchAll(/\b(19|20)\d\d\b/g)].map((m) => m[0]).filter((y) => own.includes(y)))];
  const versus = years.length === 2 ? readScreen(c, `compare seasons ${years.join(" ")}`) : null;
  if (versus && screenOf(c, versus)) return sayScreen(c, versus);
  const { found, rest } = takeNames(c, q);
  // The names go first: "Red Bull" says nothing about a "red" anything.
  const hit = RULES.find(([when]) => when.test(rest)) ?? RULES.find(([when]) => when.test(q));
  if (!hit) return null;
  const def = screenDef(readScreen(c, hit[1])?.id ?? "");
  if (!def) return null;
  const year = def.season ? years[0] : undefined;
  const keys = def.takes ? found.flatMap((l) => l.filter((n) => def.takes!.kinds.includes(c.nodes[n].k)).slice(-1)).slice(0, def.takes.max) : [];
  const spec = readScreen(c, [hit[1], ...keys.map((n) => c.nodes[n].n), ...(year ? [year] : [])].join(" "));
  return spec && screenOf(c, spec) ? sayScreen(c, spec) : null;
}
