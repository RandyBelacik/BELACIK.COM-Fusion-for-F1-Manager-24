"use client";

import { Light, type Art } from "./canvas";
import { clamp, halo, mix, plain, shine, smooth, word, type Pen } from "./light";

/** Fields of the save on their way: a thread goes from the subject it belongs to to every page that shows it. */
export type PathData = { from: string[]; to: { name: string; href: string }[]; /** Subject and page of every thread. */ threads: [number, number][] };

type Row = { y: number; tall: number };
type Plan = { left: number; right: number; from: Row[]; to: Row[]; ends: [number, number][]; mid: number };
const TOP = 16;
/** The names stand in two columns, as high as they have threads. */
function plan(w: number, h: number, d: PathData): Plan {
  const rows = (count: number, of: 0 | 1): Row[] => {
    const n = Array.from({ length: count }, (_, i) => d.threads.filter((t) => t[of] === i).length);
    const all = n.reduce((a, b) => a + b, 0) || 1;
    const least = Math.min(17, (h - TOP * 2) / count);
    const free = Math.max(0, h - TOP * 2 - least * count);
    let y = TOP;
    return n.map((x) => { const tall = least + (free * x) / all; const row = { y, tall }; y += tall; return row; });
  };
  const [from, to] = [rows(d.from.length, 0), rows(d.to.length, 1)];
  const seen = [new Map<number, number>(), new Map<number, number>()];
  const many = [0, 1].map((of) => { const m = new Map<number, number>(); for (const t of d.threads) m.set(t[of], (m.get(t[of]) ?? 0) + 1); return m; });
  const slot = (of: 0 | 1, i: number, row: Row) => { const k = seen[of].get(i) ?? 0; seen[of].set(i, k + 1); const pad = Math.min(row.tall * 0.22, 7); return row.y + pad + ((k + 0.5) / many[of].get(i)!) * (row.tall - pad * 2); };
  const side = w < 640 ? Math.min(118, w * 0.33) : 208;
  return { left: side, right: w - side, from, to, ends: d.threads.map(([a, b]) => [slot(0, a, from[a]), slot(1, b, to[b])]), mid: h / 2 };
}
const plans = new WeakMap<PathData, Map<string, Plan>>();
const planOf = (w: number, h: number, d: PathData) => { const m = plans.get(d) ?? plans.set(d, new Map()).get(d)!; const k = `${Math.round(w)} ${Math.round(h)}`; return m.get(k) ?? m.set(k, plan(w, h, d)).get(k)!; };

/** The place of a thread after a share of its way. All of them pass the database in the middle. */
function along(l: Plan, i: number, n: number, s: number): [number, number] {
  const [y0, y1] = l.ends[i];
  const waist = l.mid + ((i / Math.max(1, n - 1)) - 0.5) * 34;
  const x = mix(l.left, l.right, s);
  return [x, s < 0.5 ? mix(y0, waist, smooth(s * 2)) : mix(waist, y1, smooth(s * 2 - 1))];
}

function paint(p: Pen, d: PathData) {
  const { c, ink } = p;
  const l = planOf(p.w, p.h, d);
  const n = d.threads.length;
  const [cold, warm, end] = ink.paper ? ["#5b4a8a", ink.accent, "#3f55b8"] : ["#8f7fd0", ink.accent, "#9db4ff"];
  const g = c.createLinearGradient(l.left, 0, l.right, 0);
  g.addColorStop(0, cold); g.addColorStop(0.5, warm); g.addColorStop(1, end);
  shine(p);
  const till = smooth(p.grow);
  halo(p, (l.left + l.right) / 2, l.mid, p.h * 0.42, warm, 0.3 * smooth(p.grow * 2 - 0.6));
  const of = (i: number) => p.at < 0 || (p.at >= 1000 ? d.threads[i][1] === p.at - 1000 : d.threads[i][0] === p.at);
  c.strokeStyle = g; c.lineWidth = p.narrow ? 0.7 : 1;
  for (const lit of [false, true]) {
    c.globalAlpha = lit ? (p.at < 0 ? (ink.paper ? 0.3 : p.narrow ? 0.11 : 0.24) : p.narrow ? 0.5 : 0.85) : 0.05;
    c.beginPath();
    for (let i = 0; i < n; i++) {
      if (of(i) !== lit) continue;
      for (let k = 0; k <= 36; k++) { const s = (k / 36) * till; const [x, y] = along(l, i, n, s); if (k) c.lineTo(x, y); else c.moveTo(x, y); }
    }
    c.stroke();
  }
  // Fields on their way.
  if (p.grow >= 1) for (let i = 0; i < n; i += 5) {
    if (!of(i)) continue;
    const s = (p.t * 0.11 + i * 0.618) % 1;
    const [x, y] = along(l, i, n, s);
    halo(p, x, y, 7, s < 0.5 ? warm : end, 0.8);
    c.globalAlpha = 0.95; c.fillStyle = ink.paper ? ink.fg : "#ffffff"; c.fillRect(x - 1, y - 1, 2, 2);
  }
  c.globalAlpha = 1;
  // The posts at both ends, one for each name.
  for (const [rows, x, col, base] of [[l.from, l.left, cold, 0], [l.to, l.right, end, 1000]] as const)
    rows.forEach((r, i) => { c.fillStyle = col; c.globalAlpha = p.at >= 0 && p.at !== base + i ? 0.35 : 1; c.fillRect(x - 1.5, r.y + 3, 3, Math.max(2, r.tall - 6)); });
  c.globalAlpha = 1;
  plain(p);
}

function words(p: Pen, d: PathData) {
  const l = planOf(p.w, p.h, d);
  const a = clamp(p.grow * 3 - 1);
  const size = p.narrow ? 11 : 13;
  const put = (text: string, r: Row, x: number, align: CanvasTextAlign, on: boolean) => word(p, p.narrow && text.length > 14 ? `${text.slice(0, 12).trimEnd()}…` : text, x, r.y + r.tall / 2, { face: "sans", weight: on && p.at >= 0 ? 800 : 600, size, align, a: a * (p.at >= 0 && !on ? 0.45 : 1), color: p.ink.fg });
  d.from.forEach((t, i) => put(t, l.from[i], l.left - 12, "right", p.at === i));
  d.to.forEach((t, i) => put(t.name, l.to[i], l.right + 12, "left", p.at === 1000 + i));
}

function hit(x: number, y: number, w: number, h: number, d: PathData) {
  const l = planOf(w, h, d);
  const [rows, base] = x < w * 0.4 ? [l.from, 0] : x > w * 0.6 ? [l.to, 1000] : [[], 0];
  const i = rows.findIndex((r) => y >= r.y && y < r.y + r.tall);
  return i < 0 ? -1 : base + i;
}
const art: Art<PathData> = { paint, words, hit, alive: true, takes: 2.2, rest: 5, bloom: 0.34 };

/** The way of every field that is read, from the subject it belongs to through the database to the pages that show it. */
export function PathLight({ data, label }: { data: PathData; label: string }) {
  return (
    <Light
      data={data} art={art} label={label} href={(i) => (i >= 1000 ? (data.to[i - 1000]?.href ?? null) : null)}
      says={(i) => { const n = data.threads.filter((t) => (i >= 1000 ? t[1] === i - 1000 : t[0] === i)).length; return i >= 1000 ? `${data.to[i - 1000]?.name}: made from ${n} fields` : `${data.from[i]}: ${n} threads`; }}
    />
  );
}
