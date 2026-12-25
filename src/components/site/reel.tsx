"use client";

import { ArrowDown, Pause, Play } from "lucide-react";
import Link from "next/link";
import { useEffect, useRef, useState, type CSSProperties, type ReactNode } from "react";
import type { Renderer } from "@/components/core/gl";
import { createReel } from "@/components/core/reel";
import { Rivals } from "@/components/core/show";
import { buttonClass } from "@/components/ui/misc";
import { FIELD_LINES, FORMATIONS, LINE_LIGHT, type FormationId } from "@/lib/core/layout";
import type { Scene } from "@/lib/core/story";
import type { CoreGraph } from "@/lib/core/types";

/** The scenes from the top to the bottom: how many windows one scrolls through each, and the shape it stands in. */
const SCENES = [
  { id: "open", label: "Start", len: 0.8, form: "reactor" },
  { id: "grow", label: "Day by day", len: 1.7, form: "city" },
  { id: "duel", label: "A title fight", len: 2.8, form: "crown" },
  { id: "world", label: "Around the world", len: 1, form: "globe" },
  { id: "ask", label: "Ask it", len: 0.9, form: "cortex" },
  { id: "shapes", label: "Every shape", len: 0.8, form: "vortex" },
] as const satisfies readonly { id: string; label: string; len: number; form: FormationId }[];
type Id = (typeof SCENES)[number]["id"];
/** Lines the demo career answers. The first one stands there when the scene begins. */
const LINES = ["who won in the rain", "biggest climb", "Brenna vs Valcourt", "spending by team", "slowest pit stop", "results grid>10 position<=3"];
const SHAPES = FORMATIONS.filter((f) => !["archive", "wall", "space"].includes(f.id));

type Said = { title: string; value: string; rows: [string, string][]; read: string; miss: boolean };
type Film = { scene: Scene; names: Map<number, string>; records: number };

const clamp = (x: number) => Math.min(1, Math.max(0, x));
const ease = (x: number) => { const t = clamp(x); return t * t * (3 - 2 * t); };
const mix = (a: number, b: number, k: number) => a + (b - a) * k;

/**
 * The opening of the site: a film that the reader moves by scrolling. Behind the words stands the Core itself, running on the
 * fictional demo career; how far a scene has been scrolled is how far its light has come. The drawing code and the career are loaded
 * after the page stands. Without WebGL 2 the words stand alone, under reduced motion every scene stands at its end.
 */
export function LandingReel({ children, end }: { children: ReactNode; end: ReactNode }) {
  const [film, setFilm] = useState<Film | null>(null);
  const [dead, setDead] = useState(false);
  const [at, setAt] = useState(0);
  const [turning, setTurning] = useState(true);
  const [shape, setShape] = useState<FormationId>("vortex");
  /** Counts restored graphics contexts: a browser takes them from tabs in the background. */
  const [life, setLife] = useState(0);
  const [reel] = useState(createReel);
  const [line, setLine] = useState(LINES[0]);
  const [said, setSaid] = useState<Said | null>(null);
  const root = useRef<HTMLDivElement>(null);
  const canvas = useRef<HTMLCanvasElement>(null);
  const marks = useRef<HTMLCanvasElement>(null);
  const arena = useRef<HTMLCanvasElement>(null);
  const renderer = useRef<Renderer>(null);
  const chosen = useRef<FormationId>("vortex");
  const pick = useRef<(f: FormationId) => void>(() => {});
  const put = useRef<(line: string) => void>(() => {});

  useEffect(() => {
    const [c, m, el] = [canvas.current!, marks.current!, root.current!];
    let off = () => {};
    let gone = false;
    (async () => {
      const [{ createCore, isoDay, ofKind }, { layoutCore }, { createRenderer, HOME }, { drawMarks, guides, paint, rivals, UNMARKED }, { drawArena, tonesOf }, { matchScene }, { finished, standings }, { ask }, { inkNow }, { stepsBy }, graph] = await Promise.all([
        import("@/lib/core/model"), import("@/lib/core/layout"), import("@/components/core/gl"), import("@/components/core/marks"), import("@/components/core/arena"),
        import("@/lib/core/story"), import("@/lib/core/facts"), import("@/lib/core/ask"), import("../stage/canvas"), import("@/lib/core/run"),
        fetch("/demo/core.json").then((r) => r.json() as Promise<CoreGraph>),
      ]);
      if (gone) return;
      const core = createCore(graph);
      const layout = layoutCore(core);
      const shapes = guides(core, layout);
      const season = ofKind(core, "season").findLast((s) => finished(core, s))!;
      const [first, second] = standings(core, season);
      const scene = matchScene(core, { sides: [first.key, second.key], season })!;
      const run = scene.duel!.run!;
      let answer = ask(core, LINES[0], true);
      const days = Float32Array.from(layout.time).subarray(layout.nodeCount).filter((t) => t >= 0).sort();
      const css = getComputedStyle(c);
      const v = (k: string) => css.getPropertyValue(k).trim();
      const ink = { fg: v("--color-fg"), mute: v("--color-fg-3"), line: v("--color-line-strong"), plate: v("--color-accent"), plateInk: v("--color-plate-ink"), box: v("--color-bg") };
      const mono = `${v("--font-code") || "monospace"}, monospace`;
      const tones = tonesOf(core, run).dark;
      const light = inkNow(c);
      let far = 0;
      const teams = ofKind(core, "team");
      const circuits = ofKind(core, "circuit");
      const marked = { ...UNMARKED, labels: teams };
      const words = { tag: (i: number): [string] => [core.nodes[i].n], beside: (): [string, string] => ["", ""], lines: () => [] };
      const ctx = m.getContext("2d")!;
      let form: FormationId = "reactor";
      let steps: number | null = null;
      const r = createRenderer(c, layout, form, { light: false, bg: [0.022, 0.016, 0.03] }, {
        fly: true,
        broken: () => setDead(true),
        frame: () => {
          const { width, height } = r!.size();
          const dpr = Math.min(2, window.devicePixelRatio || 1);
          if (m.width !== Math.round(width * dpr) || m.height !== Math.round(height * dpr)) Object.assign(m, { width: Math.round(width * dpr), height: Math.round(height * dpr) });
          drawMarks(ctx, r!, core, layout, shapes[form], marked, ink, words, mono);
          const over = arena.current;
          if (!over) return;
          over.toggleAttribute("data-on", steps != null);
          if (steps == null) return;
          const k = Math.min(dpr, Math.sqrt(2_600_000 / (width * height)));
          if (over.width !== Math.round(width * k) || over.height !== Math.round(height * k)) Object.assign(over, { width: Math.round(width * k), height: Math.round(height * k) });
          const wide = width >= 1024;
          drawArena(over, [width, height], light, [0, 0], calm() ? 0 : performance.now() / 1000, { core, run, tones, u: steps, back: far, rounds: run.steps.length, box: wide ? [width * 0.13, height * 0.075, width * 0.8, height * 0.57] : [0, height * 0.14, width, height * 0.41] });
        },
      });
      if (!r) return setDead(true);
      renderer.current = r;
      const plain = paint(core, layout, "team", false);
      const pair = rivals(core, layout, plain, run.sides, false, tones);
      /** The field lines are the skin of the reactor; in the other shapes the lines of the drivers take over. */
      const field = (f: FormationId) => Float32Array.from(layout.threads.driver, (d) => (d < 0 ? (FIELD_LINES.has(f) ? (LINE_LIGHT[f]?.[0] ?? 1) : 0) : (LINE_LIGHT[f]?.[1] ?? 1)));
      const all = new Float32Array(layout.count).fill(1);
      const only = (points: Iterable<number>, rest: number) => { const s = new Float32Array(layout.count).fill(rest); for (const i of points) s[i] = 2; return s; };
      const refs = (l: readonly (readonly [number, number])[]) => l.map(([s, i]) => layout.first[s] + i);
      const wear = (f: FormationId) => { form = f; r.formation(f); };
      const still = matchMedia("(prefers-reduced-motion: reduce)");
      const calm = () => still.matches || document.documentElement.dataset.motion === "off";

      let now = -1;
      /** What an answer rests on stands in the light, everything else steps back. */
      const show = () => {
        const whose = new Set(answer.nodes);
        marked.labels = answer.nodes.filter((i) => ["driver", "team"].includes(core.nodes[i].k)).slice(0, 5);
        r.light(only([...refs(answer.refs), ...answer.nodes], 0.14), Float32Array.from(layout.threads.driver, (d, i) => (whose.has(d) || (d < 0 && whose.has(layout.threads.team[i])) ? 0.9 : 0.06)));
      };
      const say = () => setSaid({
        title: answer.title, value: answer.value ?? "", read: answer.read, miss: answer.kind === "miss",
        rows: answer.rows.slice(0, 4).map((x) => [x.sub ? `${x.label}, ${x.sub}` : x.label, x.value]),
      });
      put.current = (text) => { answer = ask(core, text, true); say(); if (SCENES[now]?.id !== "ask") return; show(); r.flare(0.35); };
      const enter = (i: number) => {
        const id = SCENES[i].id;
        now = i;
        steps = null;
        setAt(i);
        const f = id === "shapes" ? chosen.current : SCENES[i].form;
        wear(f);
        r.comet(null);
        r.until(2);
        const p = id === "duel" ? pair : plain;
        r.paint(p.color, plain.size, p.thread);
        if (id === "duel") {
          const sides = new Set(run.sides);
          r.light(only([...run.sides, ...refs(scene.refs)], 0.3), Float32Array.from(layout.threads.driver, (d) => (sides.has(d) ? 2 : d < 0 ? 0 : 0.5)));
        } else r.light(all, field(f));
        marked.labels = id === "open" || id === "shapes" ? teams : id === "world" ? circuits : [];
        marked.lit = [];
        if (id === "ask") show();
        fit();
      };
      const write = (key: string, text: string) => { const e = el.querySelector(`[data-put="${key}"]`); if (e && e.textContent !== text) e.textContent = text; };
      /** Moves a scene to the share of it that has been scrolled. */
      const play = (id: Id, k: number, dt: number) => {
        const home = HOME[form];
        const cam = r.camera;
        if (id === "open") { cam.dist = home.dist * mix(1, 0.62, ease(k)); cam.pitch = home.pitch + 0.2 * ease(k); }
        else if (id === "grow") {
          const t = clamp(k * 1.12);
          r.until(t >= 1 ? 2 : t, 0);
          r.comet(t >= 1 ? null : t, 0.05);
          let [lo, hi] = [0, days.length];
          while (lo < hi) { const h = (lo + hi) >> 1; if (days[h] <= t) lo = h + 1; else hi = h; }
          write("records", lo.toLocaleString("en-GB"));
          const day = isoDay(Math.round(core.span[0] + (core.span[1] - core.span[0]) * t));
          write("year", day.slice(0, 4));
          write("day", new Date(`${day}T00:00:00Z`).toLocaleDateString("en-GB", { day: "numeric", month: "long", year: "numeric", timeZone: "UTC" }));
          cam.dist = home.dist * mix(0.62, 0.92, ease(k * 1.1));
          cam.pitch = home.pitch + mix(0.3, 0.06, ease(k));
          cam.yaw += dt * 0.1;
        } else if (id === "duel") {
          steps = stepsBy(run, (k - 0.06) / 0.76);
          far = Math.max(0, (k - 0.84) / 0.13);
          Object.assign(reel, { run, u: steps, share: k });
          reel.tell();
        } else if (id === "world") { cam.yaw = home.yaw - 0.7 + k * 2.1; cam.dist = home.dist * mix(0.74, 0.9, ease(k)); cam.pitch = home.pitch + mix(0.28, 0.02, ease(k)); }
        else if (id === "ask") cam.dist = home.dist * mix(1.02, 0.86, k);
      };
      const fit = () => {
        const b = c.getBoundingClientRect();
        const wide = b.width >= 1024;
        const id = SCENES[Math.max(0, now)].id;
        const open = id === "open";
        // It opens in the middle of the window, over its name; later it makes room for the words beside it.
        r.shift(wide && !open ? 0.34 : 0, wide ? (open ? 0.2 : 0.02) : open ? 0.36 : 0.3, wide ? 1 : 0.94);
        marked.covered = [...el.querySelectorAll(`[data-scene="${id}"] [data-cover]`)].map((e) => { const q = e.getBoundingClientRect(); return [q.left - b.left, wide ? q.top - b.top : b.height * 0.5, q.width, q.height]; });
        measure();
        r.wake();
      };
      let spans: [number, number][] = [];
      const measure = () => { spans = [...el.querySelectorAll<HTMLElement>("[data-scene]")].map((e) => [e.offsetTop + el.offsetTop, e.offsetHeight]); };
      let [raf, last, y] = [0, 0, window.scrollY];
      const tick = (t: number) => {
        raf = requestAnimationFrame(tick);
        const dt = last ? Math.min(0.1, (t - last) / 1000) : 0;
        last = t;
        const to = window.scrollY;
        const moved = Math.abs(to - y) > 0.3;
        // A turn of the wheel is a step; the film glides to where it leads.
        y = calm() || !moved ? to : y + (to - y) * (1 - Math.exp(-dt * 7));
        const h = window.innerHeight;
        const i = Math.max(0, spans.findLastIndex(([top]) => y + 2 >= top));
        const fresh = i !== now;
        if (fresh) enter(i);
        if (!fresh && !moved && SCENES[i].id !== "grow") return;
        const [top, long] = spans[i];
        play(SCENES[i].id, calm() && SCENES[i].id !== "open" ? 1 : clamp((y - top) / Math.max(1, long - h)), dt);
        r.wake();
      };
      pick.current = (f) => { chosen.current = f; if (SCENES[now]?.id !== "shapes") return; wear(f); r.light(all, field(f)); };
      const pace = () => r.motion(!calm());
      pace();

      // Dragging sideways turns it; the page keeps the wheel and the vertical swipe.
      let x: number | null = null;
      const down = (e: PointerEvent) => { x = e.clientX; c.setPointerCapture(e.pointerId); };
      const move = (e: PointerEvent) => { if (x == null) return; r.camera.yaw += (e.clientX - x) * 0.005; x = e.clientX; r.wake(); };
      const up = () => (x = null);
      // Off the screen it does not have to be drawn.
      const seen = new IntersectionObserver(([e]) => { cancelAnimationFrame(raf); if (e.isIntersecting) { last = 0; raf = requestAnimationFrame(tick); pace(); } else r.motion(false); });
      const restored = () => setLife((n) => n + 1);
      const on: [EventTarget, string, EventListener][] = [
        [c, "webglcontextrestored", restored], [c, "pointerdown", down as EventListener], [c, "pointermove", move as EventListener], [c, "pointerup", up], [c, "pointercancel", up], [still, "change", pace], [window, "resize", fit],
      ];
      on.forEach(([t, n, f]) => t.addEventListener(n, f));
      off = () => { cancelAnimationFrame(raf); seen.disconnect(); on.forEach(([t, n, f]) => t.removeEventListener(n, f)); r.destroy(); };
      setFilm({
        scene, records: days.length, names: new Map(run.sides.map((n) => [n, core.nodes[n].n])),
      });
      say();
      r.paint(plain.color, plain.size, plain.thread);
      r.light(all, field(form));
      // The words of the later scenes come with the career; only then the places of the scenes are known.
      requestAnimationFrame(() => { if (gone) return; measure(); seen.observe(c); });
    })().catch(() => setDead(true));
    return () => { gone = true; off(); renderer.current = null; };
  }, [life, reel]);
  useEffect(() => renderer.current?.calm(!turning), [turning, film, life]);

  // Until the picture has come, the words follow the page by themselves.
  useEffect(() => {
    if (film) return;
    const follow = () => {
      const tops = [...root.current!.querySelectorAll<HTMLElement>("[data-scene]")].map((e) => e.getBoundingClientRect().top);
      setAt(Math.max(0, tops.findLastIndex((y) => y <= 2)));
    };
    window.addEventListener("scroll", follow, { passive: true });
    follow();
    return () => window.removeEventListener("scroll", follow);
  }, [film]);
  // A line is answered as soon as the typing pauses.
  const wait = useRef<ReturnType<typeof setTimeout>>(undefined);
  useEffect(() => () => clearTimeout(wait.current), []);
  const type = (text: string, soon = 0) => {
    setLine(text);
    clearTimeout(wait.current);
    if (text.trim()) wait.current = setTimeout(() => put.current(text), soon);
  };

  // Every scene names its row: placed by itself, the first would stand below the picture instead of over it.
  const len = (id: Id) => { const i = SCENES.findIndex((s) => s.id === id); return { "data-on": i === at || undefined, style: { "--len": SCENES[i].len, gridRow: i + 1 } as CSSProperties }; };
  return (
    <div ref={root} className="reel" data-ready={film != null} data-dead={dead || undefined} data-at={SCENES[at].id}>
      <div className="reel-stage">
        <canvas ref={canvas} className="reel-canvas" aria-hidden />
        <canvas ref={marks} className="reel-canvas is-marks" aria-hidden />
        <canvas ref={arena} className="core-arena" aria-hidden />
        <span className="reel-year" aria-hidden data-put="year" />
        {film && (
          <>
            <nav className="reel-nav" aria-label="Scenes">
              {SCENES.map((s, i) => <a key={s.id} href={`#${s.id}`} aria-current={i === at ? "true" : undefined}><span>{s.label}</span></a>)}
            </nav>
            <p className="reel-foot">
              <button type="button" className="core-play" aria-label={turning ? "Hold the picture still" : "Let the picture move"} title={turning ? "Hold still" : "Let it move"} onClick={() => setTurning(!turning)}>{turning ? <Pause aria-hidden className="size-3.5" /> : <Play aria-hidden className="size-3.5" />}</button>
              Demo career, fictional data
            </p>
          </>
        )}
      </div>

      <section id="open" data-scene="open" className="reel-scene is-first" {...len("open")}>
        <div className="reel-words">
          <div data-cover className="reel-open">{children}</div>
          <a href="#grow" className="reel-on"><ArrowDown aria-hidden className="size-4" />Scroll, and it runs</a>
        </div>
      </section>

      <section id="grow" data-scene="grow" className="reel-scene" {...len("grow")} aria-labelledby="grow-title">
        <div className="reel-words">
          <div data-cover className="reel-text">
            <h2 id="grow-title">Every day leaves a light</h2>
            <p>Results, contracts, pit stops and payments come in on the day they happened. One career is thousands of records, and each of them can be opened.</p>
            {film && <p className="reel-count" aria-hidden><b data-put="records">{film.records.toLocaleString("en-GB")}</b><span>dated records by <span data-put="day">the last save</span></span></p>}
          </div>
        </div>
      </section>

      <section id="duel" data-scene="duel" className="reel-scene" {...len("duel")} aria-labelledby="duel-title">
        <div className="reel-words" data-film>
          <div data-cover className="reel-text">
            <h2 id="duel-title">Relive the title fight</h2>
            {film ? (
              <>
                <p className="reel-round" aria-hidden data-round>{film.scene.title}</p>
                <Rivals duel={film.scene.duel!} name={(n) => film.names.get(n)!} reel={reel} />
              </>
            ) : <p>Both rivals run through the season as two lights, race by race, with every point between them.</p>}
          </div>
        </div>
      </section>

      <section id="world" data-scene="world" className="reel-scene" {...len("world")} aria-labelledby="world-title">
        <div className="reel-words">
          <div data-cover className="reel-text">
            <h2 id="world-title">Every circuit in its place</h2>
            <p>{FORMATIONS.find((f) => f.id === "globe")!.reads}</p>
            <Link href="/core?form=globe" className="reel-link">Open the globe</Link>
          </div>
        </div>
      </section>

      <section id="ask" data-scene="ask" className="reel-scene scroll-mt-0" {...len("ask")} aria-labelledby="ask-title">
        <div className="reel-words">
          <div data-cover className="reel-text">
            <h2 id="ask-title">Ask what the save knows</h2>
            <p>Try it on the demo career. Every answer comes from stored records and lights up where it stands. No language model: what it cannot read, it refuses.</p>
            {film && (
              <div className="reel-ask">
                <form onSubmit={(e) => { e.preventDefault(); type(line); }}>
                  <span aria-hidden>&gt;</span>
                  <input aria-label="A question to the demo career" value={line} maxLength={120} spellCheck={false} autoComplete="off" onFocus={(e) => e.target.select()} onChange={(e) => type(e.target.value, 350)} />
                </form>
                <div className="reel-lines" role="group" aria-label="Lines to try">
                  {LINES.map((l) => <button key={l} type="button" aria-pressed={l === line} onClick={() => type(l)}>{l}</button>)}
                </div>
                {said && (
                  <div className="reel-said" aria-live="polite" key={said.title + said.read}>
                    <p className="reel-value">{said.value && <b>{said.value}</b>}<span>{said.title}</span></p>
                    {said.rows.length > 0 && <dl>{said.rows.map(([k, x], i) => <div key={i}><dt>{k}</dt><dd>{x}</dd></div>)}</dl>}
                    <p className="reel-read">{said.miss ? said.read : `Read as: ${said.read}`}</p>
                  </div>
                )}
              </div>
            )}
          </div>
        </div>
      </section>

      <section id="shapes" data-scene="shapes" className="reel-scene is-last" {...len("shapes")} aria-labelledby="shapes-title">
        <div className="reel-words">
          <div data-cover className="reel-text">
            <h2 id="shapes-title">One career, {FORMATIONS.length} shapes</h2>
            <p>{SHAPES.find((x) => x.id === shape)?.reads}</p>
            {film && (
              <div role="group" aria-label="Shape of the Core" className="reel-shapes">
                {SHAPES.map((x) => <button key={x.id} type="button" aria-pressed={x.id === shape} onClick={() => { setShape(x.id); pick.current(x.id); }}>{x.label}</button>)}
                <span>and {FORMATIONS.length - SHAPES.length} more in the app</span>
              </div>
            )}
            <div className="mt-8">{end}</div>
            <p className="sr-only"><Link href="/core" className={buttonClass("ghost")}>Open the Core</Link></p>
          </div>
        </div>
      </section>
    </div>
  );
}
