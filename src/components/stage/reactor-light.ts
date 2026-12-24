import { STAGES } from "@/ingestion/browser/stages";
import { clamp, eyeOf, halo, mix, plain, shine, smooth, TAU, word, type Ink, type Pen } from "./light";
import { ribbon, type Spot } from "./ribbon";

/** A ring stands for one step of the import. `heat` is how far it has lit up, 0 to 1. */
export type ReactorRing = { heat: number; on: boolean; /** Pieces done of those the step counts, 0 to 1. */ share: number | null; end?: "failed" | "cancelled" };
export type Reactor = {
  rings: ReactorRing[];
  /** The light in the middle that waits: 0 dark, 1 a file is there. */
  pilot: number;
  /** Rows of the save as points on a sphere, and when each table was read. */
  dots: { x: number; y: number; z: number; table: number }[];
  /** 0 not read yet, otherwise 1 falling to 0 while a table that was just read cools down, less than 0 afterwards. */
  read: (table: number) => number;
};

/** The colours of the look the page has now. */
export function inkOf(el: Element): Ink {
  const s = getComputedStyle(el);
  const v = (k: string, d: string) => s.getPropertyValue(k).trim() || d;
  const hex = (k: string, d: string) => { const x = v(k, d); return /^#[0-9a-f]{6}$/i.test(x) ? x : d; };
  const paper = document.documentElement.dataset.look === "light";
  const probe = document.createElement("i");
  probe.style.color = "var(--color-accent)";
  el.parentElement!.append(probe);
  const rgb = getComputedStyle(probe).color.match(/[\d.]+/g)?.slice(0, 3).map(Number) ?? [255, 74, 141];
  probe.remove();
  return {
    paper, bg: hex("--color-bg", paper ? "#f1eeea" : "#07060a"), fg: hex("--color-fg", "#f5eff6"), mute: hex("--color-fg-3", "#9d91a4"), line: hex("--color-line-strong", "#453a53"),
    accent: `#${rgb.map((n) => Math.round(n).toString(16).padStart(2, "0")).join("")}`, second: hex("--color-second", "#6fd0ff"), gold: paper ? "#8a6a00" : "#ffcf5c",
    sans: `${v("--font-ui", "Archivo")}, sans-serif`, mono: `${v("--font-code", "monospace")}, monospace`,
  };
}

const LOSS = "#ff6a3c";
const PARTS = 40;
/** The rings stand above one another around the save, the narrowest in the middle. */
const shape = (i: number, n: number) => { const y = (i - (n - 1) / 2) * 0.2; return { y, r: 0.94 * Math.sqrt(1 + (y * 1.15) ** 2) }; };

export function paintReactor(p: Pen, d: Reactor) {
  const { c, ink, t } = p;
  const [cx, cy] = p.narrow ? [p.w * 0.5, p.h * 0.5] : [p.w * 0.665, p.h * 0.335];
  const zoom = p.narrow ? Math.min(p.w * 0.27, p.h * 0.31) : Math.min(p.h * 0.258, p.w * 0.145);
  const see = eyeOf({ yaw: 0, pitch: 0.5, far: 4.2, zoom, x: cx, y: cy });
  const n = d.rings.length;
  const heat = d.rings.reduce((a, r) => a + r.heat, 0) / n;
  const thick = (p.narrow ? 7 : 14) * (zoom / 230 + 0.25);
  const metal = ink.paper ? { body: "#d9d2ca", top: "#8c8192", low: "#b9b0b6" } : { body: "#110d1a", top: "#8a7ba8", low: "#33284a" };
  const arc = (i: number, from: number, to: number, lift = 0): Spot[] => {
    const { y, r } = shape(i, n);
    const steps = Math.max(2, Math.ceil((Math.abs(to - from) / TAU) * PARTS * 2));
    return Array.from({ length: steps + 1 }, (_, k): Spot => { const a = mix(from, to, k / steps); const [px, py, s] = see(Math.cos(a) * r, y, Math.sin(a) * r); return [px, py + lift * s, s]; });
  };
  shine(p);
  halo(p, cx, cy, zoom * 2.5, ink.accent, 0.05 + 0.1 * d.pilot + 0.26 * heat);
  /** One half of every ring: the far one before what stands inside, the near one after it. */
  const half = (near: boolean) => {
    const [a0, a1] = near ? [0, TAU / 2] : [TAU / 2, TAU];
    for (let i = 0; i < n; i++) {
      const up = smooth(p.grow * 2.2 - (i / n) * 1.2);
      if (up <= 0) continue;
      const ring = d.rings[i];
      const col = ring.end === "failed" ? LOSS : ring.end === "cancelled" ? ink.mute : ink.accent;
      const all = arc(i, a0, a1);
      // The ring itself: dark metal that catches a little light on its upper edge.
      plain(p);
      ribbon({ ...p, ink: { ...ink, paper: true } }, all, metal.body, thick * 0.8 * up, 1);
      c.lineCap = "round";
      for (const [lift, color, wide, a] of [[-thick * 0.42, metal.top, 1.5, near ? 0.95 : 0.5], [thick * 0.42, metal.low, 1, 0.8]] as const) {
        // Polished on the left, where the light of the page falls on it.
        const g = c.createLinearGradient(cx - zoom * 1.2, 0, cx + zoom * 1.2, 0);
        g.addColorStop(0, metal.low); g.addColorStop(0.28, color); g.addColorStop(0.55, metal.low); g.addColorStop(0.86, color); g.addColorStop(1, metal.low);
        c.strokeStyle = g; c.lineWidth = wide; c.globalAlpha = a * up; c.beginPath();
        arc(i, a0, a1, lift).forEach(([x, y], k) => (k ? c.lineTo(x, y) : c.moveTo(x, y))); c.stroke();
      }
      shine(p);
      const body = near ? 1 : 0.62;
      if (ring.heat > 0.01 && !ring.on) ribbon(p, ring.end === "failed" ? arc(i, near ? 0.35 : a0, near ? 1.1 : a1) : all, col, thick * 0.5, ring.heat * body);
      if (ring.on) {
        // Running: what is done stands still, the light that works goes round.
        ribbon(p, all, col, thick * 0.4, 0.22 * body);
        if (ring.share) { const end = ring.share * TAU; const [x, y] = [Math.max(a0, 0), Math.min(a1, end)]; if (y > x) ribbon(p, arc(i, x, y), col, thick * 0.5, 0.75 * body); }
        const head = (t * 1.9) % TAU;
        for (let k = 0; k < 9; k++) {
          const a = (((head - k * 0.13) % TAU) + TAU) % TAU;
          if (a < a0 || a >= a1) continue;
          ribbon(p, arc(i, Math.max(a0, a - 0.075), Math.min(a1, a + 0.075)), col, thick * (0.62 - k * 0.04), (1 - k / 9) ** 1.6 * body);
        }
      }
    }
  };
  half(false);
  // The place of the save. Before one is there only a pilot light burns.
  const [px, py] = see(0, 0, 0);
  const still = 0.8 + 0.2 * Math.sin(t * 1.3);
  if (d.dots.length) {
    const spin = t * 0.18;
    const [s, k] = [Math.sin(spin), Math.cos(spin)];
    const rest = ink.paper ? "#a89db0" : "#5a4b74";
    halo(p, px, py, zoom * 1.1, ink.accent, 0.2 + 0.3 * heat);
    for (const dot of d.dots) {
      const [x, z] = [dot.x * k + dot.z * s, dot.z * k - dot.x * s];
      const fresh = d.read(dot.table);
      const lit = fresh !== 0;
      const hot = Math.max(0, fresh);
      const out = (0.66 + hot * 0.16) * smooth(p.grow * 2);
      const [sx, sy, size] = see(x * out, dot.y * out, z * out);
      const near = clamp((z + 1.1) / 2.2);
      const wide = (lit ? 1.5 + hot * 2 : 1) * size * (zoom / 230) * (p.narrow ? 1.5 : 1.1);
      c.globalAlpha = (lit ? 0.9 : 0.55) * (0.2 + 0.8 * near);
      c.fillStyle = !lit ? rest : hot > 0.35 ? (ink.paper ? ink.fg : "#ffffff") : ink.accent;
      c.fillRect(sx - wide / 2, sy - wide / 2, wide, wide);
    }
    c.globalAlpha = 1;
  } else {
    halo(p, px, py, zoom * mix(0.34, 0.9, d.pilot), ink.accent, (0.35 + 0.5 * d.pilot) * still * smooth(p.grow * 2));
    halo(p, px, py, zoom * mix(0.09, 0.2, d.pilot), ink.paper ? ink.accent : "#ffffff", (0.8 + 0.2 * d.pilot) * smooth(p.grow * 2));
  }
  half(true);
  plain(p);
}

/** The names of the steps beside their rings. */
export function nameReactor(p: Pen, d: Reactor) {
  if (p.narrow) return;
  const zoom = Math.min(p.h * 0.258, p.w * 0.145);
  const see = eyeOf({ yaw: 0, pitch: 0.5, far: 4.2, zoom, x: p.w * 0.665, y: p.h * 0.335 });
  d.rings.forEach((ring, i) => {
    const { y, r } = shape(i, d.rings.length);
    const [x, sy] = see(Math.cos(0.14) * r, y, Math.sin(0.14) * r);
    const a = smooth(p.grow * 3 - 1.2 - i * 0.1);
    const lit = ring.on || ring.heat > 0.5;
    p.c.globalAlpha = a * (lit ? 0.9 : 0.4); p.c.fillStyle = lit ? p.ink.fg : p.ink.mute;
    p.c.fillRect(x + 12, sy, 16, 1);
    word(p, STAGES[i].label.replace(/ in your .*/, ""), x + 36, sy, { face: "sans", size: 12, weight: lit ? 700 : 500, a, color: ring.end === "failed" ? (p.ink.paper ? "#b8391a" : LOSS) : lit ? p.ink.fg : p.ink.mute });
  });
  p.c.globalAlpha = 1;
}
