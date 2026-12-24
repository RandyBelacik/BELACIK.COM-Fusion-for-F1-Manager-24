/** How the Core is lit and filmed: the light, the lens, the camera, the frame, the words and the pace of the guided show. */
type V3 = readonly [number, number, number];
/** `keep`: how much of each colour stays; the dark and the bright parts of the picture take a tint of their own. */
export type Grade = { keep: number; low: V3; high: V3 };
export const LIGHTS = [
  { id: "plasma", label: "Plasma", says: "The light of the Core as it is", grade: { keep: 1, low: [1, 1, 1], high: [1, 1, 1] } },
  { id: "noir", label: "Noir", says: "Silver on black", grade: { keep: 0.06, low: [0.86, 0.92, 1.12], high: [1.04, 1.02, 1] } },
  { id: "ember", label: "Ember", says: "Cold shadows, warm light", grade: { keep: 0.62, low: [0.42, 0.78, 1.16], high: [1.2, 0.96, 0.7] } },
  { id: "ice", label: "Ice", says: "Blue and white", grade: { keep: 0.45, low: [0.5, 0.78, 1.36], high: [0.88, 1.02, 1.16] } },
  { id: "infrared", label: "Infrared", says: "Red heat", grade: { keep: 0.26, low: [1.35, 0.2, 0.42], high: [1.26, 0.86, 0.7] } },
  { id: "polar", label: "Polar", says: "Green skies over violet shadows", grade: { keep: 0.5, low: [0.62, 0.5, 1.34], high: [0.78, 1.2, 1] } },
  { id: "acid", label: "Acid", says: "The green of an old screen", grade: { keep: 0.2, low: [0.3, 0.92, 0.5], high: [0.86, 1.22, 0.62] } },
  { id: "rose", label: "Rose", says: "Pink light, blue night", grade: { keep: 0.48, low: [0.5, 0.52, 1.3], high: [1.22, 0.86, 1.06] } },
  { id: "abyss", label: "Abyss", says: "Deep water, lit from above", grade: { keep: 0.3, low: [0.16, 0.62, 0.98], high: [0.8, 1.12, 1.16] } },
  { id: "gold", label: "Gold", says: "Brass and candles", grade: { keep: 0.34, low: [1.02, 0.58, 0.24], high: [1.22, 1.02, 0.66] } },
] as const satisfies readonly { id: string; label: string; says: string; grade: Grade }[];
/** `open`: the angle of the lens against the usual one. The shape stays as large; the room around it changes. */
export const LENSES = [
  { id: "normal", label: "Normal", says: "As the eye sees it", open: 1 },
  { id: "wide", label: "Wide", says: "Close by, with deep perspective", open: 1.62 },
  { id: "long", label: "Long", says: "From far away, calm and flat", open: 0.6 },
] as const;
export const MOVES = [
  { id: "directed", label: "Directed", says: "Every scene has a move of its own", force: 1 },
  { id: "calm", label: "Calm", says: "The camera hardly moves", force: 0.3 },
  { id: "bold", label: "Bold", says: "Longer ways, closer to the points", force: 1.7 },
] as const;
export const FRAMES = [
  { id: "film", label: "Film", says: "Narrow bars above and below" },
  { id: "wide", label: "2.39:1", says: "The frame of the cinema" },
  { id: "full", label: "Full", says: "The whole window" },
] as const;
export const WORDS = [
  { id: "all", label: "All", says: "Title, figure and text" },
  { id: "few", label: "Few", says: "Small, in the corner" },
  { id: "none", label: "None", says: "Only the picture" },
] as const;
/** `takes`: how much longer a scene stands than the time it needs to be read. */
export const PACES = [
  { id: "calm", label: "Calm", says: "A third more time for each scene", takes: 1.35 },
  { id: "normal", label: "Normal", says: "Time to read each scene once and look at it", takes: 1 },
  { id: "brisk", label: "Brisk", says: "A third less", takes: 0.68 },
] as const;

export type Film = { light: (typeof LIGHTS)[number]["id"]; lens: (typeof LENSES)[number]["id"]; move: (typeof MOVES)[number]["id"]; frame: (typeof FRAMES)[number]["id"]; words: (typeof WORDS)[number]["id"]; pace: (typeof PACES)[number]["id"] };
export type FilmPart = keyof Film;
export const FILM: Film = { light: "plasma", lens: "normal", move: "directed", frame: "film", words: "all", pace: "normal" };
export const FILM_KEY = "core:film";
/** What can be chosen, in the order it is offered. */
export const FILM_PARTS: { id: FilmPart; label: string; list: readonly { id: string; label: string; says: string }[]; /** Only the guided show knows it. */ show?: boolean }[] = [
  { id: "light", label: "Light", list: LIGHTS }, { id: "lens", label: "Lens", list: LENSES },
  { id: "move", label: "Camera", list: MOVES, show: true }, { id: "pace", label: "Pace", list: PACES, show: true }, { id: "frame", label: "Frame", list: FRAMES, show: true }, { id: "words", label: "Words", list: WORDS, show: true },
];
export const parseFilm = (raw: unknown, fallback: Film): Film => {
  const v = raw as Partial<Record<FilmPart, unknown>> | null;
  return v && typeof v === "object" ? (Object.fromEntries(FILM_PARTS.map(({ id, list }) => [id, list.some((x) => x.id === v[id]) ? v[id] : fallback[id]])) as Film) : fallback;
};
export const gradeOf = (f: Film): Grade => LIGHTS.find((x) => x.id === f.light)!.grade;
export const lensOf = (f: Film) => LENSES.find((x) => x.id === f.lens)!.open;
export const forceOf = (f: Film) => MOVES.find((x) => x.id === f.move)!.force;
export const takesOf = (f: Film) => PACES.find((x) => x.id === f.pace)!.takes;
