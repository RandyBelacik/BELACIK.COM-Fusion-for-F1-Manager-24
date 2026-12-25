/** The heart of the application beats once for each race of the career, in their order, over and over. Whoever wants to feel it listens. */
export type Beat = { career: number; /** Which of the finished races. */ race: number; of: number };
const EVENT = "fusion:beat";
/** Time from one beat to the next: a slow pulse, felt when looked for and not in the way of reading. */
export const EVERY = 7000;

let next = 0;
let whose = -1;
export function beat(career: number, of: number): Beat {
  if (career !== whose) [whose, next] = [career, 0];
  const b = { career, race: next % of, of };
  next = (next + 1) % of;
  window.dispatchEvent(new CustomEvent<Beat>(EVENT, { detail: b }));
  return b;
}
export function onBeat(hear: (b: Beat) => void): () => void {
  const on = (e: Event) => hear((e as CustomEvent<Beat>).detail);
  window.addEventListener(EVENT, on);
  return () => window.removeEventListener(EVENT, on);
}
