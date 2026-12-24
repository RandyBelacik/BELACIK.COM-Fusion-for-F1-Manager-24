import { bestFlags, type Better } from "@/lib/analytics/best";
import { DASH, fmtNumber, fmtPoints, nPoints } from "@/lib/format";
import { codeIn, statsOf, type CardStats, type ShareCard } from "./code";
import { chosen, figuresOf as saidOf, type Figure } from "./figures";

/** How many cards can stand beside each other. */
export const MOST_CARDS = 4;

/** The codes in what somebody pasted: a link to one card, or to several, joined by a dot. */
export const codesIn = (pasted: string): string[] => codeIn(pasted).split(".").filter(Boolean).slice(0, MOST_CARDS);

/**
 * The same card twice: the same name with the same races, out of the same save. The line above the name says nothing about that, because
 * whoever shares a career can write there what they like.
 */
export const sameCard = (a: ShareCard, b: ShareCard) => a.name === b.name && (a.career === b.career || (a.asOf === b.asOf && a.records === b.records)) && a.kind === b.kind && a.races.length === b.races.length && a.races.every((r, i) => r.points === b.races[i].points && r.places.join() === b.races[i].places.join());

const tidy = (n: number) => Math.round(n * 100) / 100;
/** Points after each race, all of them so far. */
export function totalsOf(card: ShareCard): number[] {
  let sum = 0;
  return card.races.map((r) => (sum = tidy(sum + r.points)));
}

export type Duel = {
  /** Points the first is ahead after each race both have run; less than nothing when the second is. */
  gap: number[];
  /** Races after which somebody else was ahead than before, counted from 1. A tie in between changes nothing. */
  changes: number[];
  /** After how many races each was ahead, and after how many they were level. */
  led: [number, number];
  level: number;
};
/** Two cards race by race: the first race of the one beside the first race of the other. */
export function duelOf(a: ShareCard, b: ShareCard, n = Infinity): Duel {
  const [x, y] = [totalsOf(a), totalsOf(b)];
  const gap = x.slice(0, Math.min(n, x.length, y.length)).map((v, i) => tidy(v - y[i]));
  const changes: number[] = [];
  let before = 0;
  gap.forEach((g, i) => {
    const now = Math.sign(g);
    if (now && before && now !== before) changes.push(i + 1);
    if (now) before = now;
  });
  return { gap, changes, led: [gap.filter((g) => g > 0).length, gap.filter((g) => g < 0).length], level: gap.filter((g) => g === 0).length };
}

export type SeasonLine = { year: number; place: number | null; done: boolean; races: number; points: number; wins: number };
/** The seasons of a card with what its races add up to. */
export function seasonLines(card: ShareCard): SeasonLine[] {
  let from = 0;
  return card.seasons.map((s) => {
    const list = card.races.slice(from, (from += s.races));
    return { year: s.year, place: s.place, done: s.done, races: s.races, points: tidy(list.reduce((n, r) => n + r.points, 0)), wins: list.filter((r) => r.places[0] === 1).length };
  });
}

/** Whether a figure can say who is ahead: every card counts the same number of races, and all are drivers or all constructors. */
export function matched(cards: ShareCard[], n: number) {
  return { kind: cards.every((c) => c.kind === cards[0]?.kind), length: cards.every((c) => Math.min(n, c.races.length) === Math.min(n, cards[0].races.length)) };
}

export type FigureCell = { text: string; note?: string; best: boolean };
export type FigureRow = { id: string; label: string; cells: FigureCell[] };
type Rule = { id: string; label: string; of: (s: CardStats, c: ShareCard) => number | null; show: (v: number, s: CardStats) => string; note?: (s: CardStats) => string | undefined; better: Better; /** What stands there without a value. */ none?: string; /** Holds also when one has raced longer. */ rate?: boolean };
const RULES: Rule[] = [
  { id: "points", label: "Points", of: (s) => s.points, show: (v) => fmtPoints(v), better: "high" },
  { id: "perRace", label: "Points per race", of: (s) => s.perRace, show: (v) => fmtNumber(v, 1), better: "high", rate: true },
  { id: "wins", label: "Wins", of: (s) => s.wins, show: String, better: "high" },
  { id: "podiums", label: "Podiums", of: (s) => s.podiums, show: String, better: "high" },
  { id: "best", label: "Best finish", of: (s) => s.best, show: (v) => `P${v}`, note: (s) => (s.best == null ? undefined : s.bestTimes === 1 ? "once" : `${s.bestTimes} times`), better: "low" },
  { id: "firstPoints", label: "Races to the first points", of: (s) => s.firstPoints, show: String, better: "low", none: "not yet", rate: true },
  { id: "firstPodium", label: "Races to the first podium", of: (s) => s.firstPodium, show: String, better: "low", none: "not yet", rate: true },
  { id: "firstWin", label: "Races to the first win", of: (s) => s.firstWin, show: String, better: "low", none: "not yet", rate: true },
  { id: "streak", label: "Races in a row in the points", of: (s) => s.streak, show: String, better: "high" },
  // Before a season is over nobody can have won one.
  { id: "titles", label: "Titles", of: (s) => (s.bestSeason ? s.titles : null), show: String, better: "high" },
  { id: "bestSeason", label: "Best season", of: (s) => s.bestSeason?.place ?? null, show: (v) => `P${v}`, note: (s) => (s.bestSeason ? String(s.bestSeason.year) : undefined), better: "low" },
];

/** The figures of all cards after `n` races. The best of a row is marked only where the values can be compared. */
export function figuresOf(cards: ShareCard[], n: number): FigureRow[] {
  const stats = cards.map((c) => statsOf(c, n));
  const same = matched(cards, n);
  return RULES.map((r) => {
    const values = stats.map((s, i) => r.of(s, cards[i]));
    // Over the same number of races, whoever has not done it is behind whoever has. Otherwise it may only be too early.
    const asked = r.none && same.length ? values.map((v) => v ?? n + 1) : values;
    const flags = same.kind && (same.length || (r.rate && values.every((v) => v != null))) ? bestFlags(asked, r.better) : values.map(() => false);
    return { id: r.id, label: r.label, cells: values.map((v, i) => ({ text: v == null ? (r.none ?? DASH) : r.show(v, stats[i]), note: r.note?.(stats[i]), best: flags[i] && v != null })) };
  });
}

const NOT_YET: Partial<Record<Figure["id"], Omit<Figure, "id">>> = { titles: { value: "0", label: "titles" }, wins: { value: "0", label: "wins" }, podiums: { value: "0", label: "podiums" }, season: { value: DASH, label: "best season" }, best: { value: DASH, label: "best finish" } };
/** The figures the picture of a card carries unless others are chosen, after `n` races. Which ones they are is a matter of the whole career, so they stay where they are while the races run. */
export function proudest(card: ShareCard, n: number): Figure[] {
  const now = saidOf({ ...card, races: card.races.slice(0, n) });
  return chosen(saidOf(card), []).map((f) => now.find((x) => x.id === f.id) ?? { id: f.id, ...(NOT_YET[f.id] ?? { value: DASH, label: f.label }) });
}
/** What stands above the name on a card: a text of its sender, or nothing. */
export const lineOf = (card: ShareCard) => (card.career === card.name ? "" : card.career);

/** What the cards do not have in common, said once. */
export function differences(cards: ShareCard[], n: number): string[] {
  const same = matched(cards, n);
  return [
    !same.kind && "A driver scores with one car and a constructor with two, so nobody is marked as better.",
    same.kind && !same.length && "The careers are not equally long, so only rates and firsts are marked.",
    cards.some((c) => c.demo) && (cards.length === 1 ? "This is the demo career. Its drivers and results are made up." : "One of them is the demo career. Its drivers and results are made up."),
  ].filter((x) => typeof x === "string");
}

/** Letters that run from the right would turn the figures beside them around, so such a name is closed in. */
const plainName = (s: string) => (/[\u0590-\u08ff\ufb1d-\ufefc]/.test(s) ? `\u2068${s}\u2069` : s);

/** A name of at most `most` letters. */
const short = (s: string, most: number) => ([...s].length > most ? `${[...s].slice(0, most - 1).join("").trimEnd()}…` : s);

/** Who is ahead after `n` races, and by how much. `most` is for places with little room. */
export function verdict(cards: ShareCard[], n: number, most = 60): string {
  const list = cards.map((c) => ({ name: plainName(short(c.name, most)), points: statsOf(c, n).points })).sort((a, b) => b.points - a.points);
  if (list.length < 2) return "";
  const gap = tidy(list[0].points - list[1].points);
  return gap ? `${list[0].name} is ${nPoints(gap)} ahead` : `Level on ${nPoints(list[0].points)}`;
}

/** The comparison in a few lines for a chat. */
export function resultText(cards: ShareCard[], n: number): string {
  const stats = cards.map((c) => statsOf(c, n));
  const same = matched(cards, n).length;
  const line = (label: string, f: (s: CardStats) => string) => `${label}: ${stats.map(f).join(" : ")}`;
  return [
    `${cards.map((c) => plainName(c.name)).join(" against ")}, ${same ? `after ${stats[0].races === 1 ? "the first race" : `${stats[0].races} races each`}` : "whole careers"}`,
    line("Points", (s) => fmtPoints(s.points)),
    line("Wins", (s) => String(s.wins)),
    line("Podiums", (s) => String(s.podiums)),
    same ? `${verdict(cards, n)}. BELACIK.COM Fusion` : `${line("Points per race", (s) => fmtNumber(s.perRace, 1))}. BELACIK.COM Fusion`,
  ].join("\n");
}
