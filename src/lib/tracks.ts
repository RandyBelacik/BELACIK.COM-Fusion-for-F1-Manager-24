import { CIRCUITS } from "@/lib/core/geo";

/**
 * Circuits recognised by their name. The game has 26; mods bring others, and a save says no more of them than a name. What
 * such a name means here is written down once: the circuit, its race, its country, and through CIRCUITS its outline and place.
 */
export type Track = { circuit: string; event: string; country: string };
/** An outline to draw, and the place in degrees of longitude and latitude. */
export type Outline = { at: [number, number]; path: string; /** From f1-circuits-svg (CC BY 4.0) instead of f1-circuits (MIT). */ cc?: true };

/**
 * Circuit, race (without "Grand Prix"), country, and the names it goes by. A name before the semicolon says enough wherever it
 * stands; a town or a country after it only counts when nothing else is said, because it can have another circuit as well.
 */
const ROWS: [circuit: string, event: string, country: string, names: string, old?: [until: number, circuit: string]][] = [
  // The circuits of the game.
  ["Albert Park", "Australian", "Australia", "albert park, melbourne; australia, australian"],
  ["Bahrain International Circuit", "Bahrain", "Bahrain", "bahrain, sakhir"],
  ["Shanghai International Circuit", "Chinese", "China", "shanghai; china, chinese"],
  ["Baku City Circuit", "Azerbaijan", "Azerbaijan", "baku; azerbaijan"],
  ["Circuit de Barcelona-Catalunya", "Spanish", "Spain", "catalunya, montmelo, barcelona catalunya; barcelona, spain, spanish"],
  ["Circuit de Monaco", "Monaco", "Monaco", "monaco, monte carlo"],
  ["Circuit Gilles Villeneuve", "Canadian", "Canada", "gilles villeneuve, montreal; villeneuve, canada, canadian"],
  ["Circuit Paul Ricard", "French", "France", "paul ricard, le castellet; france, french"],
  ["Red Bull Ring", "Austrian", "Austria", "red bull ring, spielberg, a1 ring; austria, austrian"],
  ["Silverstone Circuit", "British", "United Kingdom", "silverstone; great britain, british"],
  ["Jeddah Corniche Circuit", "Saudi Arabian", "Saudi Arabia", "jeddah; saudi arabia, saudi arabian"],
  ["Hungaroring", "Hungarian", "Hungary", "hungaroring, budapest; hungary, hungarian"],
  ["Circuit de Spa-Francorchamps", "Belgian", "Belgium", "spa, francorchamps, spa francorchamps; belgium, belgian", [1978, "Spa-Francorchamps until 1970"]],
  ["Monza", "Italian", "Italy", "monza; italy, italian"],
  ["Marina Bay Street Circuit", "Singapore", "Singapore", "marina bay, singapore"],
  ["Sochi Autodrom", "Russian", "Russia", "sochi; russia, russian"],
  ["Suzuka", "Japanese", "Japan", "suzuka; japan, japanese"],
  ["Autódromo Hermanos Rodríguez", "Mexico City", "Mexico", "hermanos rodriguez; mexico, mexican"],
  ["Circuit of the Americas", "United States", "United States", "cota, austin; americas"],
  ["Interlagos", "São Paulo", "Brazil", "interlagos, jose carlos pace, carlos pace; sao paulo, brazil, brazilian"],
  ["Yas Marina Circuit", "Abu Dhabi", "United Arab Emirates", "yas marina, yas island; abu dhabi"],
  ["Miami International Autodrome", "Miami", "United States", "miami, miami gardens"],
  ["Zandvoort", "Dutch", "Netherlands", "zandvoort; netherlands, dutch"],
  ["Imola", "Emilia Romagna", "Italy", "imola, enzo e dino ferrari, dino ferrari, emilia romagna; san marino"],
  ["Las Vegas Strip Circuit", "Las Vegas", "United States", "las vegas, vegas"],
  ["Lusail International Circuit", "Qatar", "Qatar", "lusail, losail, qatar"],
  // Circuits that a mod can bring: all others that have held a race of the world championship.
  ["Algarve International Circuit", "Portuguese", "Portugal", "algarve, portimao; portugal, portuguese"],
  ["Istanbul Park", "Turkish", "Turkey", "istanbul, istanbul park; turkey, turkiye, turkish"],
  ["Hockenheimring", "German", "Germany", "hockenheim, hockenheimring; germany, german", [2001, "Hockenheimring until 2001"]],
  ["Nürburgring", "German", "Germany", "nurburgring, nurburg, eifel", [1983, "Nordschleife"]],
  ["Sepang International Circuit", "Malaysian", "Malaysia", "sepang; kuala lumpur, malaysia, malaysian"],
  ["Korea International Circuit", "Korean", "South Korea", "yeongam; korea, korean, south korea"],
  ["Buddh International Circuit", "Indian", "India", "buddh; noida, greater noida, new delhi, india, indian"],
  ["Mugello", "Tuscan", "Italy", "mugello, scarperia; tuscany, tuscan"],
  ["Madring", "Spanish", "Spain", "madring, ifema; madrid"],
  ["Kyalami", "South African", "South Africa", "kyalami; south africa, south african"],
  ["Autódromo Oscar y Juan Gálvez", "Argentine", "Argentina", "buenos aires, oscar y juan galvez, juan y oscar galvez, galvez; argentina, argentine, argentinian"],
  ["Magny-Cours", "French", "France", "magny cours, nevers"],
  ["Fuji Speedway", "Japanese", "Japan", "fuji, oyama"],
  ["Indianapolis Motor Speedway", "United States", "United States", "indianapolis, indy"],
  ["Valencia Street Circuit", "European", "Spain", "valencia"],
  ["Brands Hatch", "British", "United Kingdom", "brands hatch"],
  ["Donington Park", "European", "United Kingdom", "donington"],
  ["Autódromo do Estoril", "Portuguese", "Portugal", "estoril"],
  ["Circuito de Jerez", "Spanish", "Spain", "jerez"],
  ["Circuito del Jarama", "Spanish", "Spain", "jarama"],
  ["Montjuïc", "Spanish", "Spain", "montjuic"],
  ["Pedralbes", "Spanish", "Spain", "pedralbes"],
  ["Jacarepaguá", "Brazilian", "Brazil", "jacarepagua, nelson piquet; rio de janeiro"],
  ["Adelaide Street Circuit", "Australian", "Australia", "adelaide"],
  ["Watkins Glen International", "United States", "United States", "watkins glen"],
  ["Long Beach", "United States West", "United States", "long beach"],
  ["Detroit Street Circuit", "Detroit", "United States", "detroit"],
  ["Phoenix Street Circuit", "United States", "United States", "phoenix"],
  ["Fair Park", "Dallas", "United States", "fair park, dallas"],
  ["Caesars Palace", "Caesars Palace", "United States", "caesars palace"],
  ["Sebring International Raceway", "United States", "United States", "sebring"],
  ["Riverside International Raceway", "United States", "United States", "riverside"],
  ["Mosport Park", "Canadian", "Canada", "mosport, canadian tire motorsport park"],
  ["Circuit Mont-Tremblant", "Canadian", "Canada", "mont tremblant, tremblant"],
  ["Okayama International Circuit", "Pacific", "Japan", "okayama, aida, ti circuit aida"],
  ["Dijon-Prenois", "French", "France", "dijon, prenois, dijon prenois"],
  ["Circuit de Charade", "French", "France", "charade, clermont ferrand"],
  ["Reims-Gueux", "French", "France", "reims, reims gueux"],
  ["Rouen-Les-Essarts", "French", "France", "rouen, rouen les essarts"],
  ["Bugatti Circuit", "French", "France", "bugatti; le mans"],
  ["Circuit Zolder", "Belgian", "Belgium", "zolder"],
  ["Nivelles-Baulers", "Belgian", "Belgium", "nivelles, nivelles baulers"],
  ["Aintree", "British", "United Kingdom", "aintree"],
  ["Anderstorp Raceway", "Swedish", "Sweden", "anderstorp, scandinavian raceway; sweden, swedish"],
  ["AVUS", "German", "Germany", "avus"],
  ["Circuit Bremgarten", "Swiss", "Switzerland", "bremgarten; switzerland, swiss"],
  ["Österreichring", "Austrian", "Austria", "osterreichring, oesterreichring"],
  ["Zeltweg Airfield", "Austrian", "Austria", "zeltweg"],
  ["Pescara Circuit", "Pescara", "Italy", "pescara"],
  ["Prince George Circuit", "South African", "South Africa", "prince george; east london"],
  ["Circuito da Boavista", "Portuguese", "Portugal", "boavista; porto"],
  ["Circuito de Monsanto", "Portuguese", "Portugal", "monsanto"],
  ["Ain-Diab Circuit", "Moroccan", "Morocco", "ain diab, casablanca; morocco, moroccan"],
  // Other layouts of the same places.
  ["Bahrain Outer Circuit", "Sakhir", "Bahrain", "bahrain outer, sakhir outer, outer bahrain, outer sakhir"],
  ["Nordschleife", "German", "Germany", "nordschleife, nurburgring nordschleife, green hell"],
  ["Hockenheimring until 2001", "German", "Germany", "old hockenheim, hockenheim old, old hockenheimring, hockenheimring old"],
  ["Spa-Francorchamps until 1970", "Belgian", "Belgium", "old spa, spa old, old spa francorchamps, spa francorchamps old"],
];
const GAME = 26;

/** Words that half of all circuits carry and that tell none of them apart. */
const COMMON = new Set("circuit circuito autodromo autodrom autodrome international internacional internazionale nazionale nacional raceway speedway motor racing course street city track grand prix gp grande gran premio the of de del della do da di la le el f1 formula 1 intercity".split(" "));
/** "SpaFrancorchamps", "Autódromo do Estoril" and "nurburgring_gp" as plain words. */
const words = (name: string) => name.replace(/([a-z])([A-Z])/g, "$1 $2").replace(/ß/g, "ss").normalize("NFD").replace(/\p{M}/gu, "").toLowerCase().match(/[a-z]+|\d+/g) ?? [];
const telling = (list: string[]) => list.filter((w) => !COMMON.has(w));

const NAMES = ROWS.flatMap(([circuit, , , names], row) => {
  const [own, loose = ""] = names.split(";");
  return [...own.split(",").map((n) => ({ n, own: true })), { n: circuit, own: true }, ...loose.split(",").map((n) => ({ n, own: false }))]
    .map(({ n, own }) => { const all = telling(words(n)); return { row, own, spaced: ` ${all.join(" ")} `, tight: all.join("") }; });
}).filter((n) => n.tight);
/** Circuits that share a town with one above and are another place. */
const OTHERS = [" ricardo tormo ", " cheste ", " homestead ", " deodoro "];

/** Letters that have to change to turn one word into the other, counted up to `most`. */
function apart(a: string, b: string, most: number): number {
  if (Math.abs(a.length - b.length) > most) return most + 1;
  let row = Array.from({ length: b.length + 1 }, (_, i) => i);
  for (let i = 1; i <= a.length; i++) {
    const next = [i];
    for (let j = 1; j <= b.length; j++) next.push(Math.min(row[j] + 1, next[j - 1] + 1, row[j - 1] + (a[i - 1] === b[j - 1] ? 0 : 1)));
    row = next;
  }
  return row[b.length];
}

const found = new Map<string, Track | null>();
/** The circuit a name stands for: by the longest name it contains, else by one that a slip of the pen away. Null: nobody knows it. */
export function findTrack(name: string | null | undefined): Track | null {
  if (!name) return null;
  const known = found.get(name);
  if (known !== undefined) return known;
  const all = telling(words(name));
  const [spaced, tight] = [` ${all.join(" ")} `, all.join("")];
  let best: { row: number; size: number } | null = null;
  if (OTHERS.some((o) => spaced.includes(o))) return found.set(name, null), null;
  // Whole words count; a long name may also stand inside a word, as in "hockenheimgp".
  for (const n of NAMES) if (n.own && (spaced.includes(n.spaced) || (n.tight.length >= 6 && tight.includes(n.tight))) && n.tight.length > (best?.size ?? 0)) best = { row: n.row, size: n.tight.length };
  if (!best) { const n = NAMES.find((x) => x.tight === tight || (!x.own && spaced.includes(x.spaced) && !NAMES.reduce((left, y) => (y.row === x.row ? left.replace(y.spaced, " ") : left), spaced).trim())); if (n) best = { row: n.row, size: n.tight.length }; }
  if (!best && tight.length >= 6) {
    const most = tight.length >= 10 ? 2 : 1;
    const near = NAMES.map((n) => ({ row: n.row, off: n.tight.length >= 6 ? apart(tight, n.tight, most) : 9 })).filter((n) => n.off <= most).sort((a, b) => a.off - b.off);
    // Two circuits equally near are no answer.
    if (near.length && near.every((n) => n.off > near[0].off || n.row === near[0].row)) best = { row: near[0].row, size: 0 };
  }
  let row = best && ROWS[best.row];
  // "Spa 1966" is the circuit of that year.
  const year = Number(/\b(19[5-9]\d|20\d\d)\b/.exec(name)?.[1]);
  if (row?.[4] && year <= row[4][0]) { const before = row[4][1]; row = ROWS.find((r) => r[0] === before) ?? row; }
  const track = row ? { circuit: row[0], event: `${row[1]} Grand Prix`, country: row[2] } : null;
  found.set(name, track);
  return track;
}

/** Every circuit with an outline, those of the game first. */
export const TRACKS: (Track & { ofGame: boolean })[] = ROWS.map((r, i) => ({ circuit: r[0], event: `${r[1]} Grand Prix`, country: r[2], ofGame: i < GAME }));

/** Outline and place of a circuit under any of its names. Null: none is known, and none is made up. */
export const outlineOf = (name: string | null | undefined): Outline | null => (name ? (CIRCUITS[name] ?? CIRCUITS[findTrack(name)?.circuit ?? ""] ?? null) : null);

/** A circle for a circuit whose outline nobody has: something to run a race on that does not pretend to be the circuit. */
export const RING = `M${Array.from({ length: 48 }, (_, i) => `${Math.round(100 + 78 * Math.sin((i / 48) * 2 * Math.PI))} ${Math.round(100 - 78 * Math.cos((i / 48) * 2 * Math.PI))}`).join("L")}z`;

/** "Kalinago Circuit" is run as the "Kalinago Grand Prix". */
export const raceOf = (name: string) => {
  if (/grand prix|\bgp\b/i.test(name)) return name.replace(/\bgp\b/i, "Grand Prix");
  const short = name.replace(/^(circuito?|aut[oó]dromo)( (de|del|do|da|di|of|the|internacional|internazionale|nazionale))*\s+/i, "").replace(/(\s+(international|street|city|motor|racing|circuit|raceway|speedway|autodrome?|course))+$/i, "").trim();
  return `${short || name} Grand Prix`;
};

/**
 * What the circuits of one calendar are called, and their races. Two races of a year never share a name: the circuit of the
 * game keeps it, the other is called after its place. Madrid took the Spanish Grand Prix over in 2026, and Barcelona has one of its own.
 */
export function nameTracks(names: string[]): (Track & { known: boolean })[] {
  const all = names.map((n) => { const t = findTrack(n); return t ? { ...t, known: true } : { circuit: n, event: raceOf(n), country: "", known: false }; });
  if (all.some((t) => t.circuit === "Madring")) for (const t of all) if (t.circuit === "Circuit de Barcelona-Catalunya") t.event = "Barcelona-Catalunya Grand Prix";
  const order = (t: Track) => { const i = ROWS.findIndex((r) => r[0] === t.circuit); return i < 0 ? ROWS.length : i; };
  const taken = new Map<string, string>();
  for (const t of all.toSorted((a, b) => order(a) - order(b))) {
    const holder = taken.get(t.event);
    if (holder != null && holder !== t.circuit) t.event = raceOf(t.circuit);
    taken.set(t.event, t.circuit);
  }
  return all;
}

/** Which circuit really stands in the place of one of the save, by its id: said by the visitor, kept in a cookie because the server names the races. */
export const TRACKS_COOKIE = "fusion_tracks";
export const NAME_LIMIT = 48;
export function readChosen(cookie: string | null | undefined): Map<number, string> {
  try {
    const raw: unknown = JSON.parse(cookie?.startsWith("%7B") ? decodeURIComponent(cookie) : (cookie ?? ""));
    if (!raw || typeof raw !== "object" || Array.isArray(raw)) return new Map();
    return new Map(Object.entries(raw).flatMap(([id, name]): [number, string][] => (/^\d{1,9}$/.test(id) && typeof name === "string" && name.trim() && name.length <= NAME_LIMIT ? [[Number(id), name.trim()]] : [])).slice(0, 60));
  } catch {
    return new Map();
  }
}
/** In the browser: says which circuit it is, or with null that the save is right. Every page and the Core rest on it, so all is read again. */
export function chooseTrack(id: number, name: string | null) {
  const all = readChosen(new RegExp(`(?:^|; )${TRACKS_COOKIE}=([^;]*)`).exec(document.cookie)?.[1]);
  if (name?.trim()) all.set(id, name.trim().slice(0, NAME_LIMIT));
  else all.delete(id);
  document.cookie = `${TRACKS_COOKIE}=${all.size ? encodeURIComponent(JSON.stringify(Object.fromEntries(all))) : ""}; path=/; max-age=${all.size ? 60 * 60 * 24 * 365 : 0}; samesite=lax`;
  location.reload();
}
