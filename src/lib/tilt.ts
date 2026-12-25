/**
 * How the device in the hand is tilted, against the way it was held a moment ago: pictures lean with it like something behind
 * glass. Nothing is asked for: where a browser wants a permission first (iOS), or without a sensor, everything stays as it is.
 */
export type Tilt = readonly [across: number, along: number];
type Held = { beta: number | null; gamma: number | null };

/** Which way is down, seen from the screen. The angles alone jump when a phone is held upright; this does not. */
export function down({ beta, gamma }: Held): Tilt | null {
  if (beta == null || gamma == null || !Number.isFinite(beta + gamma)) return null;
  const [b, g] = [(beta * Math.PI) / 180, (gamma * Math.PI) / 180];
  return [Math.cos(b) * Math.sin(g), Math.sin(b)];
}

const limit = (x: number) => Math.max(-1, Math.min(1, x));
/** Follows the tilt: about 20 degrees against the usual hold are 1. The usual hold is learned within a few seconds, so the picture comes back by itself. */
export function follow() {
  let usual: [number, number] | null = null;
  let last = 0;
  return (held: Held, at: number): Tilt => {
    const now = down(held);
    if (!now) return [0, 0];
    if (!usual) { usual = [now[0], now[1]]; last = at; }
    const k = 1 - Math.exp(-Math.max(0, at - last) / 4000);
    last = at;
    const off: Tilt = [limit((now[0] - usual[0]) * 2.9), limit((now[1] - usual[1]) * 2.9)];
    usual = [usual[0] + (now[0] - usual[0]) * k, usual[1] + (now[1] - usual[1]) * k];
    return off;
  };
}

const hears = new Set<(t: Tilt) => void>();
let stop: (() => void) | null = null;
/** Whether nothing may move by itself, by the system or by the settings. */
export const still = () => document.documentElement.dataset.motion === "off" || matchMedia("(prefers-reduced-motion: reduce)").matches;

function begin() {
  const read = follow();
  let was: Tilt = [0, 0];
  const heard = (e: DeviceOrientationEvent) => {
    const t: Tilt = still() ? [0, 0] : read(e, performance.now());
    // A hand is never quite still: what cannot be seen is not worth a frame.
    if (Math.hypot(t[0] - was[0], t[1] - was[1]) < 0.02) return;
    was = t;
    // The screen turned to its side: across is along then.
    const side = ((screen.orientation?.angle ?? 0) * Math.PI) / 180;
    const [c, s] = [Math.round(Math.cos(side)), Math.round(Math.sin(side))];
    for (const f of hears) f([t[0] * c + t[1] * s, t[1] * c - t[0] * s]);
  };
  window.addEventListener("deviceorientation", heard);
  return () => window.removeEventListener("deviceorientation", heard);
}

/** Calls back with every tilt that can be seen, on devices that are held in a hand. */
export function onTilt(f: (t: Tilt) => void): () => void {
  if (typeof window === "undefined" || !("DeviceOrientationEvent" in window) || !matchMedia("(pointer: coarse)").matches) return () => {};
  hears.add(f);
  stop ??= begin();
  return () => { hears.delete(f); if (!hears.size) { stop?.(); stop = null; } };
}
