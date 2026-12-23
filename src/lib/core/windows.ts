import { parseSpec, sameScreen, type Spec } from "./screens";

/**
 * The windows over the Core. Each shows one screen. Windows arrange themselves; one that was moved or resized by hand
 * keeps its place, and so do the others from then on. Every size is a share of the free area, so the arrangement survives another window size.
 */
export type Rect = { x: number; y: number; w: number; h: number };
export type Win = { id: number; spec: Spec; /** Placed by hand. */ at?: Rect; low?: boolean };
export const WAYS = [["grid", "Side by side"], ["main", "One large"], ["columns", "Columns"], ["pile", "On top of each other"]] as const;
export type Way = (typeof WAYS)[number][0];
export type Windows = {
  /** In the order of the arrangement. */
  list: Win[];
  /** Ids from the back to the front. */
  order: number[];
  /** The one that fills the area. */
  full: number | null;
  way: Way;
  /** Closed ones, the last at the end. */
  gone: Spec[];
  next: number;
};
export const NO_WINDOWS: Windows = { list: [], order: [], full: null, way: "grid", gone: [], next: 1 };
export const MAX_WINDOWS = 12;

export const front = (d: Windows): Win | null => d.list.find((w) => w.id === d.order.at(-1) && !w.low) ?? null;
export const shown = (d: Windows) => d.list.filter((w) => !w.low);
const rise = (d: Windows, id: number): number[] => [...d.order.filter((x) => x !== id), id];

/** Opens a screen. The same screen is not opened twice: it comes to the front, on the tab that was asked for. */
export function openWindow(d: Windows, spec: Spec, again = false): Windows {
  const same = again ? undefined : (d.list.find((w) => sameScreen(w.spec, spec) && w.spec.view === spec.view) ?? d.list.find((w) => sameScreen(w.spec, spec)));
  if (same) return { ...d, list: d.list.map((w) => (w === same ? { ...w, low: undefined, spec: spec.view ? spec : w.spec } : w)), order: rise(d, same.id), full: d.full != null && d.full !== same.id ? same.id : d.full };
  // The one at the back makes room.
  const room = d.list.length >= MAX_WINDOWS ? closeWindow(d, d.order[0]) : d;
  // Once something was moved by hand, a new window looks for free room instead of moving the others.
  const at = shown(room).some((w) => w.at) ? spot(room) : undefined;
  return { ...room, list: [...room.list, { id: room.next, spec, ...(at ? { at } : {}) }], order: [...room.order, room.next], full: room.full != null ? room.next : null, next: room.next + 1 };
}
export function closeWindow(d: Windows, id: number): Windows {
  const w = d.list.find((x) => x.id === id);
  if (!w) return d;
  const order = d.order.filter((x) => x !== id);
  return { ...d, list: d.list.filter((x) => x.id !== id), order, full: d.full === id ? null : d.full, gone: [...d.gone.filter((g) => !sameScreen(g, w.spec)), w.spec].slice(-20) };
}
export const closeAll = (d: Windows): Windows => d.list.reduce((a, w) => closeWindow(a, w.id), d);
/** Brings back the one closed last. */
export const reopen = (d: Windows): Windows => (d.gone.length ? openWindow({ ...d, gone: d.gone.slice(0, -1) }, d.gone.at(-1)!, true) : d);
export const focus = (d: Windows, id: number): Windows => (d.order.at(-1) === id && !d.list.find((w) => w.id === id)?.low ? d : { ...d, list: d.list.map((w) => (w.id === id && w.low ? { ...w, low: undefined } : w)), order: rise(d, id), full: d.full != null ? id : null });
/** Puts a window down into the bar. The next one behind it comes to the front. */
export const lower = (d: Windows, id: number): Windows => ({ ...d, list: d.list.map((w) => (w.id === id ? { ...w, low: true } : w)), order: [id, ...d.order.filter((x) => x !== id)], full: d.full === id ? null : d.full });
export const lowerAll = (d: Windows): Windows => ({ ...d, list: d.list.map((w) => ({ ...w, low: true })), full: null });
export const raiseAll = (d: Windows): Windows => ({ ...d, list: d.list.map((w) => ({ ...w, low: undefined })) });
export const fill = (d: Windows, id: number): Windows => ({ ...focus(d, id), full: d.full === id ? null : id });
export const show = (d: Windows, id: number, spec: Spec): Windows => ({ ...d, list: d.list.map((w) => (w.id === id ? { ...w, spec } : w)) });
/** Places a window by hand, inside the area. The others stay where they are: `now` says where that is. */
export const place = (d: Windows, id: number, at: Rect, now: ReadonlyMap<number, Rect>): Windows => ({ ...d, full: d.full === id ? null : d.full, list: d.list.map((w) => (w.id === id ? { ...w, at: inside(at) } : { ...w, at: w.at ?? now.get(w.id) })) });
const NEAR = 0.004;
/** Moves the edges of a window. Whatever stands on the same edge goes along, so two windows side by side keep touching. */
export function stretch(d: Windows, id: number, to: Rect, now: ReadonlyMap<number, Rect>): Windows {
  const was = d.list.find((w) => w.id === id)?.at ?? now.get(id);
  if (!was) return d;
  const at = inside(to);
  const lines: ["x" | "y", number, number][] = [["x", was.x, at.x], ["x", was.x + was.w, at.x + at.w], ["y", was.y, at.y], ["y", was.y + was.h, at.y + at.h]];
  const moved = place(d, id, at, now);
  return { ...moved, list: moved.list.map((w) => {
    if (w.id === id || !w.at) return w;
    const e = { x: [w.at.x, w.at.x + w.at.w], y: [w.at.y, w.at.y + w.at.h] };
    for (const [axis, a, b] of lines) if (Math.abs(a - b) > 1e-6) e[axis] = e[axis].map((v) => (Math.abs(v - a) < NEAR ? b : v));
    const next = { x: e.x[0], y: e.y[0], w: e.x[1] - e.x[0], h: e.y[1] - e.y[0] };
    return next.w >= MIN.w && next.h >= MIN.h ? { ...w, at: inside(next) } : w;
  }) };
}
/** The part of the area that the windows placed by hand leave free, or the one they cover least. */
function spot(d: Windows): Rect {
  const taken = shown(d).flatMap((w) => (w.at ? [w.at] : []));
  const cut = (n: number) => Array.from({ length: n }, (_, i) => [i / n, 1 / n] as const);
  const all = [cut(1), cut(2), cut(3)].flatMap((xs) => [cut(1), cut(2)].flatMap((ys) => xs.flatMap(([x, w]) => ys.map(([y, h]): Rect => ({ x, y, w, h })))));
  const over = (a: Rect) => taken.reduce((n, b) => n + Math.max(0, Math.min(a.x + a.w, b.x + b.w) - Math.max(a.x, b.x)) * Math.max(0, Math.min(a.y + a.h, b.y + b.h) - Math.max(a.y, b.y)), 0);
  const best = all.map((r) => ({ r, score: r.w * r.h - 4 * over(r) })).reduce((a, b) => (b.score > a.score + 1e-9 ? b : a));
  if (best.score > 0) return best.r;
  const step = (taken.length % 6) * 0.04;
  return { x: 0.18 + step, y: 0.08 + step, w: 0.5, h: 0.6 };
}
export const arrange = (d: Windows, way?: Way): Windows => ({ ...d, way: way ?? d.way, full: null, list: d.list.map((w) => ({ ...w, at: undefined, low: undefined })) });
/** Two windows change places in the arrangement. */
export function swap(d: Windows, a: number, b: number): Windows {
  const [i, j] = [a, b].map((id) => d.list.findIndex((w) => w.id === id));
  if (i < 0 || j < 0) return d;
  const list = [...d.list];
  [list[i], list[j]] = [{ ...list[j], at: list[i].at }, { ...list[i], at: list[j].at }];
  return { ...d, list };
}
/** The next window to the front, or the one before. */
export function cycle(d: Windows, back = false): Windows {
  const ids = shown(d).map((w) => w.id);
  if (!ids.length) return d;
  const at = ids.indexOf(d.order.at(-1)!);
  return focus(d, ids[(at + (back ? -1 : 1) + ids.length) % ids.length]);
}

const MIN = { w: 0.14, h: 0.16 };
export const inside = (r: Rect): Rect => {
  const [w, h] = [Math.min(1, Math.max(MIN.w, r.w)), Math.min(1, Math.max(MIN.h, r.h))];
  return { w, h, x: Math.min(1 - w, Math.max(0, r.x)), y: Math.min(1 - h, Math.max(0, r.y)) };
};
/** Edges and corners of the area: a window that is let go there takes the half or the quarter. */
export function edge(x: number, y: number, near = 0.03): Rect | null {
  const [l, r, t, b] = [x < near, x > 1 - near, y < near, y > 1 - near];
  if ((l || r) && y < 0.2) return { x: r ? 0.5 : 0, y: 0, w: 0.5, h: 0.5 };
  if ((l || r) && y > 0.8) return { x: r ? 0.5 : 0, y: 0.5, w: 0.5, h: 0.5 };
  if (l || r) return { x: r ? 0.5 : 0, y: 0, w: 0.5, h: 1 };
  if (t) return { x: 0, y: 0, w: 1, h: 1 };
  if (b) return { x: 0, y: 0.5, w: 1, h: 0.5 };
  return null;
}

/** Where every window stands. One alone leaves room for the Core beside it. */
export function places(d: Windows, width: number, height: number): Map<number, Rect> {
  const out = new Map(shown(d).flatMap((w): [number, Rect][] => (w.at ? [[w.id, w.at]] : [])));
  const list = shown(d).filter((w) => !w.at);
  const n = list.length;
  if (!n) return out;
  const put = (i: number, x: number, y: number, w: number, h: number) => out.set(list[i].id, { x, y, w, h });
  if (n === 1) {
    put(0, 0, 0, width >= 940 ? Math.min(1, Math.max(0.6, 620 / width)) : 1, 1);
    return out;
  }
  const most = Math.max(1, Math.floor(width / 330));
  if (d.way === "pile") {
    const step = Math.min(0.05, 0.3 / n);
    list.forEach((_, i) => put(i, i * step, i * step, 1 - (n - 1) * step, 1 - (n - 1) * step));
  } else if (most > 1 && (d.way === "main" || (d.way === "grid" && n === 3 && width > height * 1.2))) {
    const large = d.way === "grid" ? 0.5 : 0.6;
    put(0, 0, 0, large, 1);
    for (let i = 1; i < n; i++) put(i, large, (i - 1) / (n - 1), 1 - large, 1 / (n - 1));
  } else {
    const cols = d.way === "columns" ? Math.min(n, most) : Math.min(most, n, Math.max(1, Math.round(Math.sqrt((n * width) / height / 1.45))));
    const rows = Math.ceil(n / cols);
    // The first rows hold fewer, so that the ones opened first are the larger ones.
    const sizes = Array.from({ length: rows }, (_, r) => Math.floor((n + r) / rows));
    let i = 0;
    sizes.forEach((m, r) => { for (let k = 0; k < m; k++) put(i++, k / m, r / rows, 1 / m, 1 / rows); });
  }
  return out;
}

/** Whatever the memory of the browser holds, as windows or none at all. */
export function parseWindows(raw: unknown, fallback: Windows): Windows {
  const r = raw as Partial<Windows> | null;
  if (!r || typeof r !== "object" || !Array.isArray(r.list)) return fallback;
  const ok = (v: unknown): v is number => typeof v === "number" && Number.isFinite(v);
  const seen = new Set<number>();
  const list = r.list.slice(0, MAX_WINDOWS).flatMap((w: Partial<Win>): Win[] => {
    const spec = parseSpec(w?.spec);
    if (!spec || !ok(w.id) || seen.has(w.id)) return [];
    seen.add(w.id);
    const a = w.at;
    return [{ id: w.id, spec, ...(a && [a.x, a.y, a.w, a.h].every(ok) ? { at: inside(a) } : {}), ...(w.low === true ? { low: true } : {}) }];
  });
  const ids = list.map((w) => w.id);
  const order = [...new Set([...ids.filter((id) => !Array.isArray(r.order) || !r.order.includes(id)), ...(Array.isArray(r.order) ? r.order.filter((id) => ids.includes(id)) : [])])];
  return {
    list, order, full: ok(r.full) && ids.includes(r.full) ? r.full : null,
    way: WAYS.some(([w]) => w === r.way) ? r.way! : "grid",
    gone: Array.isArray(r.gone) ? r.gone.flatMap((g) => parseSpec(g) ?? []).slice(-20) : [],
    next: Math.max(0, ...ids) + 1,
  };
}

/** A set of windows kept under a name. */
export type Kept = { name: string; way: Way; list: { spec: Spec; at?: Rect }[] };
export const keep = (d: Windows, name: string): Kept => ({ name, way: d.way, list: shown(d).map((w) => ({ spec: w.spec, ...(w.at ? { at: w.at } : {}) })) });
export const recall = (d: Windows, k: Kept): Windows => {
  const bare = closeAll(d);
  const list = k.list.map((w, i): Win => ({ id: bare.next + i, spec: w.spec, ...(w.at ? { at: w.at } : {}) }));
  return { ...bare, way: k.way, list, order: list.map((w) => w.id).reverse(), next: bare.next + list.length };
};
export function parseKept(raw: unknown, fallback: Kept[]): Kept[] {
  if (!Array.isArray(raw)) return fallback;
  return raw.slice(0, 30).flatMap((k: Partial<Kept>): Kept[] => {
    if (!k || typeof k.name !== "string" || !k.name.trim() || !Array.isArray(k.list)) return [];
    const w = parseWindows({ list: k.list.map((x, i) => ({ ...x, id: i + 1 })), way: k.way }, NO_WINDOWS);
    return w.list.length ? [{ name: k.name.slice(0, 40), way: w.way, list: w.list.map(({ spec, at }) => ({ spec, ...(at ? { at } : {}) })) }] : [];
  });
}
