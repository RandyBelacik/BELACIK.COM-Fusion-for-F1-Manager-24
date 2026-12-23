import type { Core } from "@/lib/core/model";
import { isoDay } from "@/lib/core/model";
import { LAND } from "@/lib/core/geo";
import { FAMILY_ORDER, orbit, type FormationId, type Layout } from "@/lib/core/layout";
import { onDark, onLight } from "@/lib/color";
import type { Family } from "@/lib/core/types";
import type { createRenderer } from "./gl";

/** Colours of the four families of records, for light and dark. The canvas cannot read CSS variables; the values equal --fam-* in core.css. */
export const FAMILY_COLOR: Record<"dark" | "light", Record<Family, string>> = {
  dark: { track: "#ff3d85", people: "#a378ff", money: "#ffae57", factory: "#e9dfe6", archive: "#6d7cff", before: "#6fb8a4" },
  light: { track: "#c2185b", people: "#6235c9", money: "#a65300", factory: "#3c3440", archive: "#3949c6", before: "#1c6f5b" },
};
type Renderer = NonNullable<ReturnType<typeof createRenderer>>;
export type ColorBy = "family" | "team";

const rgb = (hex: string): [number, number, number] => [parseInt(hex.slice(1, 3), 16) / 255, parseInt(hex.slice(3, 5), 16) / 255, parseInt(hex.slice(5, 7), 16) / 255];

export function paint(core: Core, l: Layout, by: ColorBy, light: boolean) {
  const color = new Float32Array(l.count * 3);
  const size = new Float32Array(l.count);
  const thread = new Float32Array(l.threads.count * 3);
  const fam = FAMILY_ORDER.map((f) => rgb(FAMILY_COLOR[light ? "light" : "dark"][f]));
  const team = new Map(core.nodes.flatMap((n, i) => (n.k === "team" ? [[i, rgb(light ? onLight(n.c) : onDark(n.c))] as const] : [])));
  for (let i = 0; i < l.count; i++) {
    const node = i < l.nodeCount;
    const h = l.heat[i];
    // A field of the save that Fusion reads takes the colour of the plasma.
    const read = !node && l.family[i] === 4 && h > 0.5;
    const base = by === "team" ? (team.get(l.team[i]) ?? fam[4].map((x) => x * 0.35)) : fam[read ? 0 : l.family[i]];
    // A record glows by its value; the strongest burn towards white.
    const level = node ? 0.95 : l.family[i] >= 4 ? 0.45 + 0.5 * h : 0.2 + 0.75 * h;
    const white = node ? 0.35 : read ? 0.1 : Math.max(0, h - 0.8) * 1.6;
    for (let k = 0; k < 3; k++) color[i * 3 + k] = (base[k] + (1 - base[k]) * white) * level;
    if (node) {
      const kind = core.nodes[i].k;
      size[i] = kind === "team" ? 15 : kind === "season" ? 13 : kind === "driver" ? 9 : kind === "race" ? 8 : kind === "table" ? 3.2 : kind === "past" ? 10 : 5.5;
      if (kind === "table") for (let k = 0; k < 3; k++) color[i * 3 + k] *= 0.6;
    } else size[i] = l.family[i] >= 4 ? 4.2 + 2.6 * h : 2.5 + 3.4 * h;
  }
  for (let i = 0; i < l.threads.count; i++) {
    const c = team.get(l.threads.team[i]) ?? fam[0];
    if (l.threads.driver[i] < 0) {
      // Field lines: from the violet of a cold line over plasma to nearly white.
      const h = l.threads.heat[i];
      const cold = by === "team" ? c : fam[1].map((x, k) => x + (fam[0][k] - x) * Math.min(1, h * 2.6));
      const white = Math.max(0, h - 0.6) * 1.2;
      thread.set(cold.map((x) => (x + (1 - x) * white) * (0.34 + 2.4 * h)), i * 3);
      continue;
    }
    const t = by === "team" ? c : fam[0].map((x, k) => x * 0.75 + fam[1][k] * 0.25 * ((l.threads.driver[i] % 5) / 4) * 2);
    thread.set(t, i * 3);
  }
  return { color, size, thread };
}

type P3 = [number, number, number];
type Guide = {
  lines: P3[][];
  labels: { p: P3; text: string }[];
  /** Land of the globe: dots on a ball around the middle, drawn only on the near side. */
  dots?: P3[];
  /** Names of the rows of the wall, written to the left of it. */
  rows?: { p: P3; text: string }[];
  /** The seasons before the career, drawn only while they are shown. */
  old?: { lines: P3[][]; labels: { p: P3; text: string }[] };
};
const land = (): P3[] =>
  Array.from({ length: LAND.length / 2 }, (_, i) => {
    const [a, b] = [(LAND[i * 2] * Math.PI) / 180, (LAND[i * 2 + 1] * Math.PI) / 180];
    return [Math.cos(b) * Math.sin(a), Math.sin(b), Math.cos(b) * Math.cos(a)];
  });
/** What the shape is read against: years around the ring, places up the funnel, years down the helix. */
export function guides(core: Core, layout: Layout): Record<FormationId, Guide> {
  const [lo, hi] = core.span;
  const first = Number(isoDay(lo).slice(0, 4));
  const last = Number(isoDay(hi).slice(0, 4));
  const years = Array.from({ length: last - first + 1 }, (_, i) => first + i).map((y) => ({ y, t: Math.max(0, (Date.UTC(y, 0, 1) / 86_400_000 - lo) / (hi - lo)) })).filter((x, i, a) => i === a.length - 1 || a[i + 1].t > 0.01);
  const TAU = Math.PI * 2;
  const circle = (r: number, y: number, from = 0, to = 1): [number, number, number][] => Array.from({ length: 73 }, (_, i) => { const a = TAU * (from + ((to - from) * i) / 72); return [Math.cos(a) * r, y, Math.sin(a) * r]; });
  const turn = (t: number) => TAU * (0.02 + 0.96 * t);
  const row = (place: number) => ((place - 1) / 21) ** 0.85;
  const pasts = core.nodes.flatMap((n, i) => (n.k === "past" ? [i] : []));
  const old = (id: FormationId, lines: P3[][] = []): Guide["old"] => (pasts.length ? { lines, labels: pasts.map((i) => ({ p: [...layout.positions[id].subarray(i * 3, i * 3 + 3)] as P3, text: core.nodes[i].a![0] })) } : undefined);
  const arc = (r: number): P3[] => Array.from({ length: 97 }, (_, i) => orbit(TAU * (0.02 + (0.96 * i) / 96), r));
  return withOld({
    reactor: {
      lines: [circle(1.92, 0, 0.02, 0.98), ...years.map(({ t }): [number, number, number][] => [[Math.cos(turn(t)) * 1.84, 0, Math.sin(turn(t)) * 1.84], [Math.cos(turn(t)) * 2.0, 0, Math.sin(turn(t)) * 2.0]])],
      labels: years.map(({ y, t }) => ({ p: [Math.cos(turn(t)) * 2.1, 0, Math.sin(turn(t)) * 2.1], text: String(y) })),
    },
    vortex: {
      lines: [circle(1.42, -1.12), ...[10, 22].map((p) => circle(0.03 + 1.05 * row(p) ** 1.7, -1.05 + 2.15 * row(p)))],
      labels: [...[1, 3, 10, 20].map((p) => ({ p: [0.1 + 1.12 * row(p) ** 1.7, -1.05 + 2.15 * row(p), 0] as [number, number, number], text: `P${p}` })), ...years.map(({ y, t }) => ({ p: [Math.cos(TAU * t) * 1.56, -1.12, Math.sin(TAU * t) * 1.56] as [number, number, number], text: String(y) }))],
    },
    cortex: { lines: [], labels: [] },
    helix: { lines: [[[0, 1.25, 0], [0, -1.25, 0]]], labels: years.map(({ y, t }) => ({ p: [0, 1.25 - 2.5 * t, 0], text: String(y) })) },
    globe: { lines: [circle(1, 0)], labels: [], dots: land() },
    wall: {
      lines: layout.wall.years.map(({ x }): P3[] => [[x, layout.wall.height + 0.1, 0], [x, Math.min(...layout.wall.rows.map((r) => r.y), 0) - 0.05, 0]]),
      labels: layout.wall.years.map(({ x, year }) => ({ p: [x + 0.12, layout.wall.height + 0.13, 0], text: String(year) })),
      rows: layout.wall.rows.map(({ node, y }) => {
        const name = core.nodes[node].k === "driver" ? (core.nodes[node].a?.[0] ?? core.nodes[node].n) : core.nodes[node].n;
        return { p: [-layout.wall.width / 2 - 0.09, y, 0], text: name.length > 15 ? `${name.slice(0, 14).trimEnd()}…` : name };
      }),
    },
    archive: { lines: [circle(1.3, 0)], labels: [] },
  });

  function withOld(g: Record<FormationId, Guide>): Record<FormationId, Guide> {
    for (const id of ["reactor", "vortex", "helix", "wall"] as const) g[id].old = old(id, id === "reactor" ? [arc(1.98), arc(2.18)] : []);
    return g;
  }
}

export type Marked = { selected: number; hovered: number; lit: number[]; labels: number[]; /** Names only, when nothing is chosen. */ brief: boolean; /** The time before the career is shown. */ old: boolean; links: number[]; /** Areas of the window that panels cover: no label goes there. */ covered: [number, number, number, number][] };

/** Labels, leader lines and guides on the plain canvas above the Core. */
export function drawMarks(ctx: CanvasRenderingContext2D, r: Renderer, core: Core, l: Layout, g: Guide, m: Marked, ink: { fg: string; mute: string; line: string; plate: string; plateInk: string; box: string }, text: (i: number) => [string, string?], font: string) {
  const { width, height } = r.size();
  const dpr = ctx.canvas.width / width;
  ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  ctx.clearRect(0, 0, width, height);
  const quiet = r.morphing();
  ctx.lineWidth = 1;
  if (!quiet) {
    ctx.strokeStyle = ink.line;
    for (const line of m.old && g.old ? [...g.lines, ...g.old.lines] : g.lines) {
      ctx.beginPath();
      let pen = false;
      for (const p of line) {
        const s = r.projectAt(...p);
        if (!s) pen = false;
        else if (pen) ctx.lineTo(s[0], s[1]);
        else {
          ctx.moveTo(s[0], s[1]);
          pen = true;
        }
      }
      ctx.stroke();
    }
    if (g.dots) {
      // The far side of the ball is further away than its middle.
      const mid = r.projectAt(0, 0, 0)?.[2] ?? 0;
      ctx.fillStyle = ink.mute;
      for (const p of g.dots) {
        const s = r.projectAt(...p);
        if (!s || s[2] > mid - 0.12) continue;
        ctx.globalAlpha = Math.min(1, 0.25 + (mid - s[2]) * 0.9);
        ctx.fillRect(s[0] - 1, s[1] - 1, 2, 2);
      }
      ctx.globalAlpha = 1;
    }
    ctx.font = `11px ${font}`;
    ctx.textBaseline = "middle";
    if (g.rows) {
      ctx.textAlign = "right";
      ctx.fillStyle = ink.mute;
      let last = -Infinity;
      for (const x of g.rows) {
        const s = r.projectAt(...x.p);
        if (!s || Math.abs(s[1] - last) < 11 || s[0] - ctx.measureText(x.text).width < 2 || m.covered.some((c) => s[0] > c[0] && s[0] - 60 < c[0] + c[2] && s[1] > c[1] && s[1] < c[1] + c[3])) continue;
        last = s[1];
        ctx.fillText(x.text, s[0], s[1]);
      }
    }
    ctx.textAlign = "center";
    ctx.fillStyle = ink.mute;
    for (const x of m.old && g.old ? [...g.labels, ...g.old.labels] : g.labels) {
      const s = r.projectAt(...x.p);
      const half = ctx.measureText(x.text).width / 2 + 3;
      // A label that a panel or the edge would cut is left out.
      if (s && s[0] > half && s[0] < width - half && !m.covered.some((c) => s[0] + half > c[0] && s[0] - half < c[0] + c[2] && s[1] + 8 > c[1] && s[1] - 8 < c[1] + c[3])) ctx.fillText(x.text, s[0], s[1]);
    }
  }
  ctx.textAlign = "left";
  // Ties of the chosen thing, as straight lines to what it touches.
  if (m.selected >= 0) {
    const a = r.project(m.selected);
    if (a) {
      for (const n of m.links) {
        const s = r.project(n);
        if (!s) continue;
        const f = ctx.createLinearGradient(a[0], a[1], s[0], s[1]);
        f.addColorStop(0, ink.plate);
        f.addColorStop(1, "transparent");
        ctx.strokeStyle = f;
        ctx.globalAlpha = 0.55;
        ctx.beginPath();
        ctx.moveTo(a[0], a[1]);
        ctx.lineTo(s[0], s[1]);
        ctx.stroke();
      }
      ctx.globalAlpha = 1;
      // A bracket around the chosen point.
      ctx.strokeStyle = ink.fg;
      ctx.lineWidth = 1.5;
      const d = 13;
      for (const [x, y] of [[-1, -1], [1, -1], [1, 1], [-1, 1]]) {
        ctx.beginPath();
        ctx.moveTo(a[0] + x * d, a[1] + y * (d - 6));
        ctx.lineTo(a[0] + x * d, a[1] + y * d);
        ctx.lineTo(a[0] + x * (d - 6), a[1] + y * d);
        ctx.stroke();
      }
      ctx.lineWidth = 1;
    }
  }
  const taken: [number, number, number, number][] = [...m.covered];
  const room = 18 + taken.length;
  const free = (b: [number, number, number, number]) => b[0] > 4 && b[1] > 4 && b[0] + b[2] < width - 4 && b[1] + b[3] < height - 4 && !taken.some((t) => b[0] < t[0] + t[2] + 4 && b[0] + b[2] + 4 > t[0] && b[1] < t[1] + t[3] + 3 && b[1] + b[3] + 3 > t[1]);
  const tag = (i: number, strong: boolean, brief = false) => {
    const s = r.project(i);
    if (!s || s[0] < 0 || s[1] < 0 || s[0] > width || s[1] > height) return;
    // On the globe a name on the far side would seem to belong to the near one.
    if (g.dots && !strong && s[2] > (r.projectAt(0, 0, 0)?.[2] ?? 0) + 0.1) return;
    const [name, more] = text(i);
    const sub = brief ? undefined : more;
    ctx.font = `600 11px ${font}`;
    const w1 = ctx.measureText(name).width;
    ctx.font = `11px ${font}`;
    const w = Math.max(w1, sub ? ctx.measureText(sub).width : 0) + 14;
    const h = sub ? 33 : 19;
    for (const [dx, dy] of [[26, -22], [-26 - w, -22], [26, 14], [-26 - w, 14], [40, -46], [-40 - w, 38], [-w / 2, -52], [-w / 2, 34]]) {
      const b: [number, number, number, number] = [Math.round(s[0] + dx), Math.round(s[1] + dy), w, h];
      if (!free(b)) continue;
      taken.push(b);
      ctx.strokeStyle = strong ? ink.fg : ink.mute;
      ctx.beginPath();
      ctx.moveTo(s[0], s[1]);
      ctx.lineTo(dx >= 0 ? b[0] : dx < -w ? b[0] + w : b[0] + w / 2, dy < 0 ? b[1] + h - 0.5 : b[1] + 0.5);
      ctx.globalAlpha = strong ? 0.9 : 0.45;
      ctx.stroke();
      ctx.globalAlpha = 1;
      ctx.fillStyle = strong ? ink.plate : ink.box;
      ctx.fillRect(...b);
      if (!strong) {
        ctx.strokeStyle = ink.line;
        ctx.strokeRect(b[0] + 0.5, b[1] + 0.5, w - 1, h - 1);
      }
      ctx.fillStyle = strong ? ink.plateInk : ink.fg;
      ctx.font = `600 11px ${font}`;
      ctx.fillText(name, b[0] + 7, b[1] + 10);
      if (sub) {
        ctx.fillStyle = strong ? ink.plateInk : ink.mute;
        ctx.font = `11px ${font}`;
        ctx.fillText(sub, b[0] + 7, b[1] + 23);
      }
      return;
    }
  };
  if (m.hovered >= 0) tag(m.hovered, true);
  if (m.selected >= 0 && m.selected !== m.hovered) tag(m.selected, true);
  if (!quiet) for (const i of [...m.lit, ...m.labels]) if (i !== m.hovered && i !== m.selected && r.visible(i) && taken.length < room) tag(i, false, m.brief);
}
