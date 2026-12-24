import { usualOf } from "@/lib/context";

const EVERY = "entire career";
/**
 * The windows of the Core that show what a page shows. Every page of the application has its place there, so that
 * nobody has to look for it a second time. Null: the page is about files or settings.
 */
const PLACES: [RegExp, (id: string, year: string) => string][] = [
  [/^\/dashboard$/, (_, y) => (y === EVERY ? `overview;standings ${y};race` : `standings ${y};race ${y};results grid ${y}`)],
  [/^\/poster$/, (_, y) => (y === EVERY ? "poster" : `poster ${y}`)],
  [/^\/log$/, (_, y) => `season log ${y}`],
  [/^\/seasons$/, () => "overview"],
  [/^\/seasons\/(\d+)$/, (_, y) => `standings ${y};results grid ${y}`],
  [/^\/races$/, (_, y) => `calendar ${y}`],
  [/^\/races\/(\d+)$/, (id) => `race @race:${id}`],
  [/^\/drivers$/, () => "overview view=drivers"],
  [/^\/drivers\/(\d+)$/, (id, y) => (y === EVERY ? `career @driver:${id}` : `driver @driver:${id} ${y}`)],
  [/^\/teams$/, (_, y) => `standings constructors ${y}`],
  [/^\/teams\/(\d+)$/, (id, y) => (y === EVERY ? `career @team:${id}` : `constructor @team:${id} ${y}`)],
  [/^\/before$/, () => "before the career"],
  [/^\/analysis$/, (_, y) => `analysis ${y}`],
  [/^\/qualifying$/, (_, y) => `qualifying ${y}`],
  [/^\/reliability$/, (_, y) => `reliability ${y}`],
  [/^\/compare\/drivers$/, (_, y) => `compare ${y}`],
  [/^\/compare\/teams$/, (_, y) => `compare teams ${y}`],
  [/^\/compare\/seasons$/, () => "compare seasons"],
  [/^\/patterns$/, (_, y) => y === EVERY ? `elo rating;title race ${y};head to head;grid value` : `elo rating ${y};title race ${y};head to head ${y};grid value`],
  [/^\/compare\/saves$/, () => "compare saves"],
  [/^\/career$/, () => "career states"],
  [/^\/car$/, () => "car values"],
  [/^\/paddock\/market$/, () => "market"],
  [/^\/paddock\/finances$/, () => "finances"],
  [/^\/paddock\/development$/, () => "car development"],
  [/^\/paddock\/facilities$/, () => "headquarters"],
  [/^\/paddock\/pit-stops$/, (_, y) => `pit crews ${y}`],
];
/** `year`: the season the page shows, or null; then it is about the whole career where that is its usual reach or `every` was chosen. */
export function placeOf(pathname: string, year: number | null, every = false): string | null {
  const reach = year != null ? String(year) : every || usualOf(pathname) === "all" ? EVERY : "";
  for (const [path, line] of PLACES) {
    const m = path.exec(pathname);
    if (m) return line(m[1] ?? "", reach).replace(/\s+(?=;|$)/g, "").replace(/ {2,}/g, " ");
  }
  return /^\/data\/(explorer|coverage)$/.test(pathname) ? "" : null;
}
/** The address of the Core for a page: its windows, or for the pages about the save the shape of its fields. */
export function coreHref(pathname: string, year: number | null, every = false): string | null {
  const line = placeOf(pathname, year, every);
  return line == null ? null : line ? `/core?open=${encodeURIComponent(line)}` : "/core?form=archive";
}
