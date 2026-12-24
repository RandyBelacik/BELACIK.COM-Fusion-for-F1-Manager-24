"use client";

import { Light, type Art } from "./canvas";
import { alpha, eyeOf, halo, shine, smooth, TAU, tube } from "./light";

/** The Core without a career: its field lines stand there unlit, and one ember waits in the middle. It shows no data. */
const COLD: Art<{ lost: boolean }> = {
  takes: 2.6,
  alive: true,
  rest: 2,
  bloom: 0.7,
  paint: (p, { lost }) => {
    const { c, w, h, t, grow, ink, look, narrow } = p;
    const zoom = Math.min(w * (narrow ? 0.27 : 0.17), h * 0.3);
    const at = eyeOf({ yaw: t * 0.05 + look[0] * 0.25, pitch: 0.34 + look[1] * 0.12, far: 5.2, zoom, x: narrow ? w * 0.5 : w * 0.7, y: h * (narrow ? 0.46 : 0.5) });
    shine(p);
    const lines = 84;
    const beat = 0.5 + 0.5 * Math.sin(t * 1.15);
    c.lineWidth = 1;
    for (let i = 0; i < lines; i++) {
      const a = (i / lines) * TAU;
      const come = smooth((grow - 0.3 * ((i * 0.618) % 1)) / 0.7);
      if (!come) continue;
      // One line in a few is broken where the address leads nowhere.
      const cut = lost && i % 5 === 2 ? 0.55 : 1;
      c.beginPath();
      for (let k = 0; k <= 48 * come * cut; k++) {
        const b = Math.PI + (k / 48) * TAU;
        const r = 1 + 0.86 * Math.cos(b);
        const [x, y] = at(Math.cos(a) * r, Math.sin(b) * 0.95, Math.sin(a) * r);
        if (k) c.lineTo(x, y); else c.moveTo(x, y);
      }
      // A warm breath runs round the ring, as if it wanted to start.
      const warm = Math.max(0, Math.cos(a - t * 0.7)) ** 14;
      c.strokeStyle = warm > 0.02 ? ink.accent : ink.fg;
      c.globalAlpha = (ink.paper ? 0.2 : 0.085) + warm * 0.4 * (lost ? 0.3 : 1);
      c.stroke();
    }
    c.globalAlpha = 1;
    const [x, y] = at(0, 0, 0);
    const [, top] = at(0, 0.62, 0);
    halo(p, x, y, zoom * (0.55 + 0.12 * beat), ink.accent, (0.26 + 0.18 * beat) * grow);
    tube(p, () => { c.moveTo(x, y + (y - top) * 0.55 * grow); c.lineTo(x, y - (y - top) * 0.55 * grow); }, alpha(ink.accent, 0.4 + 0.4 * beat), 2.2, 0.5 + 0.4 * beat);
    // What rises from an ember.
    for (let i = 0; i < 26; i++) {
      const life = (t * (0.05 + 0.04 * ((i * 0.37) % 1)) + i * 0.618) % 1;
      const sway = Math.sin(t * 0.6 + i * 2.4) * 0.12 * life;
      const [sx, sy, k] = at(Math.cos(i * 2.4) * 0.5 * life + sway, life * 1.9 - 0.1, Math.sin(i * 2.4) * 0.5 * life);
      c.globalAlpha = Math.sin(life * Math.PI) * 0.7 * grow;
      c.fillStyle = ink.accent;
      c.beginPath(); c.arc(sx, sy, 1.1 * k, 0, TAU); c.fill();
    }
  },
};

export function ColdLight({ lost = false }: { lost?: boolean }) {
  return <Light data={LOST[Number(lost)]} art={COLD} label={lost ? "The Core with broken lines" : "The Core without light"} />;
}
const LOST = [{ lost: false }, { lost: true }];
