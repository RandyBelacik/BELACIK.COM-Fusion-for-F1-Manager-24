"use client";

import "./stage-a.css";
import { Light, type Art } from "./canvas";
import { alpha, clamp, halo, mix, out, plain, shine, smooth, tint, turn, type Pen } from "./light";
import { meet } from "./meet";
import { clear } from "./words";

/** Two entrants of a championship round by round. `leads` is the lead of the first over the second after each round, negative when behind. */
export type DuelData = { names: [string, string]; colors: [string | null, string | null]; leads: number[]; rounds: { id: number; round: number; name: string }[] };

/** Every round is a bar across, the first at the top and far away, the newest at the bottom, nearest and thickest. */
function rowsOf(w: number, h: number, d: DuelData) {
  const n = d.leads.length;
  const far = (i: number) => 1 / (1 + (n - 1 - i) * 0.055);
  const sum = d.leads.reduce((s, _, i) => s + far(i), 0);
  const top = w < 720 ? 30 : 40;
  const one = Math.min(30, (h - top - 26) / sum);
  let y = h - 26 - sum * one;
  return d.leads.map((lead, i) => { const high = one * far(i); y += high; return { x: w * meet(lead, d.leads), y: y - high / 2, high, k: far(i) }; });
}

function paint(p: Pen, d: DuelData) {
  const { c, ink, w } = p;
  const [a, b] = [tint(d.colors[0], ink), tint(d.colors[1], ink, ink.second)];
  const rows = rowsOf(p.w, p.h, d);
  const n = rows.length;
  shine(p);
  // Level: where neither is ahead.
  c.strokeStyle = ink.mute; c.globalAlpha = 0.5 * smooth(p.grow * 3); c.lineWidth = 1; c.setLineDash([2, 6]);
  c.beginPath(); c.moveTo(w / 2, rows[0].y - 14); c.lineTo(w / 2, rows[n - 1].y + 14); c.stroke(); c.setLineDash([]);
  const at = rows.map((r, i) => {
    const come = turn(p.grow, i, n, 0.45);
    // Both push all the time; the bar gives way by a pixel or two and comes back.
    const x = r.x + (p.grow >= 1 ? Math.sin(p.t * 1.1 + i * 0.45) * 1.8 * r.k : 0);
    return { ...r, x, come, force: out(come) };
  });
  at.forEach((r, i) => {
    if (r.come <= 0) return;
    const heat = (0.3 + 0.7 * r.k ** 2) * (p.at < 0 ? 1 : p.at === i ? 1.35 : 0.35);
    const thick = r.high * 0.56;
    for (const side of [0, 1] as const) {
      const col = side ? b : a;
      const edge = side ? w : 0;
      // Each comes from its own side and stops where the other holds it.
      const tip = mix(edge, r.x, r.force);
      const g = c.createLinearGradient(edge, 0, r.x, 0);
      g.addColorStop(0, alpha(col, 0)); g.addColorStop(0.45, alpha(col, ink.paper ? 0.18 : 0.1)); g.addColorStop(0.86, alpha(col, 0.62)); g.addColorStop(1, alpha(col, 1));
      c.fillStyle = g; c.globalAlpha = clamp(heat);
      c.fillRect(Math.min(edge, tip), r.y - thick / 2, Math.abs(tip - edge), thick);
      if (ink.paper) continue;
      const hot = c.createLinearGradient(edge, 0, r.x, 0);
      hot.addColorStop(0, alpha("#ffffff", 0)); hot.addColorStop(0.72, alpha("#ffffff", 0)); hot.addColorStop(1, alpha("#ffffff", 0.95));
      c.fillStyle = hot; c.globalAlpha = clamp(heat);
      c.fillRect(Math.min(edge, tip), r.y - thick * 0.16, Math.abs(tip - edge), thick * 0.32);
    }
    const met = smooth((r.come - 0.45) * 2.5);
    halo(p, r.x, r.y, (10 + r.high * 1.9) * met, ink.paper ? ink.fg : "#ffffff", 0.34 * heat * met);
  });
  // The front between the two, from round to round.
  const steps: [number, number, string][] = ink.paper ? [[2.2, 1, ink.fg]] : [[13, 0.07, "#ffffff"], [5, 0.16, "#ffffff"], [2, 1, "#ffffff"]];
  c.lineJoin = "round"; c.lineCap = "round";
  const done = at.filter((r) => r.come > 0.75);
  for (const [wide, al, s] of steps) for (let i = 1; i < done.length; i++) {
    c.globalAlpha = al * clamp(0.35 + done[i].k * 0.65); c.strokeStyle = s; c.lineWidth = wide * done[i].k;
    c.beginPath(); c.moveTo(done[i - 1].x, done[i - 1].y); c.lineTo(done[i].x, done[i].y); c.stroke();
  }
  if (done.length === n) { const l = at[n - 1]; halo(p, l.x, l.y, 70, ink.paper ? ink.fg : "#ffffff", 0.5); }
  plain(p);
}

function words(p: Pen, d: DuelData) {
  const rows = rowsOf(p.w, p.h, d);
  const a = smooth(p.grow * 3 - 2);
  clear(p, "Level", p.w / 2, rows[0].y - 24, 11, { align: "center", color: p.ink.mute, a });
  const i = p.at >= 0 ? p.at : d.leads.reduce((best, x, j) => (Math.abs(x) > Math.abs(d.leads[best]) ? j : best), 0);
  if (d.leads.length < 3 || (p.at < 0 && i === d.leads.length - 1)) return;
  const right = d.leads[i] > 0;
  clear(p, `${Math.abs(d.leads[i])}`, rows[i].x + (right ? 26 : -26), rows[i].y, 15, { face: "sans", weight: 800, align: right ? "left" : "right", a });
}

const hit = (_x: number, y: number, w: number, h: number, d: DuelData) => rowsOf(w, h, d).findIndex((r) => Math.abs(r.y - y) <= r.high / 2);

const art: Art<DuelData> = { paint, words, hit, alive: true, takes: 2.2, rest: 0, bloom: 0.42 };

/** Two colours pushing against each other, one bar for every round, with the lead where they meet. */
export function DuelLight({ data, label }: { data: DuelData; label: string }) {
  return <Light data={data} art={art} label={label} className="duel-art" says={(i) => { const x = data.leads[i]; return `After round ${data.rounds[i].round}, ${data.rounds[i].name}: ${x === 0 ? "level" : `${data.names[x > 0 ? 0 : 1]} ${Math.abs(x)} ahead`}`; }} href={(i) => `/races/${data.rounds[i].id}`} />;
}
