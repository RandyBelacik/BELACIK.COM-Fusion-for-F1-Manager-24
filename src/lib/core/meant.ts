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
  [/\b(posters?|wallpaper|portrait|art)\b/, "poster"],
  [/\b(season log|logbook|diary|week by week|weekend by weekend)\b/, "season log"],
  [/\b(entire|whole|full|complete) (career|history|story)\b|\b(career|story|biography) of\b/, "entire career"],
  [/\b(lap records?|fastest laps? (at|on|of)|track records?|circuit records?)\b/, "lap records view=laps"],
  [/\b(hat ?tricks?|perfect weekends?|grand slams?|one ?twos?|front rows?)\b/, "perfect weekends"],
  [/\b(closest finish(es)?|photo finish|winning margins?|biggest win|how far ahead|smallest gap)\b/, "winning margins"],
  [/\b(rivals?|rivalry|rivalries|arch ?enem(y|ies))\b/, "rivalries"],
  [/\b(overtakes?|overtakers?|overtaking|passes|defends?|defending|defen[cs]es?|racecraft)\b/, "racecraft"],
  [/\b((first|second|other) half|after the summer|summer break|two halves|came alive|faded?)\b/, "two halves"],
  [/\b(countr(y|ies)|nations?|nationalit(y|ies)|which flag)\b/, "nations"],
  [/\b(first|last|latest|maiden) (win|wins|race|start|title|grand prix)\b|\bdebuts?\b/, "lifetime records view=firsts"],
  [/\b(titles|championships|lifetime|in total|world champions?)\b|\b(most|how many) (title|times champion)\b/, "lifetime records"],
  [/\b(best|greatest|strongest|most dominant) seasons?\b/, "record book view=seasons"],
  [/\b(records?|most (titles|wins|podiums|poles)|hall of fame|all ?time)\b.*\b(held|holds?|holder|book|ever|broken|all ?time)\b|\b(record book|hall of fame)\b/, "record book"],
  [/\b(rain|raining|wet|safety cars?|vsc|weather)\b/, "rain and safety cars"],
  [/\b(youngest|oldest|how old|ages?|rookies?)\b/, "ages"],
  [/\b(title|championship|champion)\b.*\b(decided|clinch(ed)?|sealed|settled|close|closest|open|fight|battle|lead|win|won|lost)\b|\b(decided|clinch(ed)?|close|win|won|lose|leads?)\b.*\b(title|championship)\b|\b(can|could|able to) still\b|\bstill (win|catch)\b/, "title race"],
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
