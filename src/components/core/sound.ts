import type { Note } from "@/lib/core/score";

/**
 * The instrument the Core is played on: sine tones with a bell on top, in a large room made of noise. Everything is synthesised in the
 * browser, no file is loaded. It is silent until somebody turns it on.
 */
export function createSound() {
  let ctx: AudioContext | null = null;
  let into: { dry: GainNode; room: ConvolverNode; out: DynamicsCompressorNode } | null = null;
  let base: { hz: number; stop: () => void } | null = null;
  let [on, tape]: [boolean, MediaStreamAudioDestinationNode | null] = [false, null];
  const wake = () => void (on && ctx?.state === "suspended" && ctx.resume());

  const begin = () => {
    if (ctx) return ctx;
    ctx = new AudioContext();
    const out = ctx.createDynamicsCompressor();
    const dry = ctx.createGain();
    const room = ctx.createConvolver();
    const wet = ctx.createGain();
    // The echo of a hall: noise that dies away over three seconds.
    const long = Math.round(ctx.sampleRate * 3);
    const echo = ctx.createBuffer(2, long, ctx.sampleRate);
    for (let ch = 0; ch < 2; ch++) { const d = echo.getChannelData(ch); for (let i = 0; i < long; i++) d[i] = (Math.random() * 2 - 1) * (1 - i / long) ** 3.2; }
    room.buffer = echo;
    dry.gain.value = 0.32;
    wet.gain.value = 0.22;
    dry.connect(out); room.connect(wet).connect(out); out.connect(ctx.destination);
    into = { dry, room, out };
    return ctx;
  };
  /** One tone that swells and dies away. */
  const ring = (hz: number, loud: number, long: number, side: number, at: number, type: OscillatorType = "sine", rise = 0.008) => {
    if (!ctx || !into) return;
    const [o, g, pan] = [ctx.createOscillator(), ctx.createGain(), ctx.createStereoPanner()];
    o.type = type;
    o.frequency.value = hz;
    pan.pan.value = side;
    g.gain.setValueAtTime(0, at);
    g.gain.linearRampToValueAtTime(loud, at + rise);
    g.gain.exponentialRampToValueAtTime(0.0001, at + long);
    o.connect(g).connect(pan);
    pan.connect(into.dry); pan.connect(into.room);
    o.start(at); o.stop(at + long + 0.05);
  };
  const quiet = () => { base?.stop(); base = null; };
  return {
    /** Turns it on or off. A browser lets nothing sound before the first press on the page; from then on it does. */
    set(next: boolean) {
      if (next === on) return;
      on = next;
      if (on) { begin(); wake(); window.addEventListener("pointerdown", wake); window.addEventListener("keydown", wake); }
      else { quiet(); window.removeEventListener("pointerdown", wake); window.removeEventListener("keydown", wake); void ctx?.suspend(); }
    },
    /** Plays a note now, or in so many seconds. */
    note(n: Note, wait = 0, loud = 1) {
      if (!on || !ctx || ctx.state !== "running") return;
      const at = ctx.currentTime + wait;
      ring(n.hz, 0.34 * loud, 1.5, n.side, at);
      ring(n.hz * 2.001, 0.09 * loud, 0.9, n.side, at);
      // A win has a bell on top; a change of the lead a blow from below; a decision a chord.
      if (n.won) { ring(n.hz * 3.01, 0.07 * loud, 2.2, n.side, at); ring(n.hz * 5.43, 0.03 * loud, 1.4, -n.side, at); }
      if (n.turn) { ring(55, 0.8, 1.6, 0, at, "sine", 0.004); ring(82.4, 0.3, 1.2, 0, at, "triangle", 0.004); }
      if (n.end) for (const [i, k] of [1, 1.4983, 2, 2.9966, 4].entries()) ring(220 * k, 0.16, 5, (i - 2) * 0.3, at + i * 0.07, "sine", 0.03);
    },
    /** A low tone that stands under a scene until the next one. */
    under(hz: number | null) {
      if (hz == null || !on || !ctx || !into || ctx.state !== "running") return quiet();
      if (base?.hz === hz) return;
      quiet();
      const now = ctx.currentTime;
      const g = ctx.createGain();
      const low = ctx.createBiquadFilter();
      low.type = "lowpass"; low.frequency.value = 420;
      g.gain.setValueAtTime(0, now); g.gain.linearRampToValueAtTime(0.13, now + 2.5);
      const all = [1, 1.004, 1.5].map((k) => { const o = ctx!.createOscillator(); o.type = "sawtooth"; o.frequency.value = (hz / 2) * k; o.connect(low); o.start(); return o; });
      low.connect(g); g.connect(into.dry); g.connect(into.room);
      base = { hz, stop: () => { const t = ctx!.currentTime; g.gain.cancelScheduledValues(t); g.gain.setTargetAtTime(0, t, 0.6); all.forEach((o) => o.stop(t + 3)); } };
    },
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
