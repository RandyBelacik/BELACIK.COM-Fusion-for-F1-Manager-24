import { standings } from "@/lib/core/facts";
import type { Core } from "@/lib/core/model";
import { seasonsRun, teamOf } from "@/lib/core/screens/base";
import { cardOf, type ShareCard } from "./card";

export { cardOf };

export type Choice = { node: number; name: string };
/** Everyone of the own career who can stand beside a card: the order of the newest season first, then whoever raced before it. */
export function choicesOf(core: Core): { teams: Choice[]; drivers: Choice[] } {
  const list = (kind: "team" | "driver") => [...new Set(seasonsRun(core).toReversed().flatMap((s) => standings(core, s, kind).map((r) => r.key)))].map((node) => ({ node, name: core.nodes[node].n }));
  return { teams: list("team"), drivers: list("driver") };
}

/** Whom to put beside a card at first: the own constructor beside a constructor, its better driver beside a driver. */
export function ownFor(core: Core, like: ShareCard): number | null {
  const season = seasonsRun(core).at(-1);
  if (season == null) return null;
  const mine = core.career.playerTeam;
  if (like.kind === "team") return mine ?? standings(core, season, "team")[0]?.key ?? null;
  const drivers = standings(core, season, "driver");
  return (drivers.find((r) => teamOf(core, r.key, season) === mine) ?? drivers[0])?.key ?? null;
}

/** The entrant of the own career a card was made of, if it was. */
export function madeHere(core: Core, card: ShareCard, same: (a: ShareCard, b: ShareCard) => boolean): boolean {
  const node = core.nodes.findIndex((n) => n.k === card.kind && n.n === card.name);
  const own = node < 0 ? null : cardOf(core, node);
  return !!own && same(own, card);
}
