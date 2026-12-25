import { CHORDS, tone, type Note } from "@/lib/core/score";
import type { Cue } from "./cues";

/**
 * The instrument the Core is played on: a bell for the first side of a duel and a plucked string for the second, a soft drum with a pulse, and
 * chords of many voices that stand under all of it, in a large hall. Everything is made in
 * the browser, no file is loaded. It is silent until somebody turns it on. Whatever is played can be given a moment ahead, so that it
 * leaves the loudspeaker when the picture shows it.
 */
export function createSound() {
  type Into = { dry: GainNode; room: ConvolverNode; hand: GainNode; out: DynamicsCompressorNode; hiss: AudioBuffer };
  let ctx: AudioContext | null = null;
  let into: Into | null = null;
  let base: { chord: number; loud: number; open: BiquadFilterNode; stop: (at?: number) => void } | null = null;
  let [on, held, level, tape]: [boolean, boolean, number, MediaStreamAudioDestinationNode | null] = [false, false, 0.8, null];
  const wake = () => void (on && !document.hidden && ctx?.state === "suspended" && ctx.resume());
  /** A tab in the background is silent. */
  const seen = () => { if (document.hidden) void ctx?.suspend(); else wake(); };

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
    dry.gain.value = 0.66; wet.gain.value = 0.5; hand.gain.value = held ? 0 : level;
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
    ring(n.hz, 0.26 * loud, 2.1, n.side, at, "sine", 0.008);
    ring(n.hz * 2.002, 0.075 * loud * hard, 1.3, n.side, at);
    ring(n.hz * 3.011, 0.028 * loud * hard, 0.7, -n.side, at);
    // The small knock of the hammer.
    ring(n.hz * 6.1, 0.03 * loud * hard, 0.05, n.side, at, "sine", 0.001);
    if (n.won) { ring(n.hz * 4.07, 0.028 * loud, 2.8, n.side, at); ring(n.hz * 1.4983, 0.075 * loud, 2.4, -n.side * 0.6, at, "sine", 0.02); }
  };
  /** A plucked string: brighter at the beginning, and round when it dies away. */
  const string = (n: Note, at: number, loud: number) => {
    const [o, f, g] = [ctx!.createOscillator(), ctx!.createBiquadFilter(), ctx!.createGain()];
    o.type = "sawtooth"; o.frequency.value = n.hz;
    f.type = "lowpass"; f.Q.value = 1.1;
    f.frequency.setValueAtTime(Math.min(7000, n.hz * (n.won ? 9 : 6)), at); f.frequency.exponentialRampToValueAtTime(n.hz * 1.2, at + 0.5);
    g.gain.setValueAtTime(0, at); g.gain.linearRampToValueAtTime(0.17 * loud, at + 0.004); g.gain.exponentialRampToValueAtTime(0.0001, at + 1.6);
    o.connect(f).connect(g);
    const done = placed(g, n.side);
    o.onended = () => { done(); f.disconnect(); };
    o.start(at); o.stop(at + 1.65);
    ring(n.hz, 0.1 * loud, 1.9, n.side, at, "sine", 0.01);
    if (n.won) ring(n.hz * 1.4983, 0.07 * loud, 2.2, -n.side * 0.6, at, "sine", 0.02);
  };
  /** An engine that passes: two saws an octave apart, high while it comes and lower once it is gone, from one side to the other. */
  const engine = (at: number, long: number, loud: number, hz: number) => {
    const [f, g] = [ctx!.createBiquadFilter(), ctx!.createGain()];
    const mid = at + long / 2;
    f.type = "bandpass"; f.Q.value = 1.6;
    f.frequency.setValueAtTime(420, at); f.frequency.exponentialRampToValueAtTime(1500, mid); f.frequency.exponentialRampToValueAtTime(300, at + long);
    g.gain.setValueAtTime(0.0001, at); g.gain.exponentialRampToValueAtTime(loud, mid); g.gain.exponentialRampToValueAtTime(0.0001, at + long);
    const voices = [1, 2.01].map((k) => {
      const o = ctx!.createOscillator();
      o.type = "sawtooth";
      o.frequency.setValueAtTime(hz * k * 1.1, at); o.frequency.setValueAtTime(hz * k * 1.1, mid - long * 0.12); o.frequency.exponentialRampToValueAtTime(hz * k * 0.84, mid + long * 0.14);
      o.connect(f); o.start(at); o.stop(at + long + 0.05); return o;
    });
    f.connect(g);
    const done = placed(g, -0.9, 0.9, at, long);
    voices[0].onended = () => { done(); f.disconnect(); };
  };
  /** Rain on a roof: soft noise, and drops at no regular time. */
  const rain = (at: number, long: number, loud: number) => {
    wind(at, long, 0.03 * loud, [2600, 3400, 2400], [-0.3, 0.3], 0.4, 0.5);
    for (let k = 0; k < Math.min(26, long * 11); k++) ring(1700 + Math.random() * 2600, 0.012 * loud * Math.random(), 0.05, Math.random() * 1.6 - 0.8, at + Math.random() * long * 0.92, "sine", 0.001);
  };
  const chord = (at: number, tones: number, loud: number, low = 130.81) => {
    const all = [1, 1.4983, 2, 2.5198, 2.9966, 4, 5.0397].slice(0, tones);
    all.forEach((k, i) => { for (const off of [0.997, 1.003]) ring(low * k * off, (0.13 * loud) / Math.sqrt(1 + i * 0.6), 4.5 + i * 0.3, ((i % 2) * 2 - 1) * 0.12 * i, at + i * 0.035, i ? "triangle" : "sine", 0.09); });
  };
  const quiet = () => { base?.stop(); base = null; };
  /** A chord of soft voices that swells while the one before it goes. */
  const pad = (chord_: number, at: number, loud = 1) => {
    if (base?.chord === chord_ && base.loud === loud) return;
    const was = base;
    const [g, low] = [ctx!.createGain(), ctx!.createBiquadFilter()];
    low.type = "lowpass"; low.frequency.setValueAtTime(was?.open.frequency.value ?? 320, at); low.Q.value = 0.4;
    g.gain.setValueAtTime(0, at); g.gain.linearRampToValueAtTime(0.085 * loud, at + (was ? 1.4 : 2.4));
    const voices = CHORDS[chord_ % CHORDS.length].flatMap((hz, i) => [-1, 1].map((k) => {
      const [o, v, pan] = [ctx!.createOscillator(), ctx!.createGain(), ctx!.createStereoPanner()];
      o.type = i ? "sawtooth" : "triangle"; o.frequency.value = hz * (1 + k * 0.0028); v.gain.value = i ? 0.42 / (1 + i * 0.25) : 1; pan.pan.value = k * (0.15 + 0.2 * i);
      o.connect(v).connect(pan).connect(low); o.start(at); return o;
    }));
    low.connect(g); g.connect(into!.dry); g.connect(into!.room);
    was?.stop(at);
    base = { chord: chord_, loud, open: low, stop: (t = ctx!.currentTime) => { g.gain.cancelScheduledValues(t); g.gain.setTargetAtTime(0, t, 0.55); voices.forEach((o) => o.stop(t + 3.2)); voices[0].onended = () => { low.disconnect(); g.disconnect(); }; } };
  };
  const ready = () => on && ctx != null && into != null && ctx.state === "running";
  const turn = (to: number, fast = 0.05) => { if (ctx && into) { into.hand.gain.cancelScheduledValues(ctx.currentTime); into.hand.gain.setTargetAtTime(to, ctx.currentTime, fast); } };
  return {
    /** Turns it on or off. A browser lets nothing sound before the first press on the page; from then on it does. */
    set(next: boolean) {
      if (next === on) return;
      on = next;
      if (on) { begin(); wake(); window.addEventListener("pointerdown", wake); window.addEventListener("keydown", wake); document.addEventListener("visibilitychange", seen); }
      else { quiet(); window.removeEventListener("pointerdown", wake); window.removeEventListener("keydown", wake); document.removeEventListener("visibilitychange", seen); void ctx?.suspend(); }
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
      (n.second ? string : bell)(n, at, loud);
      if (n.turn) { boom(at, 0.9); ring(82.4, 0.3, 1.8, 0, at, "triangle", 0.004); }
      if (n.end) { boom(at, 1); chord(at, 6, 0.9, 261.63); }
    },
    /** One moment of a scene, in so many seconds; `slow`: how much slower than written the scene runs. */
    cue(c: Cue, wait: number, slow = 1) {
      if (!ready()) return;
      const at = ctx!.currentTime + Math.max(0, wait);
      if (c.is === "note") this.note(c.note, wait, c.loud);
      else if (c.is === "lamp") { ring(329.63, 0.3, 0.5, 0, at, "sine", 0.003); ring(329.63 * 4, 0.05, 0.08, 0, at, "sine", 0.001); ring(82.41, 0.22, 0.4, 0, at, "sine", 0.004); }
      else if (c.is === "go") { ring(659.26, 0.28, 1.4, 0, at, "sine", 0.003); ring(987.77, 0.12, 1.6, 0, at, "sine", 0.006); boom(at, 0.9); wind(at, 0.9, 0.12, [300, 1800, 500], [-0.4, 0.4], 0.12); }
      else if (c.is === "air") wind(at, c.long * slow, 0.05 * c.loud, [160, 900, 200], [-0.6, 0.5], 0.7, 0.8);
      // A car that passes, not a storm: heard once at the beginning of a round, and quiet.
      else if (c.is === "lap") { const l = Math.min(1.6, c.long * slow); engine(at, l, 0.03 * c.loud, 168); wind(at, l, 0.016 * c.loud, [260, 1100, 380], [-0.9, 0.9], 0.5, 3.6); }
      else if (c.is === "rain") rain(at, c.long * slow, 0.8);
      else if (c.is === "point") ring(c.hz, 0.022, 0.12, c.side, at, "sine", 0.002);
      else if (c.is === "beat") { ring(110, 0.5 * c.loud, 0.4, 0, at, "sine", 0.003, 43); ring(1400, 0.02 * c.loud, 0.02, 0, at, "sine", 0.001); }
      else if (c.is === "tick") wind(at, 0.05, 0.05 * c.loud, [7000, 6200, 5000], [0.12, 0.12], 0.04, 1.4);
      else if (c.is === "pad") pad(c.chord, at);
      else if (c.is === "rise") { const l = c.long * slow; wind(at, l, 0.09, [240, 3000, 3600], [0, 0], 0.96, 2.2); ring(110, 0.09, l, 0, at, "triangle", l * 0.94); ring(164.81, 0.06, l, 0, at, "triangle", l * 0.94); }
      else chord(at, c.tones, c.loud);
    },
    /** The camera passes a distance from which more is written: a step up for closer, one down for further away. */
    depth(step: number, closer: boolean) {
      if (!ready()) return;
      const at = ctx!.currentTime;
      const hz = tone(5 + step * 2);
      ring(hz, 0.16, 0.9, closer ? 0.25 : -0.25, at, "sine", 0.012); ring(hz * 2.002, 0.045, 0.5, 0, at);
      wind(at, 0.5, 0.022, closer ? [300, 900, 1700] : [1500, 700, 240], [0, 0], 0.5, 1.4);
    },
    /** The records set off for another shape and arrive there, in so many seconds. */
    reshape(long: number) { if (!ready()) return; const at = ctx!.currentTime; wind(at, long, 0.075, [180, 1300, 420], [-0.7, 0.7], 0.6, 0.9); ring(110, 0.12, 1.2, 0, at + long * 0.92, "sine", 0.01, 73.4); },
    /** The last races of whoever was chosen, one after another. */
    call(notes: readonly Note[]) { notes.forEach((n, i) => this.note(n, i * 0.13, n.won ? 0.5 : 0.32)); },
    /** A day of racing in the replay: a low knock for every car that retired, rain, and a bell far away for a safety car. */
    day(d: { retired: number; wet: boolean; safety: boolean }) {
      if (!ready()) return;
      const at = ctx!.currentTime;
      engine(at, 0.7, 0.02, 180);
      if (d.wet) rain(at, 0.9, 0.9);
      for (let k = 0; k < Math.min(6, d.retired); k++) ring(196, 0.1, 0.16, k % 2 ? 0.5 : -0.5, at + 0.1 + k * 0.07, "triangle", 0.002, 82);
      if (d.safety) for (const k of [0, 0.14]) ring(1318.5, 0.018, 0.4, 0.6, at + 0.2 + k);
    },
    /** The chord that stands under a scene until the next one; null for silence. */
    under(chord: number | null, loud = 1) { if (chord == null || !ready()) return quiet(); pad(chord, ctx!.currentTime, loud); },
    /** How bright that chord is, 0 to 1: it opens with the scene. */
    open(x: number) { if (base && ctx) base.open.frequency.setTargetAtTime(260 + 900 * Math.min(1, Math.max(0, x)) ** 1.4, ctx.currentTime, 0.15); },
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
