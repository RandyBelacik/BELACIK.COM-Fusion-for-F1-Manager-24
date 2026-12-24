import type { ShareScene } from "@/components/stage/share-light";
import { SERIES_COLORS } from "@/components/charts/palette";
import { resolveSeriesColors } from "@/lib/color";
import { duelOf, totalsOf } from "@/lib/share/beside";
import type { ShareCard } from "@/lib/share/card";

/** White, grey and black: as light they all look the same. */
const plain = (hex: string) => { const n = parseInt(hex.slice(1), 16); const l = [n >> 16, (n >> 8) & 255, n & 255]; return Math.max(...l) - Math.min(...l) < 36; };
const VIVID = SERIES_COLORS.filter((c) => c !== "#806870");
/** A colour for each card: its own, and another one where two could not be told apart. */
export function coloursOf(cards: ShareCard[]): string[] {
  if (cards.length === 1) return [cards[0].color ?? "#a89db0"];
  const first = cards.findIndex((c) => c.color && plain(c.color));
  return resolveSeriesColors(cards.map((c, i) => ({ color: c.color && plain(c.color) && i !== first ? null : c.color })), VIVID).colors;
}

/** What the picture is painted from. */
export function sceneOf(cards: ShareCard[], colours: string[], n: number): ShareScene {
  const totals = cards.map(totalsOf);
  // Over the same number of races both rings are whole; beyond the shorter career they grow with the longer one.
  const slots = cards.length === 1 ? cards[0].races.length : Math.max(n, Math.min(...cards.map((c) => c.races.length)));
  const most = Math.max(1, ...totals.map((t) => t[Math.min(slots, t.length) - 1] ?? 0));
  return {
    slots, n,
    rings: cards.map((c, i) => {
      let from = 0;
      return { color: colours[i], races: c.races.slice(0, slots), seasons: c.seasons.map((s) => { const at = from; from += s.races; return { from: at, to: from - 1, year: s.year, place: s.place, champion: s.done && s.place === 1 }; }) };
    }),
    // Measured against all the points of the better one, so a close fight looks close; bent, so that a small lead can be seen and a huge one still fits.
    gap: cards.length === 2 ? duelOf(cards[0], cards[1]).gap.map((g) => Math.tanh((g / most) * 2.4)) : null,
    ahead: cards.length > 2 ? Array.from({ length: Math.min(...totals.map((t) => t.length)) }, (_, i) => { const now = totals.map((t) => t[i]); const top = Math.max(...now); return now.filter((v) => v === top).length === 1 ? now.indexOf(top) : -1; }) : null,
  };
}

/** What the picture means, in one or two sentences. */
export const readsOf = (cards: ShareCard[]) =>
  cards.length === 1 ? "Every loop is a race, clockwise by date from the gap at the back. The better the place, the wider the loop. The strongest lines are wins, orange was not classified."
    : cards.length === 2 ? "Every loop is a race, in the same direction in both rings. Where the light of the two meets says who had more points by then: the further it is pushed towards one of them, the further that one was behind."
      : "Every ring is a career, every loop a race, and the same direction is the same race. The better the place, the wider the loop. A white bead lies on whoever was ahead.";
