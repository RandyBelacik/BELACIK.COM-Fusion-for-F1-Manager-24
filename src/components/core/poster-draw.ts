import type { DesignId, PosterData } from "@/lib/core/poster";
import { bloom, grain } from "@/components/stage/light";
import { circuits, city, climb, duel, letters, pulse, type Hit, type More } from "./poster-designs";
import { flat, pressOf, prime, words, type Box, type Fonts, type GroundId, type LightId, type WordsId } from "./poster-kit";
import { aurora, helix, iris, orbits, wings } from "./poster-grand";
import { flag, grid, prism, ribbon, stars, tread } from "./poster-trackside";
import { spiral, stamps, vinyl } from "./poster-more";
import { barcode, peaks, score, seal as sealed, seeds } from "./poster-new";
import { wheel } from "./poster-wheel";

/** Sizes a picture to share can take, in the units it is drawn in. */
export const FORMATS = [
  { id: "portrait", label: "4:5", says: "Portrait, for a post", w: 1080, h: 1350 },
  { id: "square", label: "1:1", says: "Square", w: 1080, h: 1080 },
  { id: "phone", label: "9:16", says: "Wallpaper of a phone", w: 1080, h: 1920 },
  { id: "wide", label: "16:9", says: "Wallpaper of a screen", w: 1920, h: 1080 },
] as const;
export type FormatId = (typeof FORMATS)[number]["id"];
/** A poster is also printed, and stands behind a wide screen or at the head of a page. */
export const SHEETS = [
  ...FORMATS,
  { id: "print", label: "A3", says: "To print, any size of the A series", w: 1080, h: 1527 },
  { id: "ultra", label: "21:9", says: "Wallpaper of a wide screen", w: 2520, h: 1080 },
  { id: "banner", label: "3:1", says: "Head of a page or a channel", w: 1800, h: 600 },
] as const;
export type SheetId = (typeof SHEETS)[number]["id"];
export type Ink = { paper: boolean } & Fonts;

export type Made = { design: DesignId; ground: GroundId; light: LightId; words: WordsId; /** What stands under the name. */ sub: string; figures: [string, string][]; more: More };

/** Designs that are as high as they are wide: in a wide picture the words stand beside them. */
const compact = (d: DesignId, p: PosterData) => d === "wheel" || d === "spiral" || d === "vinyl" || d === "seeds" || d === "iris" || d === "wings" || d === "orbits" || d === "tread" || (d === "circuits" && p.kind === "race");

/**
 * Draws a poster and gives what tells which slot stands at a point of it. `grow`: how much of it has been drawn, 0 to 1. `at`: the slot
 * pointed at, or -1. `seal`: the drawing alone, for a small picture; without a ground it stands on whatever is behind it.
 */
export function drawPoster(ctx: CanvasRenderingContext2D, w: number, h: number, p: PosterData, m: Made, fonts: Fonts, { grow = 1, at = -1, seal = false }: { grow?: number; at?: number; seal?: boolean | "bare" } = {}): Hit {
  const k = pressOf(ctx, w, h, p, m.ground, m.light, fonts, grow, at);
  const { u } = k;
  ctx.save();
  if (seal === "bare") ctx.clearRect(0, 0, w, h); else prime(k);
  const phone = h / w > 1.6;
  const line = k.wide && !compact(m.design, p);
  const side = (seal ? 34 : k.wide ? 84 : 72) * u;
  const beside = k.wide && !line && m.words !== "none" && !seal;
  // A phone lays its clock over the top and its buttons over the foot.
  const room: Box = { left: side, right: beside ? w * 0.4 : w - side, top: (phone && !seal ? 230 : seal ? 34 : 64) * u, base: h - (phone && !seal ? 150 : seal ? 34 : 60) * u };
  const given = { sub: m.sub, figures: m.figures, line, named: m.design === "letters" };
  const mode = seal ? "none" : m.words;
  const top = words(k, room, mode, { ...given, dry: true });
  const art: Box = beside ? { left: w * 0.43, right: w - side * 0.6, top: 44 * u, base: h - 44 * u } : { left: side, right: w - side, top: room.top, base: mode === "none" ? room.base : top - (line ? 34 : 52) * u };
  const hit = (() => {
    switch (m.design) {
      case "city": return city(k, art);
      case "letters": return letters(k, art);
      case "circuits": return circuits(k, art);
      case "pulse": return m.more.crowd?.length ? pulse(k, { ...art, left: art.left + (seal ? 0 : 44 * u) }, m.more.crowd) : wheel(k, art, !!seal);
      case "duel": return m.more.fight ? duel(k, art, m.more.fight) : wheel(k, art, !!seal);
      case "spiral": return spiral(k, art);
      case "vinyl": return vinyl(k, art);
      case "stamps": return stamps(k, art);
      case "score": return score(k, art);
      case "barcode": return barcode(k, art);
      case "seeds": return seeds(k, art);
      case "peaks": return peaks(k, art);
      case "iris": return iris(k, art);
      case "aurora": return aurora(k, art);
      case "helix": return helix(k, art);
      case "flag": return flag(k, art);
      case "tread": return tread(k, art);
      case "grid": return grid(k, art);
      case "stars": return stars(k, art);
      case "ribbon": return ribbon(k, art);
      case "prism": return prism(k, art);
      case "orbits": return orbits(k, art);
      case "wings": return wings(k, art);
      case "seal": return sealed(k, art);
      case "climb": return m.more.climb?.lines.length ? climb(k, art, m.more.climb) : wheel(k, art, !!seal);
      default: return wheel(k, art, !!seal);
    }
  })();
  flat(k);
  if (!seal && !k.ink.paper && m.ground !== "colour") { bloom(ctx.canvas, ctx, 0.3); grain(ctx); }
  words(k, room, mode, given);
  ctx.restore();
  return hit;
}
