import type { FormationId } from "@/lib/core/layout";

const round = (n: number) => Math.round(n * 100) / 100;
/** A curve through the places a function gives, as a path. */
const curve = (steps: number, at: (u: number) => [number, number]) => Array.from({ length: steps + 1 }, (_, i) => at(i / steps)).map(([x, y], i) => `${i ? "L" : "M"}${round(x)} ${round(y)}`).join("");
const oval = (x: number, y: number, rx: number, ry = rx) => `M${round(x - rx)} ${y}a${rx} ${ry} 0 1 0 ${round(2 * rx)} 0a${rx} ${ry} 0 1 0 ${round(-2 * rx)} 0`;
const rays = (n: number, from: number, to: (i: number) => number, x = 12, y = 12) => Array.from({ length: n }, (_, i) => {
  const [c, s] = [Math.cos((i / n) * Math.PI * 2), Math.sin((i / n) * Math.PI * 2)];
  return `M${round(x + c * from)} ${round(y + s * from)}L${round(x + c * to(i))} ${round(y + s * to(i))}`;
}).join("");
const TAU = Math.PI * 2;

/** One small sign per shape: its outline in a square of 24, drawn in lines. */
export const SIGNS: Record<FormationId, string> = {
  reactor: `${oval(6.6, 12, 4.8, 6.6)}${oval(17.4, 12, 4.8, 6.6)}M12 3.5v17`,
  vortex: `${oval(12, 5, 8.5, 2.2)}M3.5 5C5 11 10.5 12 11.6 20.5M20.5 5C19 11 13.5 12 12.4 20.5M6.4 10.4c3 1.6 8.2 1.6 11.2 0`,
  cortex: `${rays(7, 2.6, (i) => 6.5 + (i % 3) * 1.6)}${oval(12, 12, 2.6)}`,
  helix: `${curve(28, (u) => [12 + 6.5 * Math.cos(u * TAU * 1.5), 2.5 + 19 * u])}${curve(28, (u) => [12 - 6.5 * Math.cos(u * TAU * 1.5), 2.5 + 19 * u])}`,
  globe: `${oval(12, 12, 9)}${oval(12, 12, 4, 9)}M3 12h18`,
  wall: "M3 5h18M3 9.7h13M3 14.3h16M3 19h9",
  city: "M2.5 21h19M5 21v-9h4v9M10.5 21V3h4v18M16 21V8.5h4V21",
  dial: `${oval(12, 12, 9.2)}${oval(12, 12, 5.8)}${oval(12, 12, 2.4)}M12 2.8V6`,
  ridge: "M2.5 11l4-5 3 4 4.5-7 3 6 4.5-3M2.5 16l5-4 3.5 3 4-4 6.5 4M2.5 21l6-3 5 2 8-3",
  space: "M7 3v14h14M7 17l-5 4.5M12 12.5h.01M15.5 8h.01M18.5 12h.01M11 7h.01",
  collider: `${oval(6, 12, 3, 8)}${oval(12, 12, 3, 8)}${oval(18, 12, 3, 8)}`,
  crown: `${oval(12, 17, 9, 3.4)}M3 17V7l5 6.5L12 4l4 9.5L21 7v10`,
  tree: "M12 21.5V9M12 18c-4 0-8-2-9-6M12 18c4 0 8-2 9-6M12 12c-3 0-6-2-7-6M12 12c3 0 6-2 7-6M12 9V3",
  orbits: `${oval(12, 12, 1.8)}${oval(12, 12, 9.5, 4)}M${"12 2.5c2.6 0 4 4.3 4 9.5s-1.4 9.5-4 9.5-4-4.3-4-9.5 1.4-9.5 4-9.5"}`,
  hourglass: "M4 3h16M4 21h16M5.5 3c0 5 5 6 5 9s-5 4-5 9M18.5 3c0 5-5 6-5 9s5 4 5 9M12 3v18",
  tracks: "M5 17.5c-3-2-2-5 1-6s2-3 1-5 3-4 5-2 1 4 4 4 6 2 5 5-3 2-4 4-3 2.5-5 1.5-4 .5-7-1.5Z",
  galaxy: `${curve(30, (u) => [12 + (1.5 + 8.5 * u) * Math.cos(u * 5), 12 + (1.5 + 8.5 * u) * Math.sin(u * 5) * 0.72])}${curve(30, (u) => [12 - (1.5 + 8.5 * u) * Math.cos(u * 5), 12 - (1.5 + 8.5 * u) * Math.sin(u * 5) * 0.72])}`,
  tunnel: `${oval(12, 12, 9.5)}${oval(12.8, 11.4, 6.2)}${oval(13.4, 10.8, 3.4)}${oval(13.8, 10.4, 1)}`,
  bloom: curve(72, (u) => { const r = 3.5 + 6 * Math.abs(Math.cos(u * TAU * 2.5)); return [12 + r * Math.cos(u * TAU), 12 + r * Math.sin(u * TAU)]; }),
  aurora: "M3 20V9c2-3 3 1 5-2s3 1 5-2 3 2 4 0 2-1 4-2v17M8 20V9M13 20V7M17 20V7",
  nova: rays(12, 3, (i) => (i % 2 ? 6 : i % 4 ? 8.5 : 10.5)),
  knot: curve(60, (u) => { const t = u * TAU; return [12 + 3.3 * (Math.sin(t) + 2 * Math.sin(2 * t)), 12.5 + 3.3 * (Math.cos(t) - 2 * Math.cos(2 * t))]; }),
  fountain: "M12 21V9M12 9C11 2 5 3 4 14M12 9c1-7 7-6 8 5M12 9c-.5-4-3.5-3-4 7M12 9c.5-4 3.5-3 4 7M3 21h18",
  pyramid: "M12 3 21 20H3ZM9.3 8h5.4M6.7 13h10.6M4.5 17h15",
  ladder: "M3 5h5l4 7h4l5-7M3 12h4l5-7h9M3 19h9l4-7h5",
  web: `${oval(12, 12, 9.2)}M12 2.8 17.4 19.5 3.2 9.2H20.8L6.6 19.5Z`,
  sun: `${oval(12, 12, 3.2)}${rays(16, 5, (i) => 7 + ((i * 7) % 5) * 0.75)}`,
  funnel: "M2.5 4h19M5 9h14M8 14h8M10.5 19h3M2.5 4l8 15M21.5 4l-8 15",
  balance: "M12 2.5v19M12 6h8M12 10H6M12 14h4.5M12 18H4",
  lattice: "M3 20v-8M6 20V9M9 20v-5M12 20V6M15 20v-9M18 20V4M21 20v-7",
  pulse: "M2.5 12h4l2-7 3 14 3-10 2 5 1-2h4",
  shell: `${curve(48, (u) => { const [a, r] = [u * TAU * 2.1 - 0.4, 0.9 * 9.6 ** u]; return [11.4 + Math.cos(a) * r, 11.6 - Math.sin(a) * r]; })}M20.2 14.6h-5.4`,
  wings: "M12 5v14M12 8C9 3 5 3 2 4c1 3 4 5.5 10 6M12 11c-3 0-6 .5-8 0 1 3 4 4.500 8 4M12 8c3-5 7-5 10-4-1 3-4 5.500-10 6M12 11c3 0 6 .5 8 0-1 3-4 4.500-8 4",
  colosseum: `${oval(12, 8, 9.5, 4)}${oval(12, 9.5, 5.6, 2.2)}M2.5 8v8c0 2.200 4.300 4 9.500 4s9.500-1.800 9.500-4V8M7 12v6.500M12 13v7M17 12v6.500`,
  eight: curve(48, (u) => [12 + 9.4 * Math.sin(u * TAU), 12 + 5.4 * Math.sin(2 * u * TAU)]),
  medusa: "M3.500 11C3.500 6 7 3 12 3s8.500 3 8.500 8ZM6 11c-2 4 2 6 0 10M10 11c-1 4 1 6 0 10M14 11c1 4-1 6 0 10M18 11c2 4-2 6 0 10",
  rosette: `${oval(12, 12, 9.4)}${oval(12, 12, 2.6)}${rays(12, 4.4, () => 9.4)}`,
  hive: "M12 2.500l3.600 2.100v4.200L12 10.900 8.400 8.800V4.600ZM8.400 8.800l3.600 2.100v4.200l-3.600 2.100-3.600-2.100v-4.200ZM15.600 8.800l3.600 2.100v4.200l-3.600 2.100-3.600-2.100M12 15.100v0",
  cascade: "M2.500 4h19M4 4c2 0 2 7 4 7M4 4c3 0 3 13 6 16M13 4c2 0 2 5 4 5h4M13 4c3 0 3 12 8 15",
  abacus: "M3 20h18M5 20v-4M8 20v-8M11 20V7M14 20V5M17 20v-9M20 20v-5M3.500 16h3M6.500 12h3M9.500 7h3M12.500 5h3M15.500 11h3",
  sheets: "M3 7l4-3v13l-4 3ZM10 7l4-3v13l-4 3ZM17 7l4-3v13l-4 3Z",
  comets: `${oval(8, 15.5, 3)}M10.6 13.600C14 10 17 7 21.500 3M8.500 12.200C10 8.500 12 6 15 3M11.300 15.700C15 14.500 18 12.500 21.500 9.500`,
  river: "M2.500 5c5 0 6 5 10 5s4-4 9-4M2.500 9c5 0 5.500 5 10 5s4-4 9-4M2.500 18c5 0 5-7 9.500-7M14 17c3 1.500 4 1 7.500 1",
  ropes: `${curve(30, (u) => [2.5 + 19 * u, 8 - 2.6 * Math.cos(u * TAU * 1.5)])}${curve(30, (u) => [2.5 + 19 * u, 8 + 2.6 * Math.cos(u * TAU * 1.5)])}${curve(30, (u) => [2.5 + 19 * u, 17 - 2 * Math.cos(u * TAU)])}${curve(30, (u) => [2.5 + 19 * u, 17 + 2 * Math.cos(u * TAU)])}`,
  arch: "M2.500 19a9.500 9.500 0 0 1 19 0M6 19a6 6 0 0 1 12 0M9.500 19a2.500 2.500 0 0 1 5 0M2.500 19h7M14.500 19h7",
  fan: "M3 20C8 14 13 7 21 3M3 20c6-4 11-8 18-10M3 20c7-2 12-3 18-4M3 20h18",
  harp: "M4 21C4 12 6 5 20 3.500V9M4 21c6-1 11-5 16-12M8 9.500v9.500M11.500 6.500v9.800M15 4.800v8.400",
  tide: "M2.500 12h19M5 12V7M8 12V4M11 12v6M14 12V8M17 12v8M20 12V6",
  atom: `${oval(12, 12, 1.4)}${[0, 60, 120].map((d) => curve(40, (u) => { const [x, y, a] = [9.6 * Math.cos(u * TAU), 3.6 * Math.sin(u * TAU), (d * Math.PI) / 180]; return [12 + x * Math.cos(a) - y * Math.sin(a), 12 + x * Math.sin(a) + y * Math.cos(a)]; })).join("")}`,
  archive: `${oval(12, 12, 9.2)}${oval(12, 12, 2)}M12 5h.01M17 8h.01M18.5 13h.01M15 18h.01M8.5 18h.01M5.5 12.5h.01M7.5 7.5h.01`,
};

export const Sign = ({ id, className }: { id: FormationId; className?: string }) => (
  <svg viewBox="0 0 24 24" className={className} fill="none" stroke="currentColor" strokeWidth={1.4} strokeLinecap="round" strokeLinejoin="round" aria-hidden><path d={SIGNS[id]} /></svg>
);
