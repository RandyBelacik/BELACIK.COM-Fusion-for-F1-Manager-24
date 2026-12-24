import { fmtNumber, fmtPoints } from "@/lib/format";
import { statsOf, type ShareCard } from "./card";

export type FigureId = "titles" | "wins" | "podiums" | "points" | "best" | "perRace" | "streak" | "firstWin" | "season" | "races";
/** A figure a picture can carry. `label` stands below `value`. */
export type Figure = { id: FigureId; label: string; value: string };

/** Everything that can be said of a career in one number, the proudest first. What there is not yet is left out, so nobody has to show a dash. */
export function figuresOf(card: ShareCard): Figure[] {
  const s = statsOf(card);
  const many = (n: number, one: string, more: string) => (n === 1 ? one : more);
  const all: (Figure | false)[] = [
    s.titles > 0 && { id: "titles", value: fmtNumber(s.titles), label: many(s.titles, "title", "titles") },
    s.wins > 0 && { id: "wins", value: fmtNumber(s.wins), label: many(s.wins, "win", "wins") },
    s.podiums > 0 && { id: "podiums", value: fmtNumber(s.podiums), label: many(s.podiums, "podium", "podiums") },
    { id: "points", value: fmtPoints(s.points), label: many(s.points, "point", "points") },
    s.best != null && s.best > 1 && { id: "best", value: `P${s.best}`, label: s.bestTimes > 1 ? `best finish, ${s.bestTimes} times` : "best finish" },
    s.bestSeason != null && s.titles === 0 && { id: "season", value: `P${s.bestSeason.place}`, label: `best season, ${s.bestSeason.year}` },
    s.perRace != null && { id: "perRace", value: fmtNumber(s.perRace, 1), label: "points per race" },
    s.streak > 1 && { id: "streak", value: fmtNumber(s.streak), label: "races in a row in the points" },
    s.firstWin != null && { id: "firstWin", value: fmtNumber(s.firstWin), label: many(s.firstWin, "race to the first win", "races to the first win") },
    { id: "races", value: fmtNumber(s.races), label: many(s.races, "race", "races") },
  ];
  return all.filter((x) => x !== false);
}

/** The four chosen figures, or the first four there are; a choice of another career that does not exist here falls away. */
export function chosen(all: Figure[], ids: readonly FigureId[], most = 4): Figure[] {
  const own = all.filter((f) => ids.includes(f.id));
  return (own.length ? own : all).slice(0, most);
}

/** What goes with the picture into a chat. */
export function sentence(card: ShareCard, figures: Figure[]): string {
  return `${card.name} in F1 Manager 24, ${card.seasons[0].year}${card.seasons.length > 1 ? ` to ${card.seasons.at(-1)!.year}` : ""}: ${figures.map((f) => (f.id === "best" || f.id === "season" ? `${f.label} ${f.value}` : `${f.value} ${f.label}`)).join(", ")}.`;
}
