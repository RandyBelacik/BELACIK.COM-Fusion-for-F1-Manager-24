import type { Note } from "@/lib/core/score";
import type { Cue } from "./cues";

/**
 * The instrument the Core is played on: bells made of partials, a low drum, wind and soft chords in a large hall. Everything is made in
 * the browser, no file is loaded. It is silent until somebody turns it on. Whatever is played can be given a moment ahead, so that it
 * leaves the loudspeaker when the picture shows it.
 */
export function createSound() {
  type Into = { dry: GainNode; room: ConvolverNode; hand: GainNode; out: DynamicsCompressorNode; hiss: AudioBuffer };
  let ctx: AudioContext | null = null;
  let into: Into | null = null;
  let base: { hz: number; open: BiquadFilterNode; stop: () => void } | null = null;
  let [on, held, level, tape]: [boolean, boolean, number, MediaStreamAudioDestinationNode | null] = [false, false, 0.8, null];
  const wake = () => void (on && ctx?.state === "suspended" && ctx.resume());

  const begin = () => {
    if (ctx) return ctx;
    ctx = new AudioContext({ latencyHint: "interactive" });
    const [out, hand, dry, room, wet, dark] = [ctx.createDynamicsCompressor(), ctx.createGain(), ctx.createGain(), ctx.createConvolver(), ctx.createGain(), ctx.createBiquadFilter()];
    // The echo of a hall: a few early answers of the walls, then noise that dies away and grows darker over four seconds.
    const long = Math.round(ctx.sampleRate * 4);
    const echo = ctx.createBuffer(2, long, ctx.sampleRate);
    for (let ch = 0; ch < 2; ch++) {
      const d = echo.getChannelData(ch);
      let soft = 0;
      for (let i = 0; i < long; i++) { const far = i / long; soft += (Math.random() * 2 - 1 - soft) * (0.85 - 0.75 * far); d[i] = soft * (1 - far) ** 3.4 * Math.min(1, i / (ctx.sampleRate * 0.012)); }
      for (const [k, ms] of [11, 19, 31, 47].entries()) d[Math.round(((ms + ch * 3) / 1000) * ctx.sampleRate)] += 0.5 / (k + 1);
    }
    room.buffer = echo;
    const hiss = ctx.createBuffer(1, ctx.sampleRate * 2, ctx.sampleRate);
    const h = hiss.getChannelData(0);
    for (let i = 0; i < h.length; i++) h[i] = Math.random() * 2 - 1;
    out.threshold.value = -16; out.ratio.value = 5; out.attack.value = 0.004; out.release.value = 0.22;
    dry.gain.value = 0.34; wet.gain.value = 0.3; hand.gain.value = held ? 0 : level;
    dark.type = "highpass"; dark.frequency.value = 140;
    dry.connect(hand); room.connect(dark).connect(wet).connect(hand); hand.connect(out); out.connect(ctx.destination);
    into = { dry, room, hand, out, hiss };
    return ctx;
  };
  /** From where to where it is heard, over so many seconds. */
  const placed = (g: AudioNode, side: number, to = side, at = 0, long = 0) => {
    const pan = ctx!.createStereoPanner();
    pan.pan.setValueAtTime(Math.max(-1, Math.min(1, side)), at);
    if (to !== side) pan.pan.linearRampToValueAtTime(Math.max(-1, Math.min(1, to)), at + long);
    g.connect(pan); pan.connect(into!.dry); pan.connect(into!.room);
    // Without this the graph would keep every tone that was ever played.
    return () => { g.disconnect(); pan.disconnect(); };
  };
  /** One tone that swells and dies away; `fall`: the pitch it sinks to. */
  const ring = (hz: number, loud: number, long: number, side: number, at: number, type: OscillatorType = "sine", rise = 0.006, fall?: number) => {
    const [o, g] = [ctx!.createOscillator(), ctx!.createGain()];
    o.type = type;
    o.frequency.setValueAtTime(hz, at);
    if (fall) o.frequency.exponentialRampToValueAtTime(fall, at + Math.min(0.18, long));
    g.gain.setValueAtTime(0, at);
    g.gain.linearRampToValueAtTime(loud, at + rise);
    g.gain.exponentialRampToValueAtTime(0.0001, at + Math.max(rise + 0.02, long));
    o.connect(g);
    o.onended = placed(g, side);
    o.start(at); o.stop(at + long + 0.05);
  };
  /** Noise through a band that wanders from one pitch to the next: wind, a car that passes, a swell. `top`: the share of the time at which it is loudest. */
  const wind = (at: number, long: number, loud: number, [f0, f1, f2]: [number, number, number], [from, to]: [number, number], top: number, narrow = 1.2) => {
    const [n, f, g] = [ctx!.createBufferSource(), ctx!.createBiquadFilter(), ctx!.createGain()];
    n.buffer = into!.hiss; n.loop = true;
    f.type = "bandpass"; f.Q.value = narrow;
    f.frequency.setValueAtTime(f0, at); f.frequency.exponentialRampToValueAtTime(f1, at + long * top); f.frequency.exponentialRampToValueAtTime(f2, at + long);
    g.gain.setValueAtTime(0.0001, at); g.gain.exponentialRampToValueAtTime(loud, at + long * top); g.gain.exponentialRampToValueAtTime(0.0001, at + long);
    n.connect(f).connect(g);
    n.onended = placed(g, from, to, at, long);
    n.start(at, Math.random()); n.stop(at + long + 0.05);
  };
  const boom = (at: number, loud: number) => { ring(150, loud, 1.3, 0, at, "sine", 0.003, 41); wind(at, 0.14, loud * 0.35, [900, 500, 160], [0, 0], 0.05, 0.7); };
  /** A bell. Its upper partials are louder, the harder it is struck, and die away sooner. */
  const bell = (n: Note, at: number, loud: number) => {
    const hard = n.won ? 1.5 : 1;
    ring(n.hz, 0.3 * loud, 1.7, n.side, at);
    ring(n.hz * 2.002, 0.1 * loud * hard, 1.1, n.side, at);
    ring(n.hz * 3.011, 0.045 * loud * hard, 0.7, -n.side, at);
    ring(n.hz * 0.5, 0.1 * loud, 1.2, n.side * 0.4, at, "triangle", 0.012);
    if (n.won) { ring(n.hz * 4.07, 0.045 * loud, 2.6, n.side, at); ring(n.hz * 5.43, 0.026 * loud, 1.9, -n.side, at); ring(n.hz * 1.4983, 0.09 * loud, 2, -n.side * 0.6, at, "sine", 0.02); }
  };
  const chord = (at: number, tones: number, loud: number, low = 110) => {
    const all = [1, 1.4983, 2, 2.3784, 2.9966, 4, 5.9932].slice(0, tones);
    all.forEach((k, i) => { for (const off of [0.997, 1.003]) ring(low * k * off, (0.13 * loud) / Math.sqrt(1 + i * 0.6), 4.5 + i * 0.3, ((i % 2) * 2 - 1) * 0.12 * i, at + i * 0.035, i ? "triangle" : "sine", 0.09); });
  };
  const quiet = () => { base?.stop(); base = null; };
  const ready = () => on && ctx != null && into != null && ctx.state === "running";
  const turn = (to: number, fast = 0.05) => { if (ctx && into) { into.hand.gain.cancelScheduledValues(ctx.currentTime); into.hand.gain.setTargetAtTime(to, ctx.currentTime, fast); } };
  return {
    /** Turns it on or off. A browser lets nothing sound before the first press on the page; from then on it does. */
    set(next: boolean) {
      if (next === on) return;
      on = next;
      if (on) { begin(); wake(); window.addEventListener("pointerdown", wake); window.addEventListener("keydown", wake); }
      else { quiet(); window.removeEventListener("pointerdown", wake); window.removeEventListener("keydown", wake); void ctx?.suspend(); }
    },
    /** How loud, 0 to 1. */
    volume(v: number) { level = Math.max(0, Math.min(1, v)) ** 1.6; if (!held) turn(level); },
    /** While the picture waits, nothing is heard; what was on its way is gone. */
    hold(wait: boolean) { if (wait !== held) { held = wait; turn(held ? 0 : level, held ? 0.04 : 0.02); } },
    /** Seconds from a call to the ear. */
    late: () => (ctx ? Math.min(0.3, ctx.outputLatency || ctx.baseLatency || 0) : 0),
    /** Plays a note now, or in so many seconds. */
    note(n: Note, wait = 0, loud = 1) {
      if (!ready()) return;
      const at = ctx!.currentTime + Math.max(0, wait);
      bell(n, at, loud);
      if (n.turn) { boom(at, 0.9); ring(82.4, 0.3, 1.8, 0, at, "triangle", 0.004); }
      if (n.end) { boom(at, 1); chord(at, 6, 0.9, 220); }
    },
    /** One moment of a scene, in so many seconds; `slow`: how much slower than written the scene runs. */
    cue(c: Cue, wait: number, slow = 1) {
      if (!ready()) return;
      const at = ctx!.currentTime + Math.max(0, wait);
      if (c.is === "note") this.note(c.note, wait, c.loud);
      else if (c.is === "lamp") { ring(440, 0.16, 0.22, 0, at, "square", 0.004); ring(440, 0.3, 0.3, 0, at); }
      else if (c.is === "go") { ring(880, 0.3, 0.7, 0, at); ring(880, 0.08, 0.5, 0, at, "square"); boom(at, 1); wind(at, 1.1, 0.24, [300, 2600, 700], [-0.4, 0.4], 0.12); }
      else if (c.is === "air") wind(at, c.long * slow, 0.11 * c.loud, [180, 1500, 260], [-0.6, 0.5], 0.72, 0.8);
      else if (c.is === "lap") { const l = c.long * slow; wind(at, l, 0.1 * c.loud, [320, 1700, 520], [-0.9, 0.9], 0.55, 3.2); }
      else if (c.is === "point") ring(c.hz, 0.035, 0.09, c.side, at, "sine", 0.002);
      else if (c.is === "beat") ring(92, 0.42 * c.loud, 0.34, 0, at, "sine", 0.004, 46);
      else if (c.is === "rise") { const l = c.long * slow; wind(at, l, 0.2, [240, 4200, 5200], [0, 0], 0.96, 2.4); ring(110, 0.12, l, 0, at, "sawtooth", l * 0.94); }
      else chord(at, c.tones, c.loud);
    },
    /** A low tone that stands under a scene until the next one. */
    under(hz: number | null) {
      if (hz == null || !ready()) return quiet();
      if (base?.hz === hz) return;
      quiet();
      const now = ctx!.currentTime;
      const [g, low] = [ctx!.createGain(), ctx!.createBiquadFilter()];
      low.type = "lowpass"; low.frequency.value = 180; low.Q.value = 0.8;
      g.gain.setValueAtTime(0, now); g.gain.linearRampToValueAtTime(0.12, now + 1.6);
      const all = [1, 1.004, 1.4983, 2.003].map((k, i) => { const [o, v] = [ctx!.createOscillator(), ctx!.createGain()]; o.type = "sawtooth"; o.frequency.value = (hz / 2) * k; v.gain.value = i > 1 ? 0.4 : 1; o.connect(v).connect(low); o.start(); return o; });
      low.connect(g); g.connect(into!.dry); g.connect(into!.room);
      base = { hz, open: low, stop: () => { const t = ctx!.currentTime; g.gain.cancelScheduledValues(t); g.gain.setTargetAtTime(0, t, 0.5); all.forEach((o) => o.stop(t + 3)); all[0].onended = () => { low.disconnect(); g.disconnect(); }; } };
    },
    /** How bright that low tone is, 0 to 1: it opens with the scene. */
    open(x: number) { if (base && ctx) base.open.frequency.setTargetAtTime(170 + 620 * Math.min(1, Math.max(0, x)) ** 1.5, ctx.currentTime, 0.12); },
    /** What is heard, as a track for a video. */
    track(): MediaStreamTrack | null {
      if (!on || !ctx || !into) return null;
      if (!tape) { tape = ctx.createMediaStreamDestination(); into.out.connect(tape); }
      return tape.stream.getAudioTracks()[0] ?? null;
    },
    end() { this.set(false); void ctx?.close(); ctx = null; into = null; tape = null; },
  };
}
export type Sound = ReturnType<typeof createSound>;
