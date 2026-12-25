import type { Core } from "@/lib/core/model";
import { fieldPoints, type Field } from "@/lib/core/field";
import { fmtPoints } from "@/lib/format";
import { textScale } from "@/lib/text-scale";
import { bloom, clamp, grain, mix, plain, smooth, TAU, tint, word, type Ink, type Pen } from "../stage/light";

/** A round number for the lines behind the points: about four of them. */
const stepOf = (most: number) => { const raw = most / 4; const p = 10 ** Math.floor(Math.log10(Math.max(1, raw))); return [1, 2, 2.5, 5, 10].map((x) => x * p).find((x) => x >= raw)!; };

/**
 * The championship of the constructors: a line for each, from no points to the points of the table, round by round. The winner of the table is
 * the one bright line, the own team the second; everybody else is there in the colour of the team, thin and quiet. Names stand at the heads of their lines and never on
 * each other. A dot is a race that constructor won. One soft light in the whole picture, at the head of the leader.
 */
export function fieldPainter(core: Core, field: Field, own: number) {
  const n = field.rounds.length;
  const top = field.sides[0].points[n - 1];
  /** Where each name stands now: names glide when two constructors change places. */
  let stands: number[] | null = null;
  let was = 0;
  return (el: HTMLCanvasElement, size: [number, number], ink: Ink, u: number, /** 0 to 1: how far the frame has come in. */ come: number, now: number) => {
    const c = el.getContext("2d", { alpha: false })!;
    const ui = textScale();
    const [w, h] = [size[0] / ui, size[1] / ui];
    const narrow = w < 760;
    const p: Pen = { c, w, h, grow: 1, t: 0, at: -1, look: [0, 0], ink, narrow };
    const k = el.width / w;
    c.setTransform(k, 0, 0, k, 0, 0);
    plain(p);
    c.fillStyle = ink.paper ? "#ffffff" : "#000000";
    c.fillRect(0, 0, w, h);
    const [x0, x1, y0, y1] = narrow ? [w * 0.1, w * 0.68, h * 0.12, h * 0.46] : [w * 0.52, w * 0.83, h * 0.15, h * 0.8];
    const lead = Math.max(...field.sides.map((s) => fieldPoints(s.points, u)));
    // The scale grows with whoever leads, so that the first rounds are as easy to see as the last.
    const most = Math.max(1, top * 0.22, lead) * 1.04;
    const X = (r: number) => mix(x0, x1, r / n);
    const Y = (v: number) => mix(y1, y0, v / most);
    const color = field.sides.map((s) => tint(core.nodes[s.node].c, ink));
    const a = smooth(come);

    // The frame: points to the left, the rounds below.
    c.lineWidth = 1;
    const step = stepOf(most);
    for (let v = 0; v < most; v += step) {
      const see = a * (v ? clamp((most - v) / (step * 0.35)) : 1);
      c.globalAlpha = see * (v ? 0.13 : 0.4);
      c.strokeStyle = ink.fg;
      c.beginPath(); c.moveTo(x0, Y(v)); c.lineTo(mix(x0, x1, a), Y(v)); c.stroke();
      word(p, String(v), x0 - 10, Y(v), { align: "right", color: ink.mute, a: see });
    }
    c.fillStyle = ink.fg;
    for (let i = 1; i <= n; i++) { c.globalAlpha = a * (i <= u ? 0.6 : 0.2); c.fillRect(X(i) - 0.5, y1 + 5, 1, i % 5 ? 4 : 8); }

    const head = X(u);
    const course = (s: Field["sides"][number]) => {
      const l: [number, number][] = [[X(0), Y(0)]];
      for (let i = 1; i <= Math.floor(u); i++) l.push([X(i), Y(s.points[i - 1])]);
      if (u % 1) l.push([head, Y(fieldPoints(s.points, u))]);
      return l;
    };
    const run = (l: [number, number][]) => { c.beginPath(); l.forEach(([x, y], i) => (i ? c.lineTo(x, y) : c.moveTo(x, y))); };
    c.lineJoin = c.lineCap = "round";
    if (u > 0) {
      // Under the first line a breath of its colour: it is what the picture is about.
      const l = course(field.sides[0]);
      const g = c.createLinearGradient(0, y0, 0, y1);
      g.addColorStop(0, `${color[0].slice(0, 7)}30`); g.addColorStop(1, `${color[0].slice(0, 7)}00`);
      c.globalAlpha = 1; c.fillStyle = g;
      run(l); c.lineTo(head, Y(0)); c.closePath(); c.fill();
      for (let i = field.sides.length - 1; i >= 0; i--) {
        const s = field.sides[i];
        const wide = i === 0 ? 3.25 : s.node === own ? 2.5 : i === 1 ? 1.75 : 1.25;
        c.globalAlpha = i === 0 || s.node === own ? 1 : i === 1 ? 0.85 : 0.55;
        c.strokeStyle = color[i]; c.lineWidth = wide;
        run(course(s)); c.stroke();
        c.globalAlpha = 1;
        c.fillStyle = i === 0 ? ink.fg : color[i];
        s.won.forEach((won, r) => { if (won && r + 1 <= u) { c.beginPath(); c.arc(X(r + 1), Y(s.points[r]), i === 0 ? 2.6 : 2.4, 0, TAU); c.fill(); } });
      }
      c.globalAlpha = 0.22; c.strokeStyle = ink.fg; c.lineWidth = 1;
      c.beginPath(); c.moveTo(head, y0 - 6); c.lineTo(head, y1); c.stroke();
      if (!ink.paper) {
        const y = Y(fieldPoints(field.sides[0].points, u));
        c.globalCompositeOperation = "lighter";
        const light = c.createRadialGradient(head, y, 0, head, y, 30);
        light.addColorStop(0, `${color[0].slice(0, 7)}66`); light.addColorStop(1, `${color[0].slice(0, 7)}00`);
        c.globalAlpha = 1; c.fillStyle = light; c.fillRect(head - 30, y - 30, 60, 60);
        plain(p);
      }
    }
    if (!ink.paper) { bloom(el, c, 0.22); grain(c); }
    plain(p);

    // The names, in the order of the points and moved apart where they would touch.
    const room = Math.min(narrow ? 17 : 24, (y1 - y0 + 24) / field.sides.length);
    const points = field.sides.map((s) => fieldPoints(s.points, u));
    const order = field.sides.map((_, i) => i).sort((i, j) => points[j] - points[i] || i - j);
    const want: number[] = [];
    let edge = -Infinity;
    for (const i of order) want[i] = edge = Math.max(edge + room, Y(points[i]));
    edge = y1 + 12;
    for (const i of [...order].reverse()) { want[i] = Math.min(want[i], edge); edge = want[i] - room; }
    const dt = Math.min(0.1, Math.max(0, (now - was) / 1000));
    const from: number[] = stands ?? want;
    was = now;
    stands = want.map((y, i) => from[i] + (y - from[i]) * Math.min(1, dt * 9));
    // Before the first round every line is at nothing, and a list of names would say an order that is not there yet.
    const said = smooth(u * 1.5);
    const right = x1 + (narrow ? 20 : 34);
    stands.forEach((y, i) => {
      const s = field.sides[i];
      const main = i === 0 || s.node === own;
      c.globalAlpha = said * (main ? 0.9 : 0.4); c.strokeStyle = color[i]; c.lineWidth = 1;
      c.beginPath(); c.moveTo(head + 5, Y(points[i])); c.lineTo(right - 14, y); c.lineTo(right - 6, y); c.stroke();
      const px = Math.min(room * 0.8, i === 0 ? (narrow ? 14 : 19) : narrow ? 11 : 14);
      // The points come first and stand in a column, so that they can be compared.
      const shown = u % 1 ? Math.floor(points[i]) : points[i];
      const column = narrow ? 34 : 46;
      word(p, fmtPoints(shown), right + column, y, { size: px, weight: main ? 700 : 500, align: "right", color: main ? ink.fg : ink.mute, a: said });
      word(p, s.short, right + column + 10, y, { face: "sans", size: px, weight: main ? 800 : 600, color: main ? color[i] : ink.fg, a: said * (main ? 1 : 0.72) });
    });
    // The race the head is at.
    const at = Math.min(n - 1, Math.max(0, Math.ceil(u) - 1));
    const half = narrow ? 90 : 130;
    word(p, `Round ${field.rounds[at].round}  ${field.rounds[at].label}`, clamp(head, x0 + half, x1 - half + 60), y1 + 26, { size: narrow ? 11 : 13, align: "center", a: said });
    c.globalAlpha = 1;
  };
}
