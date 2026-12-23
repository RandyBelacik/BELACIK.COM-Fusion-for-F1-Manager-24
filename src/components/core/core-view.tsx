"use client";

import { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState, useSyncExternalStore } from "react";
import { useSearchParams } from "next/navigation";
import { ArrowLeft, Camera, CirclePause, CirclePlay, Clapperboard, Eye, EyeOff, ListTree, Maximize, Pause, Pin as PinIcon, PinOff, Play, RotateCcw, ScrollText, Shuffle, SlidersHorizontal, Table2, Video, X } from "lucide-react";
import clsx from "clsx";
import { rememberSeason } from "@/components/layout/season-in-view";
import { ask, type Answer } from "@/lib/core/ask";
import { about, type Note } from "@/lib/core/about";
import { askPin, MAX_PINS, nodePin, parsePins, recordPin, resolve, type Pin } from "@/lib/core/board";
import { command, yearWindow, type Command } from "@/lib/core/commands";
import { championshipOn } from "@/lib/core/facts";
import { FAMILY_ORDER, FORMATIONS, type FormationId } from "@/lib/core/layout";
import { findNode, fmtCell, isoDay, neighbours, nodeKey, ofKind, recordLine, type Core, type RecordRef } from "@/lib/core/model";
import { signals, type Signal } from "@/lib/core/signals";
import { story, type Scene } from "@/lib/core/story";
import { FAMILY_LABEL, KIND_LABEL, type Family } from "@/lib/core/types";
import { BEFORE_KEY, parseBefore } from "@/lib/appearance";
import { fmtDate } from "@/lib/format";
import { useStored } from "@/lib/use-stored";
import { BoardView } from "./board-view";
import { canRecord, film, inkOf, picture, save, type Caption, type Recording } from "./capture";
import { Console, Manual } from "./console";
import { builtCore, loadCore, session, type Loaded } from "./load";
import { createRenderer, drawnWidth, HOME, type Renderer, type Tuning } from "./gl";
import { Live } from "./live";
import { drawMarks, FAMILY_COLOR, guides, paint, type ColorBy, type Marked } from "./marks";
import { AnswerFile, Dossier, IndexTree, RecordFile, SignalList, Timeline } from "./parts";
import { Show } from "./show";
import { TableView, type TableSource } from "./table-view";

type Start = { form: FormationId };
type Load = { step: number; done?: Loaded; failed?: string };
/** What the file panel can show. The views lie on a stack, and every one is a step in the history of the browser. */
type View = { is: "node"; i: number } | { is: "answer"; a: Answer; line: string } | { is: "record"; ref: RecordRef } | { is: "signal"; s: Signal } | { is: "manual" } | { is: "board" };
type Entry = { views: View[]; /** Pushed from another entry of this desk, so the browser can step back to it. */ inside: boolean };
const EMPTY: View[] = [];
let entries = 0;
/** The router may build the page anew for another address. What is open therefore lives outside it, until a reload. */
const desk = { of: null as Core | null, memory: new Map<string, Entry>(), here: { id: "", search: "" } };
/**
 * Notes our entry in the history. The router takes every replaced address as a reason to load the page again, so an
 * address that stays the same is noted behind its back, with its own state kept.
 */
const note = (id: string, to: string) => {
  if (to === window.location.pathname + window.location.search) History.prototype.replaceState.call(window.history, { ...window.history.state, core: id }, "");
  else window.history.replaceState({ core: id }, "", to);
};
const onDesk = () => desk.memory.get(desk.here.id)?.views ?? EMPTY;
const viewKey = (v: View | undefined) => (!v ? "" : v.is === "node" ? `n${v.i}` : v.is === "answer" ? `a${v.line}` : v.is === "record" ? `r${v.ref.join()}` : v.is === "signal" ? `s${v.s.id}` : v.is);
const STEPS = ["Reading the career", "Reading the fields of the save", "Placing every record"];

/** Fetches the career, builds the graph and starts the desk. The steps shown are the ones that run. */
export function CoreView({ career, season, start }: { career: number; season: number; start: Start }) {
  const [load, setLoad] = useState<Load>(() => { const done = builtCore(career); return done ? { step: 3, done } : { step: 0 }; });
  // The graph holds the whole career: another season of it changes the links to the pages, not the Core.
  const [entry] = useState(season);
  useEffect(() => {
    const stop = new AbortController();
    loadCore(career, entry, stop.signal, (n) => setLoad((l) => (l.done ? l : { step: n })))
      .then((done) => setLoad((l) => (l.done === done ? l : { step: 3, done })))
      .catch((e: unknown) => {
        if (!stop.signal.aborted) setLoad((l) => (l.done ? l : { step: 0, failed: e instanceof Error ? e.message : "unknown" }));
      });
    return () => stop.abort();
  }, [career, entry]);

  if (load.done) return <Desk key={load.done.stamp} {...load.done} season={season} start={start} />;
  return (
    <div className="core-stage grid place-items-center">
      {load.failed ? (
        <div role="alert" className="max-w-sm text-center">
          <h1 className="display text-xl">The Core did not start</h1>
          <p className="mt-2 text-[13px] text-fg-2">The career could not be loaded. Your data is unchanged.</p>
          <button type="button" className="core-ask mt-4" onClick={() => location.reload()}>Try again</button>
        </div>
      ) : (
        <CoreBoot step={load.step} />
      )}
    </div>
  );
}

export function CoreBoot({ step = 0 }: { step?: number }) {
  return (
    <div className="core-boot" role="status">
      <span aria-hidden className="core-boot-ring" />
      <ol>
        {STEPS.map((s, i) => (
          <li key={s} data-state={i < step ? "done" : i === step ? "now" : "next"}>{s}</li>
        ))}
      </ol>
    </div>
  );
}

const watchLook = (cb: () => void) => {
  const o = new MutationObserver(cb);
  o.observe(document.documentElement, { attributes: true, attributeFilter: ["data-look", "data-motion", "data-accent"] });
  const m = matchMedia("(prefers-reduced-motion: reduce)");
  m.addEventListener("change", cb);
  return () => {
    o.disconnect();
    m.removeEventListener("change", cb);
  };
};
const readLook = () => {
  const h = document.documentElement;
  return `${h.dataset.look === "light" ? "light" : "dark"} ${h.dataset.motion === "off" || matchMedia("(prefers-reduced-motion: reduce)").matches ? "still" : "live"} ${h.dataset.accent ?? ""}`;
};
const parseFlag = (raw: unknown, fallback: boolean) => (typeof raw === "boolean" ? raw : fallback);
const parseSeen = (raw: unknown, fallback: string[]) => (Array.isArray(raw) ? raw.filter((x): x is string => typeof x === "string").slice(0, 5000) : fallback);
const NONE: string[] = [];
const NO_PINS: Pin[] = [];
const PLAIN: Tuning = { glow: 1, size: 1, lines: 1, turn: 1 };
const TUNES: [keyof Tuning, string, number][] = [["glow", "Glow", 2.5], ["size", "Points", 2], ["lines", "Lines", 2.5], ["turn", "Turning", 4]];
const parseTune = (raw: unknown, fallback: Tuning): Tuning => {
  const v = raw as Partial<Tuning> | null;
  return v && typeof v === "object" ? (Object.fromEntries(TUNES.map(([k, , max]) => [k, typeof v[k] === "number" && v[k] >= 0 && v[k] <= max ? v[k] : fallback[k]])) as Tuning) : fallback;
};
const FAMILY_AT = FAMILY_ORDER;
/** Longest film, in seconds. It is kept in the memory of the page until it ends. */
const FILM = 180;
const typing = (t: EventTarget | null) => t instanceof HTMLElement && (t.isContentEditable || (t.matches("input, textarea, select") && !t.matches("input[type=range], input[type=checkbox]")));

function Desk({ core, layout, archiveOwn, season, start }: Loaded & { season: number; start: Start }) {
  const [form, setForm] = useState<FormationId>(start.form);
  const [by, setBy] = useState<ColorBy>("family");
  const [dropped, setOff] = useState<ReadonlySet<Family>>(new Set());
  /** The time before the career is shown or hidden for every page at once, so it is not a matter of this picture alone. */
  const [before, setBefore] = useStored(BEFORE_KEY, true, parseBefore);
  const off = useMemo<ReadonlySet<Family>>(() => (before ? dropped : new Set([...dropped, "before"])), [before, dropped]);
  const [views, setViews] = useState<View[]>(EMPTY);
  const [past, setPast] = useState<string[]>([]);
  const [now, setNow] = useState(2);
  const [playing, setPlaying] = useState(false);
  const [bare, setBare] = useState(false);
  const [sheet, setSheet] = useState<"index" | "file" | null>(null);
  const [drawn, setDrawn] = useState(true);
  const [stored, setStored] = useStored<string[]>(`core:seen:${core.career.id}`, NONE, parseSeen);
  const [turning, setTurning] = useStored("core:turning", true, parseFlag);
  const [keys, setKeys] = useStored("core:keys", true, parseFlag);
  const [pins, setPins] = useStored<Pin[]>(`core:board:${core.career.id}`, NO_PINS, parsePins);
  const [tune, setTune] = useStored("core:tune", PLAIN, parseTune);
  const [tuning, setTuning] = useState(false);
  /** Only this year is drawn. */
  const [year, setYear] = useState<number | null>(null);
  /** Only what is chosen is drawn. */
  const [alone, setAlone] = useState(false);
  const [table, setTable] = useState<TableSource | null>(null);
  const [told, setTold] = useState<{ at: number; playing: boolean } | null>(null);
  const [filming, setFilming] = useState(false);
  /** What stands out about the thing in view, lit on its own. It belongs to one view. */
  const [lit, setLit] = useState<{ of: string; n: Note } | null>(null);
  const [notice, setNotice] = useState<{ text: string; id: number } | null>(null);
  /** Counts restored graphics contexts: a browser takes them from tabs in the background. */
  const [life, setLife] = useState(0);
  const seen = useMemo(() => new Set(stored), [stored]);
  const look = useSyncExternalStore(watchLook, readLook, () => "dark live ");
  const [tone, pace] = look.split(" ") as ["dark" | "light", string];

  const top = views.at(-1);
  const answer = top?.is === "answer" ? top : null;
  const record = top?.is === "record" ? top.ref : null;
  const signal = top?.is === "signal" ? top.s : null;
  const manual = top?.is === "manual";
  const board = top?.is === "board";
  const noted = lit && lit.of === viewKey(top) ? lit.n : null;
  const showing = !!told;
  const scenes = useMemo(() => (showing ? story(core) : []), [core, showing]);
  const scene: Scene | null = told ? (scenes[told.at] ?? null) : null;
  const wideOpen = bare || !!told;
  const span = useMemo(() => scene?.span ?? (year == null ? null : yearWindow(core, year)), [core, scene, year]);
  /** The day at which the picture stands, or null when it shows everything. */
  const today = now <= 1 || span ? core.span[0] + Math.min(now, span?.[1] ?? 1) * (core.span[1] - core.span[0]) : null;
  const selected = top?.is === "node" ? top.i : -1;
  const pinKey = selected >= 0 ? nodePin(core, selected) : answer ? askPin(answer.line) : record ? recordPin(core, record) : null;
  const pinned = !!pinKey && pins.some((p) => p.key === pinKey);
  /** The records behind what is open. */
  const refs: readonly RecordRef[] = useMemo(() => noted?.refs ?? (record ? [record] : answer ? answer.a.refs : signal ? signal.refs : selected >= 0 ? core.touching[selected] : []), [core, noted, record, answer, signal, selected]);
  const title = noted?.title ?? (record ? core.sets[record[0]].label : answer ? answer.a.title : signal ? signal.title : selected >= 0 ? core.nodes[selected].n : "");
  const found = useMemo(() => signals(core), [core]);
  const things = useMemo(() => core.nodes.filter((n) => n.k !== "table").length, [core]);
  const opened = useMemo(() => core.nodes.reduce((n, x) => n + (x.k !== "table" && seen.has(nodeKey(x)) ? 1 : 0), 0), [core, seen]);

  const pinNodes = useMemo(() => (board ? resolve(core, pins).flatMap((p) => (p.is === "node" ? [p.i] : [])) : []), [board, core, pins]);
  /** The replay moves every frame; what is written about it changes by the day. */
  const raceDay = today == null ? null : Math.floor(today);

  const stage = useRef<HTMLDivElement>(null);
  const forms = useRef<HTMLDivElement>(null);
  const canvas = useRef<HTMLCanvasElement>(null);
  const marks = useRef<HTMLCanvasElement>(null);
  const renderer = useRef<Renderer>(null);
  const input = useRef<HTMLInputElement>(null);
  const marked = useRef<Marked>({ selected: -1, hovered: -1, lit: [], labels: [], brief: true, old: true, links: [], covered: [] });
  const formRef = useRef(form);
  const recording = useRef<Recording | null>(null);
  /** Draws names and lines without regard to the panels, for a saved picture. */
  const clean = useRef<(ctx: CanvasRenderingContext2D) => void>(() => {});
  const caption = useRef<Caption>({ head: "", title: "", foot: "" });
  /** The user came closer or stepped back: the camera then keeps their distance. */
  const zoomed = useRef(false);
  const params = useSearchParams();

  // ---------------------------------------------------------------------------------------------- actions
  const say = useCallback((text: string) => setNotice({ text, id: performance.now() }), []);
  const markSeen = useCallback((i: number) => {
    const k = nodeKey(core.nodes[i]);
    if (!seen.has(k)) setStored([...stored, k]);
  }, [core, seen, stored, setStored]);

  /** The address names the nearest thing or question in view, so it can be shared and reloaded. */
  const address = useCallback((next: View[], shape: FormationId) => {
    const q = new URLSearchParams(window.location.search);
    const put = (k: string, v: string | null) => (v ? q.set(k, v) : q.delete(k));
    const v = next.findLast((x) => x.is === "node" || x.is === "answer");
    put("node", v?.is === "node" ? nodeKey(core.nodes[v.i]) : null);
    put("ask", v?.is === "answer" ? v.line : null);
    const s = next.at(-1);
    put("find", s?.is === "signal" ? s.s.id : null);
    put("note", null);
    put("form", shape === "reactor" ? null : shape);
    return q.size ? `/core?${q}` : "/core";
  }, [core]);
  /** Shows a stack of views, as a new step of the history or in place of the present one. */
  const go = useCallback((next: View[], how: "push" | "replace") => {
    const id = `${performance.timeOrigin}.${++entries}`;
    desk.memory.set(id, { views: next, inside: how === "push" });
    if (how === "push") window.history.pushState({ core: id }, "", address(next, formRef.current));
    else note(id, address(next, formRef.current));
    desk.here = { id, search: window.location.search };
    setViews(next);
    setSheet(next.length ? "file" : null);
  }, [address]);

  const open = useCallback((i: number) => {
    markSeen(i);
    if (core.nodes[i].k === "table") setForm("archive");
    if (selected === i) setSheet("file");
    else go([...views, { is: "node", i }], "push");
  }, [core, markSeen, selected, views, go]);
  const openRecord = useCallback((ref: RecordRef) => go([...views, { is: "record", ref }], "push"), [views, go]);
  /** What a typed line opens. */
  const read = useCallback((line: string): View => {
    if (/^(help|manual|\?)$/i.test(line)) return { is: "manual" };
    if (/^(pinboard|pins|my board)$/i.test(line)) return { is: "board" };
    const a = ask(core, line);
    return a.kind === "node" && a.focus != null ? { is: "node", i: a.focus } : { is: "answer", a, line };
  }, [core]);
  const back = useCallback(() => {
    if (!views.length) return;
    if (desk.memory.get(desk.here.id)?.inside) window.history.back();
    else go(views.slice(0, -1), "replace");
  }, [views, go]);
  /** Lets go of what is chosen. */
  const free = useCallback(() => {
    setLit(null);
    setAlone(false);
    if (views.length) go(EMPTY, "push");
    else setSheet(null);
  }, [views, go]);
  /** Lets go of everything: what is chosen, the year, the hidden kinds, the replay. */
  const release = useCallback(() => {
    setPlaying(false);
    setNow(2);
    setYear(null);
    setOff((s) => (s.size ? new Set() : s));
    setTuning(false);
    free();
  }, [free]);
  const showYear = useCallback((y: number | null) => {
    setPlaying(false);
    setNow(2);
    setYear(y);
  }, []);
  const pin = useCallback((key: string, note: string | null) => {
    const has = pins.find((p) => p.key === key);
    if (note === null) setPins(pins.filter((p) => p.key !== key));
    else if (has) setPins(pins.map((p) => (p.key === key ? (note ? { key, note } : { key }) : p)));
    else if (pins.length >= MAX_PINS) return say(`The board holds ${MAX_PINS} things. Take one off first.`);
    else setPins([...pins, { key }]);
  }, [pins, setPins, say]);
  const drift = useCallback(() => {
    // Stay close: first an unopened neighbour of the thing in view, then anything unopened.
    const near = selected >= 0 ? neighbours(core, selected).map((x) => x.node) : [];
    const pool = [near, core.nodes.map((_, i) => i)].map((l) => l.filter((i) => core.nodes[i].k !== "table" && core.touching[i].length + core.below[i].length > 0 && !seen.has(nodeKey(core.nodes[i])))).find((l) => l.length);
    if (pool) open(pool[Math.floor(Math.random() * pool.length)]);
  }, [core, seen, selected, open]);
  const pinThis = useCallback(() => {
    if (!pinKey) return say("Open a file, an answer or a record to pin it.");
    pin(pinKey, pinned ? null : "");
    say(pinned ? "Taken off the board." : "Pinned to the board.");
  }, [pinKey, pinned, pin, say]);
  const tabulate = useCallback(() => (refs.length ? setTable({ title, refs }) : say("Open something that holds records to see them as a table.")), [refs, title, say]);
  const endShow = useCallback(() => {
    setTold(null);
    // The deck is hidden during the show; the focus goes back to the button that began it.
    setTimeout(() => stage.current?.querySelector<HTMLElement>(".core-tell")?.focus({ preventScroll: true }), 60);
  }, []);
  const tell = useCallback(() => {
    setPlaying(false);
    setNow(2);
    setYear(null);
    setAlone(false);
    setLit(null);
    setTuning(false);
    setSheet(null);
    setOff((s) => (s.size ? new Set() : s));
    setForm("reactor");
    setTold({ at: 0, playing: true });
  }, []);
  const build = useCallback(() => {
    setNow(2);
    setPlaying(false);
    renderer.current?.grow(7, 1, true);
  }, []);
  const fileName = `${core.career.name}-${form}`.toLowerCase().normalize("NFD").replace(/[^a-z0-9]+/g, "-");
  const shoot = useCallback(() => {
    const r = renderer.current;
    if (!r) return say("Without WebGL there is no picture to save.");
    const ink = inkOf(stage.current!);
    picture(r, caption.current, ink, (ctx) => clean.current(ctx)).then((b) => {
      if (!b) return say("The browser could not write the picture.");
      save(b, `fusion-${fileName}.png`);
      say("Picture saved.");
    });
  }, [say, fileName]);
  const shootFilm = useCallback(() => {
    if (recording.current) return recording.current.stop();
    const r = renderer.current;
    const made = r && canRecord() ? film(r.size(), inkOf(stage.current!), (b, end) => {
      recording.current = null;
      setFilming(false);
      save(b, `fusion-${fileName}.${end}`);
      say("Video saved.");
    }) : null;
    if (!made) return say("This browser cannot record the picture.");
    recording.current = made;
    setFilming(true);
    r!.wake();
  }, [say, fileName]);
  const full = useCallback(() => {
    if (document.fullscreenElement) void document.exitFullscreen();
    else stage.current?.requestFullscreen?.().catch(() => say("The browser refused full screen."));
  }, [say]);
  const toggleView = useCallback((v: View) => (viewKey(v) === viewKey(top) ? back() : go([...views, v], "push")), [top, back, go, views]);
  const act = useCallback((c: Command) => {
    if (c.do === "form") setForm(c.form);
    else if (c.do === "year") {
      showYear(c.year);
    } else if (c.do === "family" && c.family === "before") setBefore(c.on);
    else if (c.do === "family") setOff((s) => { const n = new Set(s); if (c.on) n.delete(c.family); else n.add(c.family); return n; });
    else if (c.do === "colour") setBy(c.by);
    else if (c.do === "manual" || c.do === "board") go([...views, { is: c.do }], "push");
    else ({ clear: release, drift, replay: () => setPlaying(true), grow: build, show: tell, pin: pinThis, table: tabulate, picture: shoot, record: shootFilm, alone: () => setAlone((x) => !x), full, tune: () => setTuning(true) })[c.do]();
  }, [release, drift, build, tell, pinThis, tabulate, shoot, shootFilm, full, go, views, showYear, setBefore]);
  const run = useCallback((line: string) => {
    setPast((p) => [...p.filter((x) => x !== line), line].slice(-50));
    const c = command(core, line);
    if (c) return act(c);
    const v = read(line);
    if (v.is === "node") return open(v.i);
    if (v.is === "answer" && v.a.refs.some(([s]) => core.sets[s].family === "archive")) setForm("archive");
    if (viewKey(v) === viewKey(top)) setSheet("file");
    else go([...views, v], "push");
  }, [core, read, open, top, views, go, act]);
  const point = useCallback((i: number | null) => {
    marked.current.hovered = i ?? -1;
    renderer.current?.wake();
  }, []);
  const toggle = useCallback((f: Family) => (f === "before" ? setBefore(!before) : setOff((s) => { const n = new Set(s); if (!n.delete(f)) n.add(f); return n; })), [before, setBefore]);

  useEffect(() => rememberSeason(season), [season]);
  useEffect(() => {
    // Coming back to a page that was kept runs this again; the address may then name something else already.
    if (!desk.here.id || (window.history.state as { core?: string } | null)?.core !== desk.here.id) return;
    note(desk.here.id, address(onDesk(), form));
    desk.here.search = window.location.search;
  }, [form, address]);

  // The address changed without us: the first visit, a link from a page or the command menu, a step in the history.
  const follow = useCallback(() => {
    if (window.location.pathname !== "/core") return;
    // The views point into this graph: another career, or the same one after an import, starts with an empty desk.
    if (desk.of !== core) Object.assign(desk, { of: core, memory: new Map(), here: { id: "", search: "" } });
    const id = (window.history.state as { core?: string } | null)?.core;
    const open = onDesk();
    if (id && id === desk.here.id) {
      setViews(open);
      return;
    }
    const known = id ? desk.memory.get(id) : undefined;
    // An entry of the Core that this desk does not know was made before a reload: it shows only what its address names.
    const old = !!id && !known;
    if (known) {
      desk.here = { id: id!, search: window.location.search };
      setViews(known.views);
      setSheet(known.views.length ? "file" : null);
      return;
    }
    const q = new URLSearchParams(window.location.search);
    const line = q.get("ask")?.slice(0, 200).trim();
    const node = findNode(core, q.get("node"));
    const hit = q.get("find") ? signals(core).find((s) => s.id === q.get("find")) : undefined;
    const v: View | null = hit ? { is: "signal", s: hit } : line ? read(line) : node >= 0 ? { is: "node", i: node } : null;
    const shape = FORMATIONS.find((x) => x.id === q.get("form"))?.id;
    const wants = shape ?? (v?.is === "node" && core.nodes[v.i].k === "table" ? "archive" : null);
    // Another season changes the links to the pages and leaves the desk as it is.
    const subject = (search: string) => { const x = new URLSearchParams(search); return `${x.get("node")} ${x.get("ask")} ${x.get("find")}`; };
    const kept = !old && subject(window.location.search) === subject(desk.here.search) && !!desk.here.id;
    const same = kept || (!old && !!v && viewKey(v) === viewKey(open.at(-1)));
    if (wants) {
      formRef.current = wants;
      setForm(wants);
    }
    // Something asked for from outside, by the search or a link, is not hidden behind the show.
    if (v && !kept) setTold(null);
    if (v?.is === "node") {
      markSeen(v.i);
      // A note on a page leads to the records it rests on.
      const n = q.get("note") ? about(core, v.i).find((x) => x.id === q.get("note")) : undefined;
      if (n) setLit({ of: viewKey(v), n });
    }
    // A link adds to what is open.
    go(same ? open : v ? (old ? [v] : [...open, v]) : EMPTY, "replace");
  }, [core, read, markSeen, go]);
  const followed = useRef(follow);
  // Before the first paint, so that a page opened by a link never shows an empty desk first.
  useLayoutEffect(() => {
    followed.current = follow;
  }, [follow]);
  useLayoutEffect(() => queueMicrotask(() => followed.current()), [params]);
  useEffect(() => {
    const onPop = () => followed.current();
    window.addEventListener("popstate", onPop);
    return () => window.removeEventListener("popstate", onPop);
  }, []);

  // A row that opens a file disappears with its list. The focus then goes to the title of the file, not to the page.
  const shown = viewKey(top);
  const lastShown = useRef(shown);
  useEffect(() => {
    if (lastShown.current === shown) return;
    lastShown.current = shown;
    const title = stage.current?.querySelector<HTMLElement>(".core-side.is-right .core-title");
    if (!title || (document.activeElement && document.activeElement !== document.body)) return;
    title.tabIndex = -1;
    title.focus({ preventScroll: true });
  }, [shown]);

  // ---------------------------------------------------------------------------------------------- picture
  const shapes = useMemo(() => guides(core, layout), [core, layout]);
  const text = useCallback((i: number): [string, string?] => {
    if (i < layout.nodeCount) {
      const n = core.nodes[i];
      if (n.k === "table") return [n.n, n.d ?? undefined];
      return [n.n, `${KIND_LABEL[n.k][0].toLowerCase()} · ${core.touching[i].length.toLocaleString("en-GB")} records`];
    }
    const s = core.sets[layout.set[i]];
    const row = s.rows[layout.row[i]];
    const who = s.links.flatMap((k, c) => ((row[c] as number) >= 0 && k !== "team" ? [core.nodes[row[c] as number].n] : [])).slice(0, 2).join(", ") || core.nodes[row[s.links.indexOf("team")] as number]?.n || s.label;
    return [who, `${s.label} · ${recordLine(s, row, 2)}`.slice(0, 64)];
  }, [core, layout]);

  useEffect(() => {
    const c = canvas.current!;
    const m = marks.current!;
    const ctx = m.getContext("2d")!;
    const css = getComputedStyle(stage.current!);
    const font = css.getPropertyValue("--font-code") || "monospace";
    let ink = { fg: "", mute: "", line: "", plate: "", plateInk: "", box: "" };
    const readInk = () => {
      const v = (k: string) => css.getPropertyValue(k).trim();
      ink = { fg: v("--color-fg"), mute: v("--color-fg-3"), line: v("--color-line-strong"), plate: v("--color-plate"), plateInk: v("--color-plate-ink"), box: v("--color-bg") };
    };
    readInk();
    let r: Renderer;
    try {
      r = createRenderer(c, layout, formRef.current, { light: false, bg: [0, 0, 0] }, {
        frame: () => {
          const { width, height } = r!.size();
          const dpr = Math.min(2, window.devicePixelRatio || 1);
          if (m.width !== Math.round(width * dpr) || m.height !== Math.round(height * dpr)) {
            m.width = Math.round(width * dpr);
            m.height = Math.round(height * dpr);
          }
          drawMarks(ctx, r!, core, layout, shapes[formRef.current], marked.current, ink, text, font);
          recording.current?.frame(c, m, caption.current);
        },
      });
    } catch {
      r = null;
    }
    renderer.current = r;
    clean.current = (to) => void (r && drawMarks(to, r, core, layout, shapes[formRef.current], { ...marked.current, hovered: -1, covered: [] }, ink, text, font));
    if (!r) {
      queueMicrotask(() => setDrawn(false));
      return;
    }
    // The first time in this visit the career comes in record by record.
    if (!session.grown && !readLook().includes("still")) r.grow(3.4, 1, true);
    session.grown = true;
    const inkWatch = new MutationObserver(() => requestAnimationFrame(readInk));
    inkWatch.observe(document.documentElement, { attributes: true });

    // Drag turns, wheel and pinch come closer, a click opens.
    const held = new Map<number, { x: number; y: number }>();
    let moved = 0;
    let gap = 0;
    let hover = 0;
    const at = (e: PointerEvent | WheelEvent) => {
      const b = c.getBoundingClientRect();
      return { x: e.clientX - b.left, y: e.clientY - b.top };
    };
    const zoom = (f: number) => {
      zoomed.current = true;
      r!.camera.dist = Math.min(8, Math.max(0.7, r!.camera.dist * f));
      r!.wake();
    };
    const down = (e: PointerEvent) => {
      held.set(e.pointerId, at(e));
      if (held.size === 1) moved = 0;
      c.setPointerCapture(e.pointerId);
    };
    const move = (e: PointerEvent) => {
      const p = at(e);
      const was = held.get(e.pointerId);
      if (!was) {
        if (e.pointerType === "mouse" && !hover)
          hover = requestAnimationFrame(() => {
            hover = 0;
            const i = r!.pick(p.x, p.y);
            if (marked.current.hovered !== i) {
              marked.current.hovered = i;
              c.style.cursor = i >= 0 ? "pointer" : "";
              r!.wake();
            }
          });
        return;
      }
      const [dx, dy] = [p.x - was.x, p.y - was.y];
      held.set(e.pointerId, p);
      moved += Math.abs(dx) + Math.abs(dy);
      if (held.size === 2) {
        const [a, b] = [...held.values()];
        const d = Math.hypot(a.x - b.x, a.y - b.y);
        if (gap) zoom(gap / d);
        gap = d;
        return;
      }
      const cam = r!.camera;
      if (e.shiftKey || e.buttons === 4) {
        const k = cam.dist / r!.size().height;
        cam.target[0] -= Math.cos(cam.yaw) * dx * k * 0.75;
        cam.target[2] += Math.sin(cam.yaw) * dx * k * 0.75;
        cam.target[1] += dy * k * 0.75;
      } else {
        cam.yaw += dx * 0.0055;
        cam.pitch = Math.min(1.5, Math.max(-1.5, cam.pitch + dy * 0.0055));
      }
      r!.wake();
    };
    const up = (e: PointerEvent) => {
      const was = held.delete(e.pointerId);
      gap = 0;
      if (!was || held.size || moved > 6 || e.type === "pointercancel") return;
      const p = at(e);
      const i = r!.pick(p.x, p.y, e.pointerType === "mouse" ? 12 : 22);
      stage.current!.dispatchEvent(new CustomEvent("core:pick", { detail: { i, more: e.shiftKey } }));
    };
    const wheel = (e: WheelEvent) => {
      e.preventDefault();
      zoom(Math.exp(Math.max(-60, Math.min(60, e.deltaY)) * 0.0022));
    };
    const leave = () => {
      marked.current.hovered = -1;
      r!.wake();
    };
    const restored = () => setLife((n) => n + 1);
    c.addEventListener("webglcontextrestored", restored);
    c.addEventListener("pointerdown", down);
    c.addEventListener("pointermove", move);
    c.addEventListener("pointerup", up);
    c.addEventListener("pointercancel", up);
    c.addEventListener("pointerleave", leave);
    c.addEventListener("wheel", wheel, { passive: false });
    return () => {
      cancelAnimationFrame(hover);
      inkWatch.disconnect();
      c.removeEventListener("webglcontextrestored", restored);
      c.removeEventListener("pointerdown", down);
      c.removeEventListener("pointermove", move);
      c.removeEventListener("pointerup", up);
      c.removeEventListener("pointercancel", up);
      c.removeEventListener("pointerleave", leave);
      c.removeEventListener("wheel", wheel);
      recording.current?.stop();
      r!.destroy();
      renderer.current = null;
    };
  }, [core, layout, shapes, text, life]);

  useEffect(() => {
    const el = stage.current!;
    const onPick = (e: Event) => {
      const { i, more } = (e as CustomEvent<{ i: number; more: boolean }>).detail;
      // In the show a point ends it and opens; empty space leaves it running.
      if (told) {
        if (i < 0) return;
        setTold(null);
      }
      // Empty space, or the chosen thing once more: let go of it.
      if (i < 0 || i === marked.current.selected) return free();
      if (i >= layout.nodeCount) return openRecord([layout.set[i], layout.row[i]]);
      // With Shift: the chosen thing against this one, or the chain between them.
      if (more && selected >= 0) return run(`${core.nodes[selected].n} ${core.nodes[selected].k === core.nodes[i].k && ["driver", "team"].includes(core.nodes[i].k) ? "vs" : ">"} ${core.nodes[i].n}`);
      open(i);
    };
    el.addEventListener("core:pick", onPick);
    return () => el.removeEventListener("core:pick", onPick);
  }, [core, layout, open, openRecord, free, run, selected, told]);

  useEffect(() => {
    formRef.current = form;
    zoomed.current = false;
    renderer.current?.formation(form);
  }, [form]);
  useEffect(() => {
    const p = paint(core, layout, by, tone === "light");
    renderer.current?.paint(p.color, p.size, p.thread);
    renderer.current?.theme(tone === "light" ? { light: true, bg: [0.953, 0.945, 0.933] } : { light: false, bg: [0.022, 0.016, 0.03] });
  }, [core, layout, by, tone, life]);
  useEffect(() => renderer.current?.motion(pace === "live"), [pace, layout, life]);
  useEffect(() => renderer.current?.calm(!turning), [turning, life]);
  useEffect(() => renderer.current?.tune(tune), [tune, life]);
  useEffect(() => renderer.current?.until(span ? Math.min(now, span[1]) : now, span?.[0]), [now, span, life]);
  useEffect(() => {
    const fit = () => {
      if (!stage.current) return;
      const wide = matchMedia("(width >= 64rem)").matches && !wideOpen;
      const b = stage.current.getBoundingClientRect();
      // Between the panels there is less room than in the window: the shape shrinks to it, down to about three quarters.
      // The wall is read from edge to edge, so it is fitted to the free width, with a margin for the names on its left.
      const free = b.width - (wide && !told ? 268 + 348 + 40 : told && b.width >= 900 ? b.width * 0.4 : 24);
      const room = form === "wall"
        ? Math.min(1.25, free / (drawnWidth("wall", layout.wall.width + 1.15) * b.height * Math.min(1, b.width / b.height / 0.95)))
        : wide ? Math.min(1, Math.max(0.76, (b.width - 640) / (b.height * 0.95))) : 1;
      renderer.current?.shift(told && b.width >= 900 ? 0.34 : wide ? (268 - 348) / b.width : 0, told ? (b.width >= 900 ? 0.02 : 0.24) : wide || bare ? 76 / b.height : 0.18, room);
      marked.current.covered = [...stage.current.querySelectorAll(".core-top > *, .core-side, .core-deck, .core-show > *, .core-float, .core-tune")].flatMap((e) => {
        const r = e.getBoundingClientRect();
        return r.width && getComputedStyle(e).visibility !== "hidden" ? [[r.left - b.left, r.top - b.top, r.width, r.height] as [number, number, number, number]] : [];
      });
      renderer.current?.wake();
    };
    fit();
    // Once more after the panels have moved.
    const later = setTimeout(fit, 340);
    window.addEventListener("resize", fit);
    return () => {
      clearTimeout(later);
      window.removeEventListener("resize", fit);
    };
  }, [bare, told, wideOpen, tuning, sheet, form, layout, shown, life]);

  // On a phone the row of shapes is wider than the window: the chosen one is moved into it.
  useEffect(() => {
    const [row, on] = [forms.current, forms.current?.querySelector<HTMLElement>("[aria-pressed=true]")];
    if (row && on) row.scrollLeft = on.offsetLeft - (row.clientWidth - on.offsetWidth) / 2;
  }, [form, life]);

  // What lights up: one record, an answer, a finding, the thing in view, or everything.
  useEffect(() => {
    const r = renderer.current;
    if (!r) return;
    const state = new Float32Array(layout.count);
    // The field lines are the skin of the reactor; in it the drivers' own lines step back.
    const thread = Float32Array.from(layout.threads.driver, (d) => (d < 0 ? (form === "reactor" ? 1 : 0) : form === "reactor" ? 0.3 : 1));
    const quiet = form === "archive";
    const yearOnly = scene ? !!scene.span : year != null;
    const base = (i: number) => {
      const f = layout.family[i];
      if (off.has(FAMILY_AT[f])) return 0;
      // One year alone: records of the present state belong to no year. Things stay, because they carry the names.
      if (yearOnly && i >= layout.nodeCount && layout.time[i] < 0 && f !== 4) return 0;
      return f === 4 ? (quiet ? 1 : 0.32) : quiet ? 0.16 : 1;
    };
    for (let i = 0; i < layout.count; i++) state[i] = base(i);
    const lights = scene ? scene.refs : refs;
    const own = scene ? scene.nodes : noted ? [...new Set([...(selected >= 0 ? [selected] : []), ...noted.nodes])] : record ? core.sets[record[0]].links.map((_, i) => core.sets[record[0]].rows[record[1]][i] as number).filter((n) => n >= 0) : answer ? answer.a.nodes : signal ? signal.nodes : board ? pinNodes : selected >= 0 ? [selected] : [];
    const near = !scene && !noted && !record && !answer && !signal && selected >= 0 ? neighbours(core, selected).map((x) => x.node) : [];
    const focused = lights.length + own.length + near.length > 0;
    if (focused) {
      for (let i = 0; i < layout.count; i++) state[i] = alone && !scene ? 0 : Math.min(state[i], i < layout.nodeCount ? 0.1 : 0.09);
      for (let i = 0; i < thread.length; i++) thread[i] *= alone && !scene ? 0 : 0.1;
      const glow = lights.length > 1500 ? 1.1 : lights.length > 300 ? 1.5 : 2.2;
      for (const [s, i] of lights) state[layout.first[s] + i] = glow;
      for (const n of near) state[n] = 0.9;
      for (const n of own) state[n] = 2.2;
      const drivers = new Set(own.filter((n) => core.nodes[n].k === "driver"));
      const teams = new Set(own.filter((n) => core.nodes[n].k === "team"));
      for (let i = 0; i < layout.threads.count; i++) if (drivers.has(layout.threads.driver[i]) || (teams.has(layout.threads.team[i]) && (layout.threads.driver[i] >= 0 || form === "reactor"))) thread[i] = drivers.size + teams.size > 6 ? 0.8 : 2.4;
    } else if (off.has("track")) thread.fill(0);
    r.light(state, thread);
    const heavy = (k: "team" | "driver" | "circuit", n: number) => [...ofKind(core, k)].sort((a, b) => core.touching[b].length - core.touching[a].length).slice(0, n);
    // The archive is labelled by subject: the largest table of each stands for it.
    const subjects = quiet && !focused ? [...Map.groupBy(ofKind(core, "table"), (i) => core.nodes[i].d ?? "").values()].map((l) => l.reduce((a, b) => (core.touching[b].length > core.touching[a].length ? b : a))) : [];
    marked.current = { ...marked.current, hovered: -1, selected: scene ? -1 : record ? layout.first[record[0]] + record[1] : answer || signal ? -1 : selected, lit: own.slice(0, 12), labels: focused ? near.filter((n) => core.nodes[n].k !== "table").slice(0, 9) : quiet ? subjects : form === "wall" ? [] : form === "globe" ? heavy("circuit", 24) : [...heavy("team", 11), ...(form === "reactor" ? [] : heavy("driver", 6))], brief: !focused && !quiet, old: !off.has("before") && !scene && year == null, links: record ? own : near.slice(0, 60) };
    if (!scene && (record || (selected >= 0 && !answer && !signal))) {
      const i = record ? layout.first[record[0]] + record[1] : selected;
      const p = layout.positions[form];
      r.camera.target = [p[i * 3] * 0.55, p[i * 3 + 1] * 0.55, p[i * 3 + 2] * 0.55];
      if (!zoomed.current) r.camera.dist = HOME[form].dist * 0.86;
      r.spin(false);
    } else {
      r.camera.target = [...HOME[form].target];
      if (!zoomed.current) r.camera.dist = HOME[form].dist;
      r.spin(form !== "wall");
    }
    r.wake();
  }, [core, layout, form, off, selected, answer, record, signal, noted, board, pinNodes, refs, scene, alone, year, life]);

  // The words of a saved picture or film.
  useEffect(() => {
    const foot = `${core.career.name}${core.career.demo && !/fictional/i.test(core.career.name) ? ", fictional demo career" : ""}`;
    if (scene) caption.current = { head: scene.head, title: scene.title, figure: scene.figure, foot };
    else if (title) caption.current = { head: noted ? core.nodes[selected]?.n ?? "" : answer ? answer.line : year != null ? String(year) : KIND_LABEL[core.nodes[selected]?.k]?.[0] ?? "The Core", title, figure: noted?.value ?? signal?.value ?? answer?.a.value, foot };
    else if (raceDay != null) {
      const c = championshipOn(core, raceDay);
      caption.current = { head: fmtDate(isoDay(raceDay)), title: c ? `${core.nodes[c.drivers[0].key].n} leads` : "Before the first race", figure: c ? `${fmtCell(c.drivers[0].points, "points")} pts` : undefined, foot };
    } else caption.current = { head: "The Core", title: core.career.name, figure: `${core.total.toLocaleString("en-GB")} records`, foot };
  }, [core, scene, title, noted, answer, signal, selected, year, raceDay]);

  useEffect(() => {
    if (!filming) return;
    const t = setTimeout(() => recording.current?.stop(), FILM * 1000);
    return () => clearTimeout(t);
  }, [filming]);
  useEffect(() => {
    if (!notice) return;
    const t = setTimeout(() => setNotice(null), 4000);
    return () => clearTimeout(t);
  }, [notice]);

  // Replay.
  useEffect(() => {
    if (!playing) return;
    let raf = 0;
    let last = 0;
    const [from, to] = span ?? [0, 1];
    let t = now >= to || now < from ? from : now;
    // The whole career in about twenty-five seconds, one year in twelve or more.
    const pace = Math.min(1 / 25, (to - from) / 12);
    const step = (at: number) => {
      t += last ? Math.min(0.1, (at - last) / 1000) * pace : 0;
      last = at;
      if (t >= to) {
        setNow(2);
        setPlaying(false);
        return;
      }
      setNow(t);
      raf = requestAnimationFrame(step);
    };
    raf = requestAnimationFrame(step);
    return () => cancelAnimationFrame(raf);
    // `now` is the starting point only; the loop owns it while it runs.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [playing, year]);

  // ---------------------------------------------------------------------------------------------- keys
  useEffect(() => {
    let g = 0;
    const onKey = (e: KeyboardEvent) => {
      if (told || e.ctrlKey || e.metaKey || e.altKey || typing(e.target) || document.querySelector("dialog[open]")) return;
      // "g" starts a jump to another page (command menu); the key after it is not ours.
      if (e.key === "g") {
        g = Date.now();
        return;
      }
      if (Date.now() - g < 1200) return;
      if (!keys && e.key !== "Escape") return;
      const button = e.target instanceof HTMLElement && e.target.matches("button, a, summary, input");
      const f = FORMATIONS[Number(e.key) - 1];
      if (f) setForm(f.id);
      else if (e.key === "`") {
        e.preventDefault();
        input.current?.focus();
      } else if (e.key === "Escape") release();
      else if (e.key === "Backspace") back();
      else if (e.key === " " && !button) {
        e.preventDefault();
        setPlaying((p) => !p);
      } else if (e.key === "d") drift();
      else if (e.key === "c") setBy((b) => (b === "family" ? "team" : "family"));
      else if (e.key === "h") setBare((b) => !b);
      else if (e.key === "p") pinThis();
      else if (e.key === "b") toggleView({ is: "board" });
      else if (e.key === "t") {
        // The table opens with its search in focus; the key must not end up in it.
        e.preventDefault();
        tabulate();
      }
      else if (e.key === "s") tell();
      else if (e.key === "i") setAlone((x) => !x);
      else if (e.key === "f") full();
      else if (e.target === document.body && renderer.current) {
        // Nothing holds the focus: the arrows turn the picture, plus and minus change the distance.
        const cam = renderer.current.camera;
        const turn = { ArrowLeft: [-0.16, 0], ArrowRight: [0.16, 0], ArrowUp: [0, 0.12], ArrowDown: [0, -0.12] }[e.key];
        if (turn) {
          cam.yaw += turn[0];
          cam.pitch = Math.min(1.5, Math.max(-1.5, cam.pitch + turn[1]));
        } else if (e.key === "+" || e.key === "=" || e.key === "-") {
          zoomed.current = true;
          cam.dist = Math.min(8, Math.max(0.7, cam.dist * (e.key === "-" ? 1.14 : 0.88)));
        } else return;
        e.preventDefault();
        renderer.current.wake();
      }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [release, back, drift, keys, told, pinThis, toggleView, tabulate, tell, full]);

  // ---------------------------------------------------------------------------------------------- desk
  const shared = useMemo(() => ({ core, seen, open, record: openRecord, run, point }), [core, seen, open, openRecord, run, point]);
  const f = FORMATIONS.find((x) => x.id === form)!;
  const upTo = raceDay == null ? null : fmtDate(isoDay(raceDay));
  const file = manual ? <Manual core={core} run={run} keys={keys} setKeys={setKeys} />
    : board ? <BoardView {...shared} list={resolve(core, pins)} set={pin} clear={() => setPins([])} />
    : record ? <RecordFile {...shared} refTo={record} />
    : answer ? <AnswerFile {...shared} a={answer.a} line={answer.line} />
    : signal ? null
    : selected >= 0 ? <Dossier key={selected} {...shared} i={selected} season={season} archiveOwn={archiveOwn} noted={noted?.id ?? null} note={(n) => setLit(noted?.id === n.id ? null : { of: shown, n })} />
    : null;
  const live = !file && !signal && today != null;
  const says = manual ? "Manual" : board ? "Board" : record ? `Record of ${core.sets[record[0]].label}` : answer ? `${answer.a.title}. ${answer.a.lead ?? answer.a.value ?? ""}` : signal ? signal.text : selected >= 0 ? `File on ${core.nodes[selected].n}` : "Findings";
  /** Everything that narrows the picture, each with a way out. */
  const chips = [
    ...(title && !noted ? [["view", title]] : []),
    ...(noted ? [["note", `${core.nodes[selected].n}: ${noted.title}`]] : []),
    ...(alone ? [["alone", "Isolated"]] : []),
    ...(year != null ? [["year", `Only ${year}`]] : []),
    ...[...dropped].map((x) => [x, `Without ${FAMILY_LABEL[x].toLowerCase()}`]),
  ];
  const drop = (id: string) => {
    if (id === "view") free();
    else if (id === "note") setLit(null);
    else if (id === "alone") setAlone(false);
    else if (id === "year") showYear(null);
    else toggle(id as Family);
  };
  return (
    <div ref={stage} className={clsx("core-stage", wideOpen && "is-bare", told && "is-show")} data-sheet={sheet ?? undefined}>
      <h1 className="sr-only">The Core: {core.career.name}</h1>
      <canvas ref={canvas} className="core-canvas" aria-hidden />
      <canvas ref={marks} className="core-canvas pointer-events-none" aria-hidden />
      {!drawn && <p className="core-nogl">This browser has no WebGL 2, so the picture is missing. The index, the files and the console work all the same.</p>}

      <div className="core-top">
        <div ref={forms} role="group" aria-label="Formation" className="core-forms">
          {FORMATIONS.map((x, i) => (
            <button key={x.id} type="button" aria-pressed={x.id === form} onClick={() => setForm(x.id)} title={`${x.reads} (${i + 1})`}>
              {x.label}
            </button>
          ))}
        </div>
        {chips.length > 0 ? (
          <ul className="core-chips" aria-label="In view">
            {chips.map(([id, label]) => (
              <li key={id}><button type="button" onClick={() => drop(id)} title="Let go"><span>{label}</span><X aria-hidden className="size-3.5 shrink-0" /><span className="sr-only">, let go</span></button></li>
            ))}
          </ul>
        ) : (
          <p className="core-reads">{f.reads}</p>
        )}
      </div>

      <section aria-label="Index" className="core-side is-left">
        <header>
          <span>Index</span>
          <button type="button" className="core-tool lg:hidden" aria-label="Close" onClick={() => setSheet(null)}><X className="size-4" /></button>
        </header>
        <div className="core-scroll">
          <div className="core-mapped">
            <p><b>{opened}</b> of {things.toLocaleString("en-GB")} things opened</p>
            <span aria-hidden><i style={{ width: `${(opened / Math.max(1, things)) * 100}%` }} /></span>
            <button type="button" onClick={drift}><Shuffle aria-hidden className="size-3.5" /> Drift to an unopened one</button>
          </div>
          <IndexTree {...shared} off={off} toggle={toggle} />
        </div>
      </section>

      <section aria-label="File" className="core-side is-right">
        <p role="status" className="sr-only">{says}</p>
        <header>
          {file || signal ? (
            <button type="button" className="core-tool" onClick={back}><ArrowLeft aria-hidden className="size-3.5" /> Back</button>
          ) : (
            <span>{live ? "Championship" : "Findings"}</span>
          )}
          {pinKey && <button type="button" className="core-tool ml-auto" aria-pressed={pinned} title={pinned ? "Take off the board (P)" : "Pin to the board (P)"} onClick={pinThis}>{pinned ? <PinOff aria-hidden className="size-3.5" /> : <PinIcon aria-hidden className="size-3.5" />}{pinned ? "Unpin" : "Pin"}</button>}
          {refs.length > 0 && <button type="button" className={clsx("core-tool", !pinKey && "ml-auto")} title="Every record behind it, with every field (T)" onClick={tabulate}><Table2 aria-hidden className="size-3.5" /> Table</button>}
          {(file || signal || chips.length > 0) && <button type="button" className={clsx("core-tool", !pinKey && !refs.length && "ml-auto")} title="Let go of everything (Esc)" onClick={release}><X aria-hidden className="size-3.5" /> Clear</button>}
          <button type="button" className="core-tool lg:hidden" aria-label="Close" onClick={() => setSheet(null)}><X className="size-4" /></button>
        </header>
        <div className="core-scroll" key={signal ? "" : shown}>
          {upTo && !manual && !board && !live && <p className="core-note is-warn mb-3">{year != null ? `The picture shows the dated records of ${year} only.` : `The picture stands at ${upTo}.`} What is written here covers the whole career.</p>}
          {live ? <Live core={core} at={today} light={tone === "light"} open={open} point={point} /> : file ?? <SignalList list={found} active={signal?.id ?? null} show={(s) => (signal?.id === s.id ? back() : go([{ is: "signal", s }], "push"))} />}
        </div>
      </section>

      {live && !told && <div className="core-float"><Live core={core} at={today} light={tone === "light"} brief /></div>}
      {told && <Show scenes={scenes} at={told.at} playing={told.playing} still={pace !== "live"} go={(at) => { setForm(scenes[at].form); setTold({ ...told, at }); }} setPlaying={(playing) => setTold({ ...told, playing })} close={endShow} />}
      {table && <TableView core={core} source={table} close={() => setTable(null)} open={open} />}
      {tuning && (
        <section className="core-tune" aria-label="Tune the picture">
          {TUNES.map(([k, label, max]) => (
            <label key={k}><span>{label}</span><input type="range" min={0} max={max} step={0.05} value={tune[k]} onChange={(e) => setTune({ ...tune, [k]: Number(e.target.value) })} /><span className="core-val">{Math.round(tune[k] * 100)}%</span></label>
          ))}
          <span className="flex justify-between"><button type="button" className="core-tool" onClick={() => setTune(PLAIN)}>As it was</button><button type="button" className="core-tool" onClick={() => setTuning(false)}>Done</button></span>
        </section>
      )}

      <div className="core-deck">
        <div className="core-status">
          <span className="core-legend">
            {by === "family" ? (["track", "people", "money", "factory", ...(before && core.sets.some((s) => s.family === "before") ? ["before"] : [])] as Family[]).map((x) => <span key={x}><i style={{ background: FAMILY_COLOR[tone][x] }} />{FAMILY_LABEL[x]}</span>) : <span>Colours of the constructors</span>}
          </span>
          <span role="status" className="ml-auto truncate">{filming ? <span className="core-rec">Recording</span> : notice ? <span key={notice.id} className="text-fg">{notice.text}</span> : null}</span>
          {!filming && !notice && <span className="whitespace-nowrap">{now <= 1 ? <>up to {upTo} <button type="button" className="core-tool text-accent" onClick={() => { setPlaying(false); setNow(2); }}>{year == null ? "Today" : `All of ${year}`}</button></> : `${core.total.toLocaleString("en-GB")} records`}</span>}
          <span className="flex">
            <button type="button" className="core-tool" onClick={() => setBy(by === "family" ? "team" : "family")} title="Colour by record family or constructor (C)">{by === "family" ? "By family" : "By constructor"}</button>
            <button type="button" className="core-tool" aria-pressed={!turning} aria-label={turning ? "Hold the picture still" : "Let the picture move"} title={turning ? "Hold the picture still" : "Let the picture move"} onClick={() => setTurning(!turning)}>{turning ? <CirclePause className="size-3.5" /> : <CirclePlay className="size-3.5" />}</button>
            <button type="button" className="core-tool" aria-label="Bring the view back" title="Bring the view back" onClick={() => { const r = renderer.current; zoomed.current = false; if (r) { Object.assign(r.camera, { ...HOME[form], target: [...HOME[form].target], yaw: form === "wall" ? 0 : r.camera.yaw }); r.wake(); } }}><RotateCcw className="size-3.5" /></button>
            <button type="button" className="core-tool" aria-pressed={bare} aria-label={bare ? "Show the panels" : "Hide the panels"} title="Panels (H)" onClick={() => setBare(!bare)}>{bare ? <Eye className="size-3.5" /> : <EyeOff className="size-3.5" />}</button>
            <button type="button" className="core-tool max-sm:hidden" aria-expanded={tuning} aria-label="Tune the picture" title="Tune the picture" onClick={() => setTuning(!tuning)}><SlidersHorizontal className="size-3.5" /></button>
            <button type="button" className="core-tool" aria-label="Save as picture" title="Save as picture" onClick={shoot}><Camera className="size-3.5" /></button>
            <button type="button" className={clsx("core-tool max-sm:hidden", filming && "text-loss")} aria-pressed={filming} aria-label={filming ? "End the video and save it" : "Record a video"} title={filming ? "End the video and save it" : "Record a video"} onClick={shootFilm}><Video className="size-3.5" /></button>
            <button type="button" className="core-tool max-sm:hidden" aria-label="Full screen" title="Full screen (F)" onClick={full}><Maximize className="size-3.5" /></button>
          </span>
        </div>
        <div className="flex items-stretch gap-px">
          <button type="button" className="core-play" aria-label={playing ? "Stop the replay" : "Replay the career"} title="Replay (Space)" onClick={() => setPlaying(!playing)}>{playing ? <Pause className="size-4" /> : <Play className="size-4" />}</button>
          <Timeline core={core} now={now} span={year == null ? null : span} year={year} setYear={(y) => showYear(y === year ? null : y)} setNow={(t) => { setPlaying(false); setNow(t); if (span && (t < span[0] || t > span[1])) setYear(null); }} />
          <button type="button" className="core-play core-tell" title="The career as a guided show (S)" onClick={tell}><Clapperboard aria-hidden className="size-4" /><span className="max-sm:sr-only">Show</span></button>
        </div>
        <div className="flex items-stretch gap-px">
          <button type="button" className="core-play lg:hidden" aria-label="Index" aria-expanded={sheet === "index"} onClick={() => setSheet(sheet === "index" ? null : "index")}><ListTree className="size-4" /></button>
          <Console core={core} run={run} past={past} inputRef={input} />
          <button type="button" className="core-play core-pins" aria-label={`Board, ${pins.length} pinned`} title="Board (B)" aria-pressed={board} onClick={() => toggleView({ is: "board" })}><PinIcon className="size-4" />{pins.length > 0 && <b aria-hidden>{pins.length}</b>}</button>
          <button type="button" className="core-play" aria-label="Manual" title="Manual" aria-pressed={manual} onClick={() => toggleView({ is: "manual" })}><ScrollText className="size-4" /></button>
          <button type="button" className="core-play px-3 text-[11px] lg:hidden" aria-expanded={sheet === "file"} onClick={() => setSheet(sheet === "file" ? null : "file")}>File</button>
        </div>
      </div>
    </div>
  );
}
