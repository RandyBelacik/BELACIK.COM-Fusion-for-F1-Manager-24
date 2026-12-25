"use client";

import { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState, useSyncExternalStore, type CSSProperties } from "react";
import dynamic from "next/dynamic";
import { useRouter, useSearchParams } from "next/navigation";
import { AppWindow, ArrowLeft, BoxSelect, Camera, CirclePause, CirclePlay, Clapperboard, Eye, EyeOff, Maximize, Minus, PanelLeft, PanelRight, Pause, Pin as PinIcon, PinOff, Play, Plus, RotateCcw, Share2, ScrollText, Shuffle, SlidersHorizontal, SquareTerminal, Table2, Video, X } from "lucide-react";
import clsx from "clsx";
import { WaitRing } from "./wait";
import { rememberView } from "@/components/layout/season-in-view";
import { ask, type Answer } from "@/lib/core/ask";
import { about, type Note } from "@/lib/core/about";
import { askPin, MAX_PINS, nodePin, parsePins, recordPin, resolve, type Pin } from "@/lib/core/board";
import { STYLES, yearWindow, type Command } from "@/lib/core/commands";
import { championshipOn, ran, results, seasonOf, standings } from "@/lib/core/facts";
import { onDark, onLight } from "@/lib/color";
import { FAMILY_ORDER, FIELD_LINES, FORMATIONS, LINE_LIGHT, placeSpace, type FormationId } from "@/lib/core/layout";
import { findNode, fmtCell, isoDay, neighbours, nodeKey, ofKind, recordLine, recordsUnder, type Core, type RecordRef } from "@/lib/core/model";
import { comparable, keepPick, pickTitle, toggled, type Picked } from "@/lib/core/pick";
import { meant } from "@/lib/core/meant";
import { seasonsRun } from "@/lib/core/screens/base";
import { DESKS, readScreen, sameScreen, sayScreen, screenFor, screenOf, type Spec } from "@/lib/core/screens";
import { AXES, axis, PLAIN_AXES, readAxes, spaceSample, type Axes, type AxisId } from "@/lib/core/shapes";
import { signals, type Signal } from "@/lib/core/signals";
import { besideOf, depthOf, DETAILS, holdFocus, holdNames, mainThings, pointsOf, ROOM, stepAt, threadsOf, weightOf, type Detail } from "@/lib/core/near";
import { FollowButton, useFollowed } from "@/components/layout/follow";
import { whoOf, withFollowed } from "@/lib/follow";
import { captionOf, factsOf, recordLines, seasonAt, type Line } from "@/lib/core/captions";
import { sense, type Sense } from "@/lib/core/sense";
import { FILM, FILM_KEY, forceOf, gradeOf, lensOf, LIGHTS, parseFilm, takesOf } from "@/lib/core/film";
import { runAt, runOf, type Run } from "@/lib/core/run";
import { hasStory, listenTo, shapeStory, matchScene, readMatch, story, storyOf, type Match, type Scene } from "@/lib/core/story";
import { FAMILY_LABEL, KIND_LABEL, type Family } from "@/lib/core/types";
import { arrange, closeAll, closeWindow, cycle, fill, front, lowerAll, openWindow, raiseAll, reopen, shown, WAYS, type Rect } from "@/lib/core/windows";
import { BEFORE_KEY, parseBefore } from "@/lib/appearance";
import { chooseReal } from "@/lib/reference/load";
import { fmtDate } from "@/lib/format";
import { useStored } from "@/lib/use-stored";
import { BoardView } from "./board-view";
import { canRecord, film, inkOf, picture, save, type Caption, type Recording } from "./capture";
import { Console, Manual } from "./console";
import { ShapeGallery } from "./shape-gallery";
import type { Sitting } from "./share-studio";
import { allShapes, builtCore, loadCore, session, type Loaded } from "./load";
import { createRenderer, drawnWidth, FRONT, HOME, type Renderer, type Tuning } from "./gl";
import { Live } from "./live";
import { COLOR_BY, drawMarks, FAMILY_COLOR, guides, paint, PLACE_COLOR, raceAt, rivals, SECOND_COLOR, spaceGuide, tint, UNMARKED, yearColor, yearsOf, type ColorBy, type Guide, type Marked, type Memory, type Words } from "./marks";
import { PointMenu, type MenuAt } from "./menu";
import { AnswerFile, Dossier, IndexTree, RecordFile, SignalList, Timeline } from "./parts";
import { PickFile } from "./pick-view";
import { brush } from "./plot";
import { ScreenMenu } from "./screen-menu";
import { listen, TAKEN } from "./seek";
import { tonesOf } from "./arena";
import { FieldView } from "./field-view";
import { Arena, ArenaBar, sayRun, type Room } from "./arena-view";
import { entriesOf } from "@/lib/core/field";
import { ARRIVES, callOf, landsAt, noteOf } from "@/lib/core/score";
import { backAt, counted, createReel, drawRun, GROWS, headsAt, middleOf, QUICK, secondAt, secondsOf, shoot as aimAt, sinceEnd, stepsAt, TOLD, type RunNow } from "./reel";
import { FilmLook, Show } from "./show";
import { Terminal } from "./terminal";
import { thoughtsOf } from "@/lib/core/thoughts";
import { standsOf } from "@/lib/core/stands";
import { EVERY, onBeat } from "@/lib/heart";
import { onTilt, still } from "@/lib/tilt";
import { textScale } from "@/lib/text-scale";
import { DepthGauge } from "./depth-gauge";
import { ShapeBar } from "./shape-bar";
import { useThoughts } from "./use-thoughts";
import { useAwake } from "./use-awake";
import { useShell, useWindows } from "./use-shell";
import { useSound, useVolume } from "./use-sound";
import { copyText, WindowArea, WindowBar } from "./windows";

const ShareStudio = dynamic(() => import("./share-studio").then((m) => m.ShareStudio), { ssr: false });

type Start = { form: FormationId };
type Load = { step: number; done?: Loaded; failed?: string };
/** What the file panel can show. The views lie on a stack, and every one is a step in the history of the browser. */
type View = { is: "node"; i: number } | { is: "answer"; a: Answer; line: string } | { is: "record"; ref: RecordRef } | { is: "signal"; s: Signal } | { is: "set"; p: Picked } | { is: "manual" } | { is: "board" };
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
const viewKey = (v: View | undefined) => (!v ? "" : v.is === "node" ? `n${v.i}` : v.is === "answer" ? `a${v.line}` : v.is === "record" ? `r${v.ref.join()}` : v.is === "signal" ? `s${v.s.id}` : v.is === "set" ? v.p.id : v.is);
const STEPS = ["Reading the career", "Reading the fields of the save", "Placing every record"];

/** Fetches the career, builds the graph and starts the desk. The steps shown are the ones that run. */
export function CoreView({ career, view, start }: { career: number; /** For the links to the pages: the Core holds the whole career. */ view: string; start: Start }) {
  const [load, setLoad] = useState<Load>(() => { const done = builtCore(career); return done ? { step: 3, done } : { step: 0 }; });
  useEffect(() => {
    const stop = new AbortController();
    loadCore(career, stop.signal, (n) => setLoad((l) => (l.done ? l : { step: n })))
      .then((done) => setLoad((l) => (l.done === done ? l : { step: 3, done })))
      .catch((e: unknown) => {
        if (!stop.signal.aborted) setLoad((l) => (l.done ? l : { step: 0, failed: e instanceof Error ? e.message : "unknown" }));
      });
    return () => stop.abort();
  }, [career]);

  if (load.done) return <Desk key={load.done.stamp} {...load.done} view={view} start={start} />;
  return (
    <div className="core-stage grid place-items-center">
      {load.failed ? (
        <div role="alert" className="max-w-sm text-center">
          <h1 className="display text-xl">The Core did not start</h1>
          <p className="mt-2 text-[0.8125rem] text-fg-2">The career could not be loaded. Your data is unchanged.</p>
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
      <span className="mx-auto mb-5 block w-fit"><WaitRing size={132} /></span>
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
  o.observe(document.documentElement, { attributes: true, attributeFilter: ["data-look", "data-motion", "data-accent", "data-shine"] });
  const m = matchMedia("(prefers-reduced-motion: reduce)");
  m.addEventListener("change", cb);
  return () => {
    o.disconnect();
    m.removeEventListener("change", cb);
  };
};
const readLook = () => {
  const h = document.documentElement;
  return `${h.dataset.look === "light" ? "light" : "dark"} ${h.dataset.motion === "off" || matchMedia("(prefers-reduced-motion: reduce)").matches ? "still" : "live"} ${h.dataset.accent ?? ""} ${h.dataset.shine ?? ""}`;
};
const parseFlag = (raw: unknown, fallback: boolean) => (typeof raw === "boolean" ? raw : fallback);
const parseSeen = (raw: unknown, fallback: string[]) => (Array.isArray(raw) ? raw.filter((x): x is string => typeof x === "string").slice(0, 5000) : fallback);
const NONE: string[] = [];
const NO_PINS: Pin[] = [];
const PLAIN: Tuning = STYLES[0].tune;
const TUNES: [keyof Tuning, string, number][] = [["glow", "Glow", 2.5], ["size", "Points", 2], ["lines", "Lines", 2.5], ["turn", "Turning", 4], ["scan", "Screen", 1]];
const parseAxes = (raw: unknown, fallback: Axes): Axes => (Array.isArray(raw) && raw.length === 3 && raw.every((x) => typeof x === "string") ? (readAxes(raw as string[], fallback) ?? fallback) : fallback);
const parseBy = (raw: unknown, fallback: ColorBy): ColorBy => COLOR_BY.find((c) => c.id === raw)?.id ?? fallback;
const parseTune = (raw: unknown, fallback: Tuning): Tuning => {
  const v = raw as Partial<Tuning> | null;
  return v && typeof v === "object" ? (Object.fromEntries(TUNES.map(([k, , max]) => [k, typeof v[k] === "number" && v[k] >= 0 && v[k] <= max ? v[k] : fallback[k]])) as Tuning) : fallback;
};
/** Which panels stand open: by themselves, and beside windows, where room is short. */
type Side = { left: boolean; right: boolean; leftBy: boolean; rightBy: boolean };
const SIDES: Side = { left: false, right: true, leftBy: false, rightBy: false };
const parseSide = (raw: unknown, fallback: Side): Side => { const v = raw as Partial<Side> | null; return v && typeof v === "object" ? (Object.fromEntries(Object.keys(SIDES).map((k) => [k, typeof v[k as keyof Side] === "boolean" ? v[k as keyof Side] : fallback[k as keyof Side]])) as Side) : fallback; };
const parseDetail = (raw: unknown, fallback: Detail): Detail => DETAILS.find((x) => x.id === raw)?.id ?? fallback;
const parseTall = (raw: unknown, fallback: number) => (typeof raw === "number" && raw >= 16 && raw <= 78 ? raw : fallback);
const NO_NODES: number[] = [];
/** Where a name is pointed at, measured from the picture: the pointer, else the middle of what has the focus. */
const pointedAt = (picture: HTMLElement | null, mouse: { x: number; y: number } | null) => {
  const box = picture?.getBoundingClientRect();
  const el = mouse ? null : document.activeElement?.getBoundingClientRect();
  const at = mouse ?? (el ? { x: el.left + el.width / 2, y: el.top + el.height / 2 } : null);
  return box && at ? { x: at.x - box.left, y: at.y - box.top } : null;
};
const wideWindow = () => matchMedia("(width >= 64rem)").matches;
const onWide = (told: () => void) => { const m = matchMedia("(width >= 64rem)"); m.addEventListener("change", told); return () => m.removeEventListener("change", told); };

/** The same renderer for a window measured in larger units, so that words drawn for it come out larger. */
const enlarged = (r: NonNullable<Renderer>, k: number): NonNullable<Renderer> => {
  const small = (s: [number, number, number] | null): [number, number, number] | null => s && [s[0] / k, s[1] / k, s[2]];
  return { ...r, camera: r.camera, size: () => { const { width, height } = r.size(); return { width: width / k, height: height / k }; }, project: (i) => small(r.project(i)), projectAt: (x, y, z) => small(r.projectAt(x, y, z)) };
};
const FAMILY_AT = FAMILY_ORDER;
/** Longest film, in seconds. It is kept in the memory of the page until it ends. */
const LONGEST = 180;
const typing = (t: EventTarget | null) => t instanceof HTMLElement && (t.isContentEditable || (t.matches("input, textarea, select") && !t.matches("input[type=range], input[type=checkbox]")));

function Desk({ core, layout, archiveOwn, view: kept_, start }: Loaded & { view: string; start: Start }) {
  const [form, setForm] = useState<FormationId>(start.form);
  const [by, setBy] = useStored<ColorBy>("core:colour", "team", parseBy);
  const [axes, setAxes] = useStored<Axes>("core:axes", PLAIN_AXES, parseAxes);
  const [menu, setMenu] = useState<MenuAt | null>(null);
  /** The next drag draws a frame. */
  const [framing, setFraming] = useState(false);
  const router = useRouter();
  const [dropped, setOff] = useState<ReadonlySet<Family>>(new Set());
  /** The time before the career is shown or hidden for every page at once, so it is not a matter of this picture alone. */
  const [before, setBefore] = useStored(BEFORE_KEY, true, parseBefore);
  const off = useMemo<ReadonlySet<Family>>(() => (before ? dropped : new Set([...dropped, "before"])), [before, dropped]);
  const [views, setViews] = useState<View[]>(EMPTY);
  const [now, setNow] = useState(2);
  const [playing, setPlaying] = useState(false);
  const [bare, setBare] = useState(false);
  const [sheet, setSheet] = useState<"index" | "file" | null>(null);
  const [drawn, setDrawn] = useState(true);
  const [stored, setStored] = useStored<string[]>(`core:seen:${core.career.id}`, NONE, parseSeen);
  const [starred, setStarred] = useFollowed();
  const stars = useMemo(() => starred.flatMap((f) => { const i = ofKind(core, f.k).find((n) => core.nodes[n].n === f.n); return i == null ? [] : [i]; }), [starred, core]);
  const [turning, setTurning] = useStored("core:turning", true, parseFlag);
  const [keys, setKeys] = useStored("core:keys", true, parseFlag);
  const [pins, setPins] = useStored<Pin[]>(`core:board:${core.career.id}`, NO_PINS, parsePins);
  const [tune, setTune] = useStored("core:tune", PLAIN, parseTune);
  const [tuning, setTuning] = useState(false);
  const [gallery, setGallery] = useState(false);
  /** How much is written from close up. */
  const [detail, setDetail] = useStored<Detail>("core:detail", "calm", parseDetail);
  const detailRef = useRef(detail);
  /** Only this year is drawn. */
  const [year, setYear] = useState<number | null>(null);
  /** Or any other part of the career, as moments of the time axis. */
  const [range, setRange] = useState<[number, number] | null>(null);
  /** Only what is chosen is drawn. */
  const [alone, setAlone] = useState(false);
  const [told, setTold] = useState<{ at: number; playing: boolean; /** One driver or constructor; the whole career without it. */ of?: number; /** Only this duel. */ match?: Match; /** The shapes instead of the career. */ shapes?: boolean; /** The races of `of` one by one, to be listened to. */ listen?: boolean; /** The shapes one after the other without an end, each in a light of its own, for a screen nobody works at. */ ambient?: boolean } | null>(null);
  /** How the picture is lit and filmed. */
  const [style, setStyle] = useStored(FILM_KEY, FILM, parseFilm);
  const [filming, setFilming] = useState(false);
  /** The Core sits for a picture that is shared. */
  const [sharing, setSharing] = useState<Sitting | null>(null);
  const sitting = useRef<((gl: HTMLCanvasElement) => void) | null>(null);
  /** What stands out about the thing in view, lit on its own. It belongs to one view. */
  const [lit, setLit] = useState<{ of: string; n: Note } | null>(null);
  const [notice, setNotice] = useState<{ text: string; id: number } | null>(null);
  /** Counts restored graphics contexts: a browser takes them from tabs in the background. */
  const [life, setLife] = useState(0);
  const wm = useWindows(core);
  const [side, setSide] = useStored("core:side", SIDES, parseSide);
  const [tab, setTab] = useState<"screens" | "things">("screens");
  const [tall, setTall] = useStored("core:terminal", 38, parseTall);
  /** The part of the stage the windows take, and whether the front one lights the Core. */
  const [cover, setCover] = useState<{ x: number; y: number; w: number; h: number }[]>([]);
  const [lamp, setLamp] = useState(true);
  /** What the line that is being typed points at, and the place it is typed in. */
  const [typed, setHint] = useState<(Sense & { from: { x: number; y: number; flat: boolean } | null }) | null>(null);
  const [buried, setBuried] = useState(false);
  const seen = useMemo(() => new Set(stored), [stored]);
  const look = useSyncExternalStore(watchLook, readLook, () => "dark live ");
  const [tone, pace] = look.split(" ") as ["dark" | "light", string];
  /** Constructors of the season in view, the best first: the key to the colours. */
  const cars = useMemo(() => standings(core, seasonsRun(core).at(-1) ?? -1, "team").map((r) => r.key), [core]);

  const top = views.at(-1);
  const answer = top?.is === "answer" ? top : null;
  const record = top?.is === "record" ? top.ref : null;
  const signal = top?.is === "signal" ? top.s : null;
  const picked = top?.is === "set" ? top.p : null;
  const manual = top?.is === "manual";
  const board = top?.is === "board";
  const noted = lit && lit.of === viewKey(top) ? lit.n : null;
  const showing = !!told;
  const toldOf = told?.of;
  const match = told?.match;
  const ofShapes = !!told?.shapes;
  const listens = !!told?.listen;
  const scenes = useMemo(() => (!showing ? [] : ofShapes ? shapeStory() : listens && toldOf != null ? [listenTo(core, toldOf)].filter((s) => s != null) : match ? [matchScene(core, match)].filter((s) => s != null) : (toldOf == null ? story(core) : storyOf(core, toldOf)).filter((s) => before || !s.past)), [core, showing, ofShapes, listens, toldOf, match, before]);
  const scene: Scene | null = told ? (scenes[told.at] ?? null) : null;
  const wideOpen = bare || !!told;
  const many = shown(wm.state).length > 0 && !wideOpen;
  const beside = useSyncExternalStore(onWide, wideWindow, () => true);
  const leftOn = !wideOpen && (many ? side.leftBy : side.left);
  const rightOn = !wideOpen && (views.length > 0 || (many ? side.rightBy : side.right));
  const span = useMemo(() => scene?.span ?? range ?? (year == null ? null : yearWindow(core, year)), [core, scene, year, range]);
  /** What is drawn of the career, in words. Null: all of it. */
  const part = year != null ? String(year) : range ? range.map((t) => fmtDate(isoDay(Math.round(core.span[0] + t * (core.span[1] - core.span[0]))))).join(" to ") : null;
  /** The day at which the picture stands, or null when it shows everything. */
  const today = now <= 1 || span ? core.span[0] + Math.min(now, span?.[1] ?? 1) * (core.span[1] - core.span[0]) : null;
  const selected = top?.is === "node" ? top.i : -1;
  const pinKey = selected >= 0 ? nodePin(core, selected) : answer ? askPin(answer.line) : record ? recordPin(core, record) : null;
  const pinned = !!pinKey && pins.some((p) => p.key === pinKey);
  /** The records behind what is open. */
  const refs: readonly RecordRef[] = useMemo(() => noted?.refs ?? (record ? [record] : answer ? answer.a.refs : signal ? signal.refs : picked ? picked.refs : selected >= 0 ? recordsUnder(core, selected) : []), [core, noted, record, answer, signal, picked, selected]);
  const title = noted?.title ?? (record ? core.sets[record[0]].label : answer ? answer.a.title : signal ? signal.title : picked ? pickTitle(picked) : selected >= 0 ? core.nodes[selected].n : "");
  const found = useMemo(() => signals(core), [core]);
  const things = useMemo(() => core.nodes.filter((n) => n.k !== "table").length, [core]);
  const opened = useMemo(() => core.nodes.reduce((n, x) => n + (x.k !== "table" && seen.has(nodeKey(x)) ? 1 : 0), 0), [core, seen]);

  const pinNodes = useMemo(() => (board ? resolve(core, pins).flatMap((p) => (p.is === "node" ? [p.i] : [])) : []), [board, core, pins]);
  /** The replay moves every frame; what is written about it changes by the day. */
  const raceDay = today == null ? null : Math.floor(today);
  const days = useMemo(() => [...new Set(results(core).map((r) => r.day))].sort((a, b) => a - b), [core]);
  /** The windows change with the races only. */
  const until = raceDay == null ? Infinity : (days.findLast((d) => d <= raceDay) ?? 0);
  const inFront = many && lamp && !views.length ? front(wm.state) : null;
  const muse = useCallback((shown: ReadonlySet<string>) => {
    const at = new Map(core.nodes.map((n, i) => [nodeKey(n), i]));
    return thoughtsOf(core, stars, [...stored].reverse().flatMap((k) => at.get(k) ?? []), shown);
  }, [core, stars, stored]);
  // Nothing is open, nothing runs and nobody touches it: the Core goes through what it has found.
  const { thought, idle } = useThoughts(turning && pace === "live" && !typed && !views.length && !inFront && !told && !playing && !menu && !framing && !gallery && !tuning && !sharing && !board && !alone && part == null && today == null && !dropped.size, muse);
  const hint = useMemo(() => typed ?? (thought && { key: `thought ${thought.id}`, nodes: thought.nodes, best: thought.nodes[0] ?? -1, refs: thought.refs, says: thought.text, from: null }), [typed, thought]);
  const shining = useMemo(() => (inFront ? screenOf(core, inFront.spec, until) : null), [core, inFront, until]);
  /** Two that were asked for in one line, through the races the answer counted. */
  const asked = useMemo(() => {
    if (answer?.a.kind !== "versus") return null;
    const [a, b] = answer.a.nodes;
    const kind = core.nodes[a].k;
    if (kind !== "driver" && kind !== "team") return null;
    const counts = new Set(answer.a.refs.map((r) => r.join()));
    return runOf(core, kind, [a, b], results(core).filter((r) => counts.has(r.ref.join())));
  }, [core, answer]);
  /** Whom a scene is about, with their colours. */
  const whose = useMemo(() => {
    if (!scene || scene.duel) return [];
    const lit = new Set(scene.refs.map((r) => r.join()));
    /** The constructor of a driver at that time, or the last one. */
    const teamOf = (i: number) => (core.nodes[i].k === "team" ? i : (results(core).findLast((r) => r.driverId === i && lit.has(r.ref.join())) ?? results(core).findLast((r) => r.driverId === i))?.teamId ?? i);
    return scene.nodes.filter((i) => core.nodes[i].k === "driver" || core.nodes[i].k === "team").slice(0, 2).map((i) => ({ name: core.nodes[i].n, color: (tone === "light" ? onLight : onDark)(core.nodes[teamOf(i)].c) }));
  }, [core, scene, tone]);
  /** The two that race each other now: those of the scene, of the window in front, or of the answer. */
  const duel = scene ? (scene.duel?.run ?? null) : hint ? null : (shining?.run ?? asked);
  const tones = useMemo(() => (duel ? tonesOf(core, duel) : null), [core, duel]);
  const tonesNow = useRef(tones);
  useEffect(() => { tonesNow.current = tones; }, [tones]);

  const stage = useRef<HTMLDivElement>(null);
  const canvas = useRef<HTMLCanvasElement>(null);
  const marks = useRef<HTMLCanvasElement>(null);
  const renderer = useRef<Renderer>(null);
  const input = useRef<HTMLInputElement>(null);
  const marked = useRef<Marked>({ ...UNMARKED, old: true });
  const formRef = useRef(form);
  const frameOn = useRef(framing);
  const boxed = useRef<HTMLDivElement>(null);
  const spaceRef = useRef<Guide | null>(null);
  /** The axes the space was placed for last. */
  const placedFor = useRef<Axes | null>(null);
  /** What was lit last, and what the camera last went to. */
  const litNow = useRef("");
  const stood = useRef("");
  const recording = useRef<Recording | null>(null);
  /** What the show, or a duel in front, has come to, moment by moment. */
  const [reel] = useState(createReel);
  const runNow = useRef<RunNow | null>(null);
  /** Lights what the scene is about, once the camera has arrived. */
  const opens = useRef<(() => void) | null>(null);
  /** The arena over the Core, the place on the stage that nothing else takes, and whether the two are watched in the Core itself instead. */
  const arena = useRef<HTMLCanvasElement>(null);
  const room = useRef<Room | null>(null);
  const [inCore, setInCore] = useState(false);
  /** A duel in front stands still, because it was stopped, is over, or a race of it was chosen. */
  const [stopped, setStopped] = useState<Run | null>(null);
  const held = !!duel && stopped === duel;
  /** The records of a scene, each with its second: the lights, the tones and the figure go by the same list. */
  const comesOn = useMemo(() => (scene && !scene.duel && scene.id !== "start" ? entriesOf(core, scene) : []), [core, scene]);
  const { on: heard, set: setHeard, sound, touch } = useSound({ core, reel, scene, sceneAt: told?.at ?? -1, run: duel, beat: scene ? undefined : QUICK, playing: told ? told.playing : !held, replay: playing && until !== Infinity ? until : null, shape: FORMATIONS.findIndex((x) => x.id === form) });
  /** While the sound is on, a result that is pointed at is heard. */
  const touched = useRef<(i: number) => void>(() => {});
  useEffect(() => { touched.current = (i) => { const n = !told && i >= layout.nodeCount ? noteOf(core, [layout.set[i], layout.row[i]]) : null; if (n) touch(n); }; }, [core, layout, told, touch]);
  // Whoever is chosen is heard: the last races as tones.
  useEffect(() => { if (heard && !told && !duel && selected >= 0) sound.current?.call(callOf(core, selected)); }, [heard, told, duel, selected, core, sound]);
  /** The distances of the camera are heard as well, when a hand moves it. */
  const deep = useRef(0);
  const near_ = useRef<(close: number) => void>(() => {});
  useEffect(() => { near_.current = (close) => { const step = depthOf(close, deep.current); if (step !== deep.current && !told) sound.current?.depth(step, step > deep.current); deep.current = step; if (!told && !duel) sound.current?.open(Math.log(Math.max(1, close)) / 4); }; }, [told, duel, sound]);
  useAwake(!!told?.playing);
  /** Left to itself, every shape has a light of its own. */
  const seenIn = useMemo(() => (told?.ambient ? { ...style, light: LIGHTS[told.at % LIGHTS.length].id } : style), [style, told?.ambient, told?.at]);
  const inArena = !!duel && !inCore && !sharing && (!!scene || !buried);
  /** All constructors of a season have a picture of their own as well. */
  const field = sharing ? undefined : scene?.field;
  /** Taking the Core by hand while two race over it brings the Core back. */
  const grab = useRef<(() => void) | null>(null);
  useEffect(() => { grab.current = inArena && !scene ? () => setInCore(true) : null; }, [inArena, scene]);
  /** Whether the show runs on, and whether the camera was taken by hand in this scene. */
  const film_ = useRef({ on: false, playing: true, hand: false, takes: 1, force: 1 });
  /** Draws names and lines without regard to the panels, for a saved picture. */
  const clean = useRef<(ctx: CanvasRenderingContext2D) => void>(() => {});
  const caption = useRef<Caption>({ head: "", title: "", foot: "" });
  /** The user came closer or stepped back: the camera then keeps their distance. */
  const zoomed = useRef(false);
  const gauge = useRef<((close: number) => void) | null>(null);
  /** The chosen thing was clicked in the picture itself: the camera then has no need to look for it. */
  const clicked = useRef(false);
  /** How far in the camera is and what it sees, written without drawing the page again. */
  const depth = useRef<HTMLOutputElement>(null);
  const sees = useRef<HTMLSpanElement>(null);
  const felt = useRef<HTMLSpanElement>(null);
  useEffect(() => onTilt((t) => renderer.current?.tilt(t[0] * 0.2, t[1] * 0.12)), []);
  useEffect(() => onBeat((b) => {
    const race = ran(core)[b.race];
    if (!race || ran(core).length !== b.of) return;
    renderer.current?.beat(race.raceId);
    const el = felt.current;
    if (!el) return;
    el.textContent = `${core.nodes[race.raceId].n}, won by ${core.nodes[race.driverId].n}`;
    el.animate([{ opacity: 0.35 }, { opacity: 1, offset: 0.12 }, { opacity: 0.55 }], { duration: EVERY, easing: "ease-out" });
  }), [core]);
  /** The thing in focus from close up, as a button. */
  const nearest = useRef<HTMLButtonElement>(null);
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
    put("open", null);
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

  const { set: setWindows } = wm;
  /** Opens a window over the Core. */
  const openScreen = useCallback((spec: Spec, again?: boolean) => {
    setWindows((d) => openWindow(d, spec, again));
    setLamp(true);
    setBare(false);
    setTold(null);
    if (!wideWindow()) setSheet(null);
  }, [setWindows]);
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
    setLamp(false);
    if (views.length) go(EMPTY, "push");
    else setSheet(null);
  }, [views, go]);
  const home = useCallback(() => {
    const r = renderer.current;
    zoomed.current = false;
    if (!r) return;
    const at = HOME[formRef.current];
    const round = Math.round((r.camera.yaw - at.yaw) / (2 * Math.PI)) * 2 * Math.PI;
    Object.assign(r.camera, { ...at, target: [...at.target], yaw: FRONT.has(formRef.current) ? at.yaw + round : r.camera.yaw });
    r.wake();
  }, []);
  /** Lets go of everything: what is chosen, the year, the hidden kinds, the replay. */
  const release = useCallback(() => {
    // Nothing left to let go of: the camera goes back to where it began.
    if (!views.length) home();
    setPlaying(false);
    setNow(2);
    setYear(null);
    setRange(null);
    setOff((s) => (s.size ? new Set() : s));
    setTuning(false);
    free();
  }, [free, home, views]);
  const showYear = useCallback((y: number | null) => {
    setPlaying(false);
    setNow(2);
    setYear(y);
    setRange(null);
  }, []);
  const showRange = useCallback((r: [number, number]) => {
    setPlaying(false);
    setNow(2);
    setYear(null);
    setRange(r);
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
  /** The records behind what is open, as a window. */
  const tabulate = useCallback(() => {
    if (!refs.length) return say("Open something that holds records to see them as a table.");
    const q = noted && selected >= 0 ? `note:${nodeKey(core.nodes[selected])}/${noted.id}` : record ? core.sets[record[0]].id : answer ? answer.line : signal ? `find:${signal.id}` : picked ? picked.id : `node:${nodeKey(core.nodes[selected])}`;
    openScreen({ id: "records", q });
  }, [core, refs, noted, record, answer, signal, picked, selected, openScreen, say]);
  /** What is open, as the window that says most about it. */
  const frame = useCallback(() => {
    const own = (noted ?? signal)?.line;
    const spec = own ? readScreen(core, own) : null;
    if (spec) openScreen(spec);
    else if (own) openScreen({ id: "answer", q: own });
    else if (selected >= 0) openScreen(screenFor(core, selected));
    else if (answer && answer.a.kind !== "miss") openScreen({ id: "answer", q: answer.line });
    else if (picked && comparable(core, picked.nodes).length > 1) openScreen({ id: "compare", keys: comparable(core, picked.nodes).slice(0, 4).map((n) => nodeKey(core.nodes[n])), ...(core.nodes[comparable(core, picked.nodes)[0]].k === "team" ? { opt: { of: "teams" } } : {}) });
    else if (picked) tabulate();
  }, [core, selected, noted, signal, answer, picked, openScreen, tabulate]);
  /** A selection takes the place of the one before, so that adding a point is not a step in the history. */
  const choose = useCallback((p: Picked | null) => {
    const under = views.at(-1)?.is === "set" ? views.slice(0, -1) : views;
    if (!p) return views.at(-1)?.is === "set" ? go(under, "replace") : undefined;
    go([...under, { is: "set", p }], views.at(-1)?.is === "set" ? "replace" : "push");
  }, [views, go]);
  const openNear = () => { const i = marked.current.focus; if (i >= 0 && selected !== i) { clicked.current = true; openAny(i); } };
  const closer = useCallback((f: number) => {
    zoomed.current = true;
    renderer.current?.zoom(f);
  }, []);
  const endShow = useCallback(() => {
    setTold(null);
    // The address asks for the show no more, so that the same link opens it again.
    const q = new URLSearchParams(window.location.search);
    if (["show", "duel", "in"].filter((k) => q.has(k) && (q.delete(k), true)).length) {
      window.history.replaceState(window.history.state, "", q.size ? `/core?${q}` : "/core");
      desk.here.search = window.location.search;
    }
    // The deck is hidden during the show; the focus goes back to the button that began it.
    setTimeout(() => stage.current?.querySelector<HTMLElement>(".core-tell")?.focus({ preventScroll: true }), 60);
  }, []);
  const tell = useCallback((of?: number, match?: Match, shapes = false, ambient = false, listen = false) => {
    setPlaying(false);
    setNow(2);
    setYear(null);
    setRange(null);
    setAlone(false);
    setLit(null);
    setTuning(false);
    setSheet(null);
    setOff((s) => (s.size ? new Set() : s));
    setForm((listen && of != null ? listenTo(core, of) : match ? matchScene(core, match) : shapes ? shapeStory()[0] : of == null ? story(core)[0] : storyOf(core, of)[0])?.form ?? "reactor");
    setTold({ at: 0, playing: true, of, match, shapes, ambient, listen });
  }, [core]);
  const [, setVolume] = useVolume();
  const build = useCallback(() => {
    setNow(2);
    setPlaying(false);
    renderer.current?.grow(7, 1, true);
  }, []);
  const fileName = `${core.career.name}-${form}`.toLowerCase().normalize("NFD").replace(/[^a-z0-9]+/g, "-");
  /** The arena as a layer over the Core, for a picture or a video of both. */
  const over = useCallback(() => (stage.current && "arena" in stage.current.dataset && arena.current ? { canvas: arena.current, paper: document.documentElement.dataset.look === "light" } : undefined), []);
  const shoot = useCallback(() => {
    const r = renderer.current;
    if (!r) return say("Without WebGL there is no picture to save.");
    const ink = inkOf(stage.current!);
    picture(r, caption.current, ink, (ctx) => clean.current(ctx), over()).then((b) => {
      if (!b) return say("The browser could not write the picture.");
      save(b, `fusion-${fileName}.png`);
      say("Picture saved.");
    });
  }, [say, fileName, over]);
  const shootFilm = useCallback(() => {
    if (recording.current) return recording.current.stop();
    const r = renderer.current;
    const made = r && canRecord() ? film(r.size(), inkOf(stage.current!), sound.current?.track() ?? null, (b, end) => {
      recording.current = null;
      setFilming(false);
      save(b, `fusion-${fileName}.${end}`);
      say("Video saved.");
    }) : null;
    if (!made) return say("This browser cannot record the picture.");
    recording.current = made;
    setFilming(true);
    r!.wake();
  }, [say, fileName, sound]);
  const share = useCallback((of = -1) => {
    if (!renderer.current) return say("Without WebGL there is no picture to share.");
    if (!results(core).some((x) => x.session === "race")) return say("There is a card to share after the first race.");
    setPlaying(false);
    setNow(2);
    setYear(null);
    setRange(null);
    setLit(null);
    setTold(null);
    setSharing({ node: of, theirs: false });
  }, [core, say]);
  const sit = useCallback((take: ((gl: HTMLCanvasElement) => void) | null) => { sitting.current = take; }, []);
  const endShare = useCallback(() => {
    setSharing(null);
    // Everything looks for its place again, as after a change of shape.
    stood.current = "";
    zoomed.current = false;
    const q = new URLSearchParams(window.location.search);
    if (!q.has("share")) return;
    q.delete("share");
    window.history.replaceState(window.history.state, "", q.size ? `/core?${q}` : "/core");
    desk.here.search = window.location.search;
  }, []);
  const full = useCallback(() => {
    if (document.fullscreenElement) void document.exitFullscreen();
    else stage.current?.requestFullscreen?.().catch(() => say("The browser refused full screen."));
  }, [say]);
  const toggleView = useCallback((v: View) => (viewKey(v) === viewKey(top) ? back() : go([...views, v], "push")), [top, back, go, views]);
  const hearOut = useCallback((of: number) => { setHeard(true); tell(of, undefined, false, false, true); }, [setHeard, tell]);
  const act = useCallback((c: Command) => {
    if (c.do === "form") setForm(c.form);
    else if (c.do === "year") {
      showYear(c.year);
    } else if (c.do === "range") {
      showRange(c.range);
    } else if (c.do === "family" && c.family === "before") setBefore(c.on);
    else if (c.do === "real") chooseReal(c.on);
    else if (c.do === "family") setOff((s) => { const n = new Set(s); if (c.on) n.delete(c.family); else n.add(c.family); return n; });
    else if (c.do === "colour") setBy(c.by);
    else if (c.do === "axes") { setAxes((readAxes(c.words, axes) ?? axes)); setForm("space"); }
    else if (c.do === "style") setTune(STYLES.find((x) => x.id === c.style)!.tune);
    else if (c.do === "manual" || c.do === "board") go([...views, { is: c.do }], "push");
    else if (c.do === "show") tell(c.of);
    else if (c.do === "reelshapes") tell(undefined, undefined, true);
    else if (c.do === "ambient") tell(undefined, undefined, true, true);
    else if (c.do === "sound") setHeard(c.on);
    else if (c.do === "volume") { setVolume(c.to); if (c.to > 0) setHeard(true); }
    else if (c.do === "listen") hearOut(c.of);
    else if (c.do === "follow") { setStarred(withFollowed(starred, whoOf(core, c.of), c.on)); say(c.on ? `You follow ${core.nodes[c.of].n}.` : `${core.nodes[c.of].n} is no longer followed.`); }
    else if (c.do === "film") setStyle({ ...style, [c.part]: c.id });
    else if (c.do === "duel") tell(undefined, c.match);
    else ({ clear: release, drift, replay: () => setPlaying(true), grow: build, pin: pinThis, table: tabulate, picture: shoot, record: shootFilm, share: () => share(selected), alone: () => setAlone((x) => !x), full, tune: () => setTuning(true), shapes: () => setGallery(true), frame: () => setFraming(true) })[c.do]();
  }, [release, drift, build, tell, hearOut, setVolume, pinThis, tabulate, shoot, shootFilm, share, selected, full, go, views, showYear, showRange, setBefore, axes, setAxes, setBy, setTune, style, setStyle, setHeard, starred, setStarred, core, say]);
  const shell = useShell({
    core, desk: wm, until, act, openScreen, openNode: open, say,
    showAnswer: (a, line) => {
      if (a.refs.some(([s]) => core.sets[s].family === "archive")) setForm("archive");
      const v: View = { is: "answer", a, line };
      if (viewKey(v) === viewKey(top)) setSheet("file");
      else go([...views, v], "push");
    },
    pin: ({ node, line }) => { const k = node != null ? nodePin(core, node) : line ? askPin(line) : null; if (k && !pins.some((p) => p.key === k)) { pin(k, ""); say("Pinned to the board."); } },
    isolate: () => setAlone(true),
    menu: () => showMenu(true),
    link: () => { const l = shown(wm.state).map((w) => sayScreen(core, w.spec)); if (l.length) copyText(`${location.origin}/core?open=${encodeURIComponent(l.join(";"))}`, say, "Link copied. It opens these windows in this career."); else say("No window is open."); },
  });
  const showMenu = (on: boolean) => {
    if (!wideWindow()) { setTab("screens"); setSheet(on ? "index" : null); return; }
    setBare(false);
    setTab("screens");
    setSide({ ...side, [many ? "leftBy" : "left"]: on });
    if (on) setTimeout(() => stage.current?.querySelector<HTMLElement>(".core-screens .core-find")?.focus());
  };
  const covers = useCallback(({ box, list }: { box: DOMRect; list: Rect[] }) => setCover(list.map((r) => ({ x: box.left + r.x * box.width, y: box.top + r.y * box.height, w: r.w * box.width, h: r.h * box.height }))), []);
  const showLeft = () => (wideWindow() ? setSide({ ...side, [many ? "leftBy" : "left"]: !leftOn }) : setSheet(sheet === "index" ? null : "index"));
  const showRight = () => {
    if (!wideWindow()) return setSheet(sheet === "file" ? null : "file");
    if (rightOn && views.length) free();
    setSide({ ...side, [many ? "rightBy" : "right"]: !rightOn });
  };
  const lively = useRef(false);
  const seeking = useRef(false);
  useEffect(() => { lively.current = pace === "live"; seeking.current = !!hint; }, [pace, hint]);
  /** The pointer, or nothing while the keyboard is in use. */
  const mouse = useRef<{ x: number; y: number } | null>(null);
  useEffect(() => {
    const move = (e: PointerEvent) => { mouse.current = { x: e.clientX, y: e.clientY }; };
    const key = () => { mouse.current = null; };
    window.addEventListener("pointermove", move, { passive: true, capture: true });
    window.addEventListener("keydown", key, true);
    return () => { window.removeEventListener("pointermove", move, true); window.removeEventListener("keydown", key, true); };
  }, []);
  const point = useCallback((i: number | null) => {
    marked.current.hovered = i ?? -1;
    // A line runs from the name to its point, so that the eye finds it.
    const from = i != null && i >= 0 && lively.current && !seeking.current ? pointedAt(canvas.current, mouse.current) : null;
    if (!seeking.current) marked.current.beam = from && { ...from, flat: true, quiet: true, to: i!, since: performance.now() };
    renderer.current?.hover(i ?? -1);
    brush(i);
    renderer.current?.wake();
  }, []);
  // What the windows and the lists call stays the same function, so that opening a file does not draw every window again.
  const latest = useRef({ open, openRecord, run: shell.run });
  useLayoutEffect(() => { latest.current = { open, openRecord, run: shell.run }; });
  const run = useCallback((line: string) => latest.current.run(line), []);
  const openAny = useCallback((i: number) => latest.current.open(i), []);
  const recordAny = useCallback((ref: RecordRef) => latest.current.openRecord(ref), []);
  const toggle = useCallback((f: Family) => (f === "before" ? setBefore(!before) : setOff((s) => { const n = new Set(s); if (!n.delete(f)) n.add(f); return n; })), [before, setBefore]);

  // A name or a question that is being typed, here or in the search of the site, shows where it leads.
  useEffect(() => {
    let t: ReturnType<typeof setTimeout> | undefined;
    const stop = listen({
      career: core.career.id, opens: true,
      hear: (line, from) => {
        clearTimeout(t);
        if (!line?.trim()) return setHint(null);
        t = setTimeout(() => {
          const s = sense(core, line);
          const b = stage.current?.getBoundingClientRect();
          // The console lies below the picture, the search of the site to its right.
          const low = b && from && from.top - b.top > b.height / 2;
          setHint(s && { ...s, from: b && from ? (low ? { x: from.left + 24 - b.left, y: from.top - b.top, flat: false } : { x: from.left - b.left, y: from.top + from.height / 2 - b.top, flat: true }) : null });
        }, 110);
      },
    });
    return () => {
      clearTimeout(t);
      stop();
    };
  }, [core]);

  useEffect(() => rememberView(kept_), [kept_]);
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
    const asked = q.get("ask")?.slice(0, 200).trim();
    // A link is read as the console reads a line: a window first, everyday words last.
    const means = !asked ? null : readScreen(core, asked) ? asked : ask(core, asked, true).kind === "miss" ? meant(core, asked) : null;
    const line = means ? undefined : asked;
    const node = findNode(core, q.get("node"));
    const hit = q.get("find") ? signals(core).find((s) => s.id === q.get("find")) : undefined;
    // A link can name windows: they open over the Core, beside those that are open already.
    const specs = `${q.get("open") ?? ""};${means ?? ""}`.slice(0, 1500).split(";").flatMap((l) => DESKS.find((d) => d.id === l.trim())?.lines ?? [l]).flatMap((l) => (l.trim() ? (readScreen(core, l.trim()) ?? []) : [])).filter((x) => screenOf(core, x)).slice(0, 8);
    if (specs.length) {
      // Two tabs of one screen in the same link are two windows.
      setWindows((d) => specs.reduce((a, x, i) => openWindow(a, x, specs.slice(0, i).some((y) => sameScreen(x, y) && x.view !== y.view) && !a.list.some((w) => sameScreen(w.spec, x) && w.spec.view === x.view)), d));
      setTold(null);
      setBare(false);
    }
    const v: View | null = hit ? { is: "signal", s: hit } : line ? read(line) : node >= 0 ? { is: "node", i: node } : null;
    const shape = FORMATIONS.find((x) => x.id === q.get("form"))?.id;
    const wants = shape ?? (v?.is === "node" && core.nodes[v.i].k === "table" ? "archive" : null);
    // Another season changes the links to the pages and leaves the desk as it is.
    const subject = (search: string) => { const x = new URLSearchParams(search); return `${x.get("node")} ${x.get("ask")} ${x.get("find")} ${x.get("show")} ${x.get("duel")} ${x.get("in")}`; };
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
    const whose = findNode(core, q.get("show"));
    if (whose >= 0 && hasStory(core, whose) && !kept) tell(whose);
    if (["career", "shapes"].includes(q.get("show") ?? "") && !kept) tell(undefined, undefined, q.get("show") === "shapes");
    // The picture itself is there a moment later than the page.
    if (q.has("share")) setTimeout(() => share(findNode(core, q.get("share"))), 60);
    const match = readMatch(core, q.get("duel"), q.get("in"));
    if (match && matchScene(core, match) && !kept) tell(undefined, match);
    // A link adds to what is open.
    go(same ? open : v ? (old ? [v] : [...open, v]) : EMPTY, "replace");
  }, [core, read, markSeen, go, setWindows, tell, share]);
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

  // A line that was typed on another page and needs the picture.
  useEffect(() => {
    let line: string | null = null;
    try { line = sessionStorage.getItem(TAKEN); sessionStorage.removeItem(TAKEN); } catch { /* without storage there is nothing to take */ }
    if (!line) return;
    const t = setTimeout(() => latest.current.run(line), 60);
    return () => clearTimeout(t);
  }, []);

  // A row that opens a file disappears with its list. The focus then goes to the title of the file, not to the page.
  const inView = viewKey(top);
  const lastShown = useRef(inView);
  useEffect(() => {
    if (lastShown.current === inView) return;
    lastShown.current = inView;
    const title = stage.current?.querySelector<HTMLElement>(".core-side.is-right .core-title");
    if (!title || (document.activeElement && document.activeElement !== document.body)) return;
    title.tabIndex = -1;
    title.focus({ preventScroll: true });
  }, [inView]);

  // ---------------------------------------------------------------------------------------------- picture
  const shapes = useMemo(() => guides(core, layout), [core, layout]);
  /** The season in view: names in the picture say what was true in it. Undefined: the newest; -1: no single one. */
  const inSeason = scene ? (scene.season ?? -1) : signal ? seasonAt(core, signal.refs) : noted ? seasonAt(core, noted.refs) : selected >= 0 && core.nodes[selected].k === "season" ? selected : selected >= 0 && core.nodes[selected].k === "race" ? seasonOf(core, selected) : year != null ? ofKind(core, "season").find((s) => core.nodes[s].a?.[0] === String(year)) : undefined;
  const seasonNow = useRef(inSeason);
  const words = useMemo((): Words => {
    const rowOf = (i: number) => [core.sets[layout.set[i]], core.sets[layout.set[i]].rows[layout.row[i]]] as const;
    // The picture asks for the same few words many times a second.
    const kept = <T,>(make: (i: number) => T) => { const at = new Map<number, T>(); return (i: number) => { if (!at.has(i)) at.set(i, make(i)); return at.get(i)!; }; };
    const names = (i: number) => { const [s, row] = rowOf(i); return s.links.flatMap((k, c) => ((row[c] as number) >= 0 && k !== "team" ? [core.nodes[row[c] as number].n] : [])).slice(0, 2).join(", ") || core.nodes[row[s.links.indexOf("team")] as number]?.n || s.label; };
    const lines = new Map<string, string>();
    const line = (i: number, season?: number) => { const k = `${i} ${season}`; if (!lines.has(k)) lines.set(k, captionOf(core, i, season)); return lines.get(k)!; };
    const record = kept((i): [string, string] => { const [s, row] = rowOf(i); return [names(i), `${s.label} · ${recordLine(s, row, 2)}`.slice(0, 64)]; });
    const told = new Map<number, [string, string]>();
    const said = (k: number, make: () => [string, string]) => { if (!told.has(k)) told.set(k, make()); return told.get(k)!; };
    return {
      last: kept((i) => {
        const n = i < layout.nodeCount ? core.nodes[i].k : null;
        if (n !== "driver" && n !== "team") return null;
        const own = results(core).filter((r) => r.session === "race" && (n === "driver" ? r.driverId : r.teamId) === i);
        const races = [...Map.groupBy(own, (r) => r.raceId).values()].slice(-16);
        return races.length > 2 ? races.map((l) => { const best = Math.min(...l.map((r) => r.finishPosition ?? 99)); return best > 98 ? null : Math.max(0, 1 - (best - 1) / 21); }) : null;
      }),
      tag: (i): [string, string?] => {
        if (i < layout.nodeCount) return [core.nodes[i].n, core.nodes[i].k === "table" ? (core.nodes[i].d ?? undefined) : line(i, seasonNow.current) || undefined];
        return record(i);
      },
      beside: (i, focus) => said(i * 100003 + focus + 1, () => besideOf(core, ...rowOf(i), focus)),
      lines: kept((i): Line[] => (i < layout.nodeCount ? factsOf(core, i) : [["Kind", rowOf(i)[0].label], ...recordLines(...rowOf(i), 5)])),
    };
  }, [core, layout]);

  useEffect(() => {
    const c = canvas.current!;
    const m = marks.current!;
    const ctx = m.getContext("2d")!;
    const css = getComputedStyle(stage.current!);
    const font = css.getPropertyValue("--font-code") || "monospace";
    let ink = { fg: "", mute: "", line: "", plate: "", plateInk: "", box: "", light: false };
    const readInk = () => {
      const v = (k: string) => css.getPropertyValue(k).trim();
      ink = { fg: v("--color-fg"), mute: v("--color-fg-3"), line: v("--color-line-strong"), plate: v("--color-plate"), plateInk: v("--color-plate-ink"), box: v("--color-bg"), light: document.documentElement.dataset.look === "light" };
    };
    readInk();
    // Coming closer shows more: which points are nearest to the pointer, and how much there is room to say about them.
    /** Where the wheel or two fingers came closer. The focus is looked for there, not under a pointer that only passes. */
    let anchor: { x: number; y: number } | null = null;
    let looked = { t: 0, stand: "" };
    let again: ReturnType<typeof setTimeout> | undefined;
    const memory: Memory = { shown: new Map(), place: new Map(), at: 0, live: true };
    const things = { career: mainThings(core, false), tables: mainThings(core, true) };
    let own: { i: number; points: number[]; records: Set<number>; threads: (t: number) => boolean } | null = null;
    let leaned = "";
    /** Lets what belongs to the focus keep its light and takes some from the rest. */
    const lean = (focus: number, level: number) => {
      const rest = ROOM[detailRef.current].rest[level];
      const key = focus < 0 || rest === 1 ? "" : `${focus} ${rest}`;
      if (key === leaned) return;
      leaned = key;
      if (!key) return r!.lean(null);
      const points = new Float32Array(layout.count).fill(rest);
      for (const i of things.career) points[i] = Math.max(rest, [1, 0.8, 0.55, 0.4][level]);
      for (const i of own!.points) points[i] = 1.5;
      points[focus] = 2;
      r!.lean({ points, threads: Float32Array.from({ length: layout.threads.count }, (_, t) => (own!.threads(t) ? 1.5 : rest * 0.55)) });
    };
    const look = (now: number) => {
      const m = marked.current;
      const close = r!.closeness();
      if (depth.current) { const say = `×${close.toFixed(1)}`; if (depth.current.textContent !== say) { depth.current.textContent = say; if (zoomed.current) { gauge.current?.(close); near_.current(close); } } }
      // What is still closing in needs the next frames, also when the picture rests.
      if (now - m.since < 700 || m.beam) r!.wake();
      const wait = 170 - (now - looked.t);
      if (wait > 0) {
        // The last look is taken once everything stands.
        again ??= setTimeout(() => { again = undefined; r?.wake(); }, wait + 10);
        return;
      }
      // In the show the camera comes close by itself, and only what the scene is about is named.
      const level = r!.morphing() || film_.current.on ? 0 : stepAt(close, m.level);
      if (!level) {
        if (m.level) {
          if (sees.current) sees.current.textContent = "";
          if (nearest.current) nearest.current.hidden = true;
          Object.assign(m, { level: 0, focus: -1, names: [], values: [] });
          own = null;
        }
        lean(-1, 0);
        return;
      }
      const [x, y] = anchor ? [anchor.x, anchor.y] : r!.middle();
      const cam = r!.camera;
      const stand = [level, detailRef.current, m.selected, m.lit.join(), x, y, ...[cam.yaw, cam.pitch, close, ...cam.target].map((v) => v.toFixed(2))].join(" ");
      if (stand === looked.stand && now - looked.t < 1500) return;
      looked = { t: now, stand };
      const chosen = m.selected >= 0 || m.lit.length > 0;
      const room = ROOM[detailRef.current];
      const named = chosen ? [...new Set([...m.lit, ...m.labels])] : formRef.current === "archive" ? things.tables : things.career;
      const close2 = r!.nearest(x, y, named, 60, m.covered);
      const focus = chosen ? (m.selected >= 0 && m.selected < layout.nodeCount ? m.selected : -1) : holdFocus(close2, m.focus);
      if (focus >= 0 && own?.i !== focus) { const points = pointsOf(core, layout, focus); own = { i: focus, points, records: new Set(points), threads: threadsOf(core, layout, focus) }; }
      if (focus < 0) own = null;
      const names = holdNames(close2.filter((q) => q.i !== focus), m.names, room.names[level]);
      const from = detailRef.current === "all" ? layout.set.keys() : focus >= 0 ? own!.points : layout.set.keys();
      const near = room.values[level] ? r!.nearest(x, y, focus < 0 && detailRef.current !== "all" ? Array.from(from).filter((i) => r!.lit(i) > 1) : from, 400, m.covered).filter((q) => q.i >= layout.nodeCount) : [];
      const values = holdNames(near.map((q) => ({ i: q.i, d: q.d * weightOf(core.sets[layout.set[q.i]]) })).sort((a, b) => a.d - b.d), m.values, room.values[level]);
      Object.assign(m, { level, focus, names, values });
      lean(chosen ? -1 : focus, level);
      const on = (t: number) => fmtDate(isoDay(Math.round(core.span[0] + t * (core.span[1] - core.span[0]))));
      const s = r!.sight(x, y, 0);
      if (sees.current) sees.current.textContent = `${s.seen.toLocaleString("en-GB")} in view${s.to >= 0 ? `, ${on(s.from)}${s.to - s.from > 0.002 ? ` to ${on(s.to)}` : ""}` : ""}`;
      if (nearest.current) { nearest.current.hidden = chosen || focus < 0; if (focus >= 0) nearest.current.lastElementChild!.textContent = core.nodes[focus].n; }
    };
    const sans = `${css.getPropertyValue("--font-ui") || "Archivo"}, sans-serif`;
    /** The two lights of a duel, over everything else. */
    const race = (to: CanvasRenderingContext2D) => {
      const tone = ink.light ? "light" : "dark";
      if (runNow.current && r) drawRun(to, r, layout, formRef.current, runNow.current, ink, tonesNow.current?.[tone] ?? [FAMILY_COLOR[tone].track, SECOND_COLOR[tone]], { mono: `${font}, monospace`, sans }, performance.now());
    };
    const guideNow = () => (formRef.current === "space" ? spaceRef.current : null) ?? shapes[formRef.current];
    let r: Renderer;
    try {
      r = createRenderer(c, layout, formRef.current, { light: false, bg: [0, 0, 0] }, {
        fly: true,
        broken: () => setDrawn(false),
        frame: () => {
          if (sitting.current) return sitting.current(c);
          const { width, height } = r!.size();
          // On a large screen the words grow with the page: they are written for a smaller window and drawn larger.
          const ui = textScale();
          const seen = ui === 1 ? r! : enlarged(r!, ui);
          look(performance.now());
          const dpr = Math.min(2, window.devicePixelRatio || 1);
          if (m.width !== Math.round(width * dpr) || m.height !== Math.round(height * dpr)) {
            m.width = Math.round(width * dpr);
            m.height = Math.round(height * dpr);
          }
          if (drawMarks(ctx, seen, core, layout, guideNow(), ui === 1 ? marked.current : { ...marked.current, covered: marked.current.covered.map(([x, y, w, h]) => [x / ui, y / ui, w / ui, h / ui] as [number, number, number, number]) }, ink, words, font, performance.now(), memory)) r!.wake();
          race(ctx);
          recording.current?.frame(c, m, caption.current, over());
        },
      });
    } catch {
      r = null;
    }
    renderer.current = r;
    clean.current = (to) => {
      if (!r) return;
      drawMarks(to, r, core, layout, guideNow(), { ...marked.current, hovered: -1, covered: [], beam: null, since: 0 }, ink, words, font);
      race(to);
    };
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
    /** Where a frame began, in the canvas. */
    let corner: { x: number; y: number } | null = null;
    let tapped = { i: -2, t: 0, x: 0, y: 0 };
    /** One finger that stays down after a double tap pulls the camera closer or pushes it away. */
    let pull: { x: number; y: number; far: boolean } | null = null;
    /** What a hand leaves behind when it lets go: the turn, and the way closer, dying away. */
    let fling = 0;
    let speed = { yaw: 0, pitch: 0, near: 0, t: 0 };
    const drift = (kind: "turn" | "near", p: { x: number; y: number }) => {
      cancelAnimationFrame(fling);
      if (still() || performance.now() - speed.t > 60) return;
      let last = performance.now();
      const go = (now: number) => {
        const dt = Math.min(40, now - last);
        last = now;
        const less = Math.exp(-dt / (kind === "turn" ? 260 : 170));
        speed.yaw *= less; speed.pitch *= less; speed.near *= less;
        if (kind === "turn") r!.turn(speed.yaw * dt, speed.pitch * dt); else r!.zoom(Math.exp(speed.near * dt), p.x, p.y);
        if (Math.abs(kind === "turn" ? speed.yaw + speed.pitch : speed.near) > 0.00004) fling = requestAnimationFrame(go);
      };
      fling = requestAnimationFrame(go);
    };
    const felt_ = (now: number, k: "turn" | "near", a: number, b = 0) => {
      const dt = Math.max(1, Math.min(60, now - speed.t));
      const part = now - speed.t > 90 ? 1 : 0.4;
      if (k === "turn") { speed.yaw += (a / dt - speed.yaw) * part; speed.pitch += (b / dt - speed.pitch) * part; } else speed.near += (a / dt - speed.near) * part;
      speed.t = now;
    };
    const at = (e: PointerEvent | WheelEvent | MouseEvent) => {
      const b = c.getBoundingClientRect();
      return { x: e.clientX - b.left, y: e.clientY - b.top };
    };
    const zoom = (f: number, p: { x: number; y: number }) => {
      zoomed.current = film_.current.hand = true;
      grab.current?.();
      anchor = f < 1 || anchor ? p : null;
      r!.zoom(f, p.x, p.y);
    };
    const down = (e: PointerEvent) => {
      if (e.button === 2) return;
      if (frameOn.current || ((e.ctrlKey || e.metaKey) && e.pointerType === "mouse")) corner = at(e);
      cancelAnimationFrame(fling);
      held.set(e.pointerId, at(e));
      film_.current.hand = true;
      const p = at(e);
      pull = held.size === 1 && e.pointerType !== "mouse" && e.timeStamp - tapped.t < 320 && Math.hypot(p.x - tapped.x, p.y - tapped.y) < 36 ? { ...p, far: false } : null;
      speed = { yaw: 0, pitch: 0, near: 0, t: 0 };
      if (held.size === 1) moved = 0;
      c.setPointerCapture(e.pointerId);
    };
    const move = (e: PointerEvent) => {
      const p = at(e);
      const was = held.get(e.pointerId);
      if (!was) {
        if (e.pointerType === "mouse") r!.torch(p.x, p.y);
        if (e.pointerType === "mouse" && !hover)
          hover = requestAnimationFrame(() => {
            hover = 0;
            const i = r!.pick(p.x, p.y);
            if (marked.current.hovered !== i) {
              marked.current.hovered = i;
              marked.current.hoveredAt = performance.now();
              r!.hover(i);
              if (i >= 0) touched.current(i);
              // The same thing stands out in the windows.
              brush(i < 0 ? null : i < layout.nodeCount ? i : (core.sets[layout.set[i]].rows[layout.row[i]][0] as number));
              c.style.cursor = i >= 0 ? "pointer" : "";
              r!.wake();
            }
          });
        return;
      }
      const [dx, dy] = [p.x - was.x, p.y - was.y];
      held.set(e.pointerId, p);
      moved += Math.abs(dx) + Math.abs(dy);
      if (corner) {
        const b = boxed.current!;
        b.hidden = moved <= 6;
        Object.assign(b.style, { left: `${Math.min(corner.x, p.x)}px`, top: `${Math.min(corner.y, p.y)}px`, width: `${Math.abs(p.x - corner.x)}px`, height: `${Math.abs(p.y - corner.y)}px` });
        return;
      }
      if (held.size === 2) {
        const [a, b] = [...held.values()];
        const d = Math.hypot(a.x - b.x, a.y - b.y);
        // Two fingers carry the picture between them: apart is closer, along is a move.
        if (gap) { zoom(gap / d, { x: (a.x + b.x) / 2, y: (a.y + b.y) / 2 }); r!.drag(dx / 2, dy / 2); felt_(performance.now(), "near", Math.log(gap / d)); }
        gap = d;
        return;
      }
      if (pull) {
        pull.far ||= moved > 6;
        if (pull.far) zoom(Math.exp(-dy * 0.009), pull);
        return;
      }
      if (e.shiftKey || e.buttons === 4) {
        r!.drag(dx, dy);
      } else { r!.turn(dx * 0.0055, dy * 0.0055); felt_(performance.now(), "turn", dx * 0.0055, dy * 0.0055); }
      // Turned or moved by hand: what stands in the middle now is looked at.
      if (moved > 24) { anchor = null; grab.current?.(); }
      r!.wake();
    };
    const up = (e: PointerEvent) => {
      const was = held.delete(e.pointerId);
      const pulled = pull?.far;
      pull = null;
      if (was && e.type !== "pointercancel" && !corner && moved > 6 && !pulled && !e.shiftKey) {
        if (gap && held.size === 1) { const [q] = [...held.values()]; const p = at(e); drift("near", { x: (p.x + q.x) / 2, y: (p.y + q.y) / 2 }); } else if (!held.size && !gap && e.button === 0) drift("turn", at(e));
      }
      gap = 0;
      const from = corner;
      corner = null;
      boxed.current!.hidden = true;
      if (from && moved > 6 && e.type !== "pointercancel") {
        const p = at(e);
        stage.current!.dispatchEvent(new CustomEvent("core:frame", { detail: r!.within(Math.min(from.x, p.x), Math.min(from.y, p.y), Math.max(from.x, p.x), Math.max(from.y, p.y)) }));
        return;
      }
      if (!was || held.size || moved > 6 || e.type === "pointercancel") return;
      const p = at(e);
      const i = r!.pick(p.x, p.y, e.pointerType === "mouse" ? 12 : 22);
      // The second click of two: closer than a click.
      const twice = tapped.i === i && e.timeStamp - tapped.t < 380;
      tapped = { i, t: twice ? 0 : e.timeStamp, ...p };
      stage.current!.dispatchEvent(new CustomEvent("core:pick", { detail: { i, more: e.shiftKey, add: e.ctrlKey || e.metaKey, twice, ...p } }));
    };
    const context = (e: MouseEvent) => {
      e.preventDefault();
      const p = at(e);
      stage.current!.dispatchEvent(new CustomEvent("core:menu", { detail: { i: r!.pick(p.x, p.y, 14), x: e.clientX, y: e.clientY } }));
    };
    const wheel = (e: WheelEvent) => {
      e.preventDefault();
      cancelAnimationFrame(fling);
      // A wheel counts in pixels or in lines; two fingers on a pad send small steps with Ctrl held.
      const by = e.deltaY * (e.deltaMode === 1 ? 18 : 1) * (e.ctrlKey ? 4 : 1);
      zoom(Math.exp(Math.max(-80, Math.min(80, by)) * 0.0026), at(e));
    };
    const leave = () => {
      marked.current.hovered = -1;
      r!.torch(0, 0, false);
      r!.hover(-1);
      brush(null);
      r!.wake();
    };
    const restored = () => setLife((n) => n + 1);
    c.addEventListener("webglcontextrestored", restored);
    c.addEventListener("contextmenu", context);
    c.addEventListener("pointerdown", down);
    c.addEventListener("pointermove", move);
    c.addEventListener("pointerup", up);
    c.addEventListener("pointercancel", up);
    c.addEventListener("pointerleave", leave);
    c.addEventListener("wheel", wheel, { passive: false });
    return () => {
      cancelAnimationFrame(hover);
      cancelAnimationFrame(fling);
      clearTimeout(again);
      inkWatch.disconnect();
      c.removeEventListener("webglcontextrestored", restored);
      c.removeEventListener("contextmenu", context);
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
  }, [core, layout, shapes, words, life, over]);

  /** What can be done with a point: a thing, a record, or empty space. */
  const menuOf = (i: number): Omit<MenuAt, "x" | "y"> => {
    if (i < 0) return { title: FORMATIONS.find((x) => x.id === form)!.label, sub: "Formation", items: [
      { label: "Select with a frame", hint: "E", do: () => setFraming(true) },
      { label: "Bring the view back", do: home },
      { label: "Other colours", hint: "C", do: () => setBy(COLOR_BY[(COLOR_BY.findIndex((x) => x.id === by) + 1) % COLOR_BY.length].id) },
      { label: "Choose a window", hint: "W", do: () => showMenu(true) },
      { label: "Save as picture", do: shoot },
      ...(views.length || alone || part != null || dropped.size ? [null, { label: "Let go of everything", hint: "Esc", do: release }] : []),
    ] };
    const at: { node: number } | { ref: RecordRef } = i < layout.nodeCount ? { node: i } : { ref: [layout.set[i], layout.row[i]] };
    const inside = !!picked && ("node" in at ? picked.nodes.includes(i) : picked.refs.some((x) => x.join() === at.ref.join()));
    const add = { label: inside ? "Take out of the selection" : "Add to the selection", hint: "Ctrl click", do: () => choose(toggled(core, picked, at)) };
    const pinIt = (key: string) => { const has = pins.some((p) => p.key === key); return { label: has ? "Take off the board" : "Pin to the board", do: () => { pin(key, has ? null : ""); say(has ? "Taken off the board." : "Pinned to the board."); } }; };
    if ("ref" in at) {
      const [s, row] = [core.sets[at.ref[0]], core.sets[at.ref[0]].rows[at.ref[1]]];
      return { title: s.label, sub: recordLine(s, row, 2), items: [
        { label: "Open the record", do: () => openRecord(at.ref) },
        ...s.links.flatMap((_, k) => ((row[k] as number) >= 0 ? [{ label: core.nodes[row[k] as number].n, do: () => open(row[k] as number) }] : [])),
        null, add, pinIt(recordPin(core, at.ref)),
        { label: `All records of this kind`, do: () => openScreen({ id: "records", q: s.id }) },
      ] };
    }
    const n = core.nodes[i];
    const other = selected >= 0 && selected !== i ? selected : -1;
    const same = other >= 0 && core.nodes[other].k === n.k && ["driver", "team"].includes(n.k);
    return { title: n.n, sub: KIND_LABEL[n.k][0], items: [
      { label: "Open the file", do: () => open(i) },
      { label: "Open as a window", hint: "Double click", do: () => openScreen(screenFor(core, i)) },
      ...(hasStory(core, i) ? [{ label: "Its story as a guided show", do: () => tell(i) }, { label: "Listen to it, race by race", do: () => hearOut(i) }, { label: "Share it as a card", do: () => share(i) }, { label: "Its poster", do: () => openScreen({ id: "poster", keys: [nodeKey(core.nodes[i])] }) }] : []),
      ...(n.k === "race" && results(core).some((r) => r.raceId === i && r.session === "race") ? [{ label: "Its poster", do: () => openScreen({ id: "poster", keys: [nodeKey(n)] }) }] : []),
      ...(recordsUnder(core, i).length ? [{ label: `Table of ${recordsUnder(core, i).length.toLocaleString("en-GB")} records`, do: () => openScreen({ id: "records", q: `node:${nodeKey(n)}` }) }] : []),
      { label: "Only this", hint: "I", do: () => { if (selected !== i) open(i); setAlone(true); } },
      null, add, pinIt(nodePin(core, i)),
      ...(same ? [{ label: `Compare with ${core.nodes[other].n}`, hint: "Shift click", do: () => openScreen({ id: "compare", keys: [other, i].map((k) => nodeKey(core.nodes[k])), ...(n.k === "team" ? { opt: { of: "teams" } } : {}) }) }] : []),
      ...(other >= 0 ? [{ label: `Chain from ${core.nodes[other].n}`, do: () => run(`${core.nodes[other].n} > ${n.n}`) }] : []),
      null,
      ...(n.href ? [{ label: "Go to its page", do: () => router.push(n.href!) }] : []),
      { label: "Copy a link", do: () => copyText(`${location.origin}/core?node=${encodeURIComponent(nodeKey(n))}`, say, "Link copied. It opens this file in this career.") },
    ] };
  };
  useEffect(() => {
    const el = stage.current!;
    const onPick = (e: Event) => {
      const { i, more, add, twice, x, y } = (e as CustomEvent<{ i: number; more: boolean; add: boolean; twice: boolean; x: number; y: number }>).detail;
      // In the show a point ends it and opens; empty space leaves it running.
      if (told) {
        if (i < 0) return;
        setTold(null);
      }
      const node = i >= 0 && i < layout.nodeCount;
      // With Ctrl: into the selection or out of it. A file that is open is its first thing.
      if (add) return i < 0 ? undefined : choose(toggled(core, picked ?? (selected >= 0 && selected !== i ? keepPick(core, [], [selected]) : null), node ? { node: i } : { ref: [layout.set[i], layout.row[i]] }));
      if (twice) {
        // Twice into the room between the points: closer to that place, and from there back again.
        if (i < 0) {
          if (renderer.current!.closeness() > 1.3) return home();
          zoomed.current = true;
          return renderer.current!.zoom(0.42, x, y);
        }
        const race = node ? i : (core.sets[layout.set[i]].links.map((_, k) => core.sets[layout.set[i]].rows[layout.row[i]][k] as number).find((n) => n >= 0 && core.nodes[n].k === "race") ?? core.sets[layout.set[i]].rows[layout.row[i]][0] as number);
        return openScreen(screenFor(core, race));
      }
      clicked.current = true;
      // Empty space, or the chosen thing once more: let go of it.
      if (i < 0 || i === marked.current.selected) return free();
      if (i >= layout.nodeCount) return openRecord([layout.set[i], layout.row[i]]);
      // With Shift: the chosen thing against this one, or the chain between them.
      if (more && selected >= 0) return run(`${core.nodes[selected].n} ${core.nodes[selected].k === core.nodes[i].k && ["driver", "team"].includes(core.nodes[i].k) ? "vs" : ">"} ${core.nodes[i].n}`);
      open(i);
    };
    const onFrame = (e: Event) => {
      // The fields of the save lie far around every shape but their own; a frame means what stands in it.
      const list = (e as CustomEvent<number[]>).detail.filter((i) => form === "archive" || FAMILY_AT[layout.family[i]] !== "archive");
      setFraming(false);
      if (!list.length) return say("Nothing is seen inside the frame.");
      choose(keepPick(core, list.filter((i) => i >= layout.nodeCount).map((i) => [layout.set[i], layout.row[i]] as const), list.filter((i) => i < layout.nodeCount && core.nodes[i].k !== "table")));
    };
    const onMenu = (e: Event) => { const { i, x, y } = (e as CustomEvent<{ i: number; x: number; y: number }>).detail; if (!told) setMenu({ x, y, ...menuOf(i) }); };
    // The names in windows and lists have the same menu as the points.
    const onContext = (e: MouseEvent) => {
      const n = (e.target as Element).closest?.("[data-n]")?.getAttribute("data-n");
      if (n == null || !core.nodes[Number(n)]) return;
      e.preventDefault();
      const b = (e.target as Element).getBoundingClientRect();
      setMenu({ x: e.clientX || b.left + 12, y: e.clientY || b.bottom, ...menuOf(Number(n)) });
    };
    el.addEventListener("core:pick", onPick);
    el.addEventListener("core:frame", onFrame);
    el.addEventListener("core:menu", onMenu);
    el.addEventListener("contextmenu", onContext);
    return () => {
      el.removeEventListener("core:pick", onPick);
      el.removeEventListener("core:frame", onFrame);
      el.removeEventListener("core:menu", onMenu);
      el.removeEventListener("contextmenu", onContext);
    };
  });
  useEffect(() => { frameOn.current = framing; }, [framing]);
  const sample = useMemo(() => (form === "space" ? spaceSample(core, axes) : null), [form, core, axes]);
  // The space is placed again for other axes. The points glide from where they are.
  useEffect(() => {
    if (form !== "space" || placedFor.current === axes) return;
    placedFor.current = axes;
    spaceRef.current = spaceGuide(core, placeSpace(core, layout, axes), axes);
    renderer.current?.formation("space", true);
  }, [core, layout, axes, form]);

  useEffect(() => {
    formRef.current = form;
    zoomed.current = false;
    renderer.current?.formation(form);
  }, [form]);
  useEffect(() => {
    const p = paint(core, layout, by, tone === "light");
    const sides = shining?.second ? ([new Set(shining.nodes), new Set(shining.second)] as const) : null;
    const two = duel && duel.kind !== "season" ? duel.sides : undefined;
    const q = two ? rivals(core, layout, p, two, tone === "light", tones![tone]) : sides ? tint(core, layout, p, [...sides], tone === "light") : p;
    renderer.current?.paint(q.color, p.size, q.thread);
    renderer.current?.theme(tone === "light" ? { light: true, bg: [0.953, 0.945, 0.933] } : { light: false, bg: [0.022, 0.016, 0.03] });
  }, [core, layout, by, tone, life, shining, duel, tones]);
  useEffect(() => renderer.current?.motion(pace === "live"), [pace, layout, life]);
  useEffect(() => { detailRef.current = detail; seasonNow.current = inSeason; renderer.current?.wake(); }, [detail, inSeason, life]);
  // Behind windows that cover it the picture rests.
  useEffect(() => renderer.current?.calm(!turning || (buried && !sharing)), [turning, buried, life, sharing]);
  // A picture is looked at smaller than the window it was made in, so its light is stronger.
  const cinema = !!sharing || (!!scene && !scene.duel);
  useEffect(() => renderer.current?.tune(cinema ? { ...tune, glow: tune.glow * 1.3, lines: tune.lines * 1.6, size: tune.size * (sharing ? 1.15 : 1) } : tune), [tune, life, cinema, sharing]);
  useEffect(() => renderer.current?.until(span ? Math.min(now, span[1]) : now, span?.[0]), [now, span, life]);
  /** The area of the windows is gone with the last of them, and with it the word on what it covers. */
  const some = wm.state.list.length > 0;
  useEffect(() => {
    const fit = () => {
      if (!stage.current || sharing) return;
      const wide = wideWindow() && !wideOpen && !idle;
      const b = stage.current.getBoundingClientRect();
      // The widest strip that no panel and no window covers: the shape stands in its middle and shrinks to it.
      const taken: [number, number][] = wide ? [...stage.current.querySelectorAll(".core-side")].flatMap((e): [number, number][] => { const r = e.getBoundingClientRect(); return !r.width || getComputedStyle(e).visibility === "hidden" ? [] : [e.classList.contains("is-left") ? [0, 268] : [b.width - 348, b.width]]; }) : [];
      const panels = [...taken];
      if (wide && some) for (const c of cover) if (c.h > b.height * 0.4) taken.push([c.x - b.left, c.x - b.left + c.w]);
      const strip = (l: [number, number][]) => { let [at, best] = [0, [0, 0] as [number, number]]; for (const [p, q] of [...l, [b.width, b.width] as [number, number]].sort((x, y) => x[0] - y[0])) { if (p - at > best[1] - best[0]) best = [at, p]; at = Math.max(at, q); } return best; };
      const gap = strip(taken);
      const seenAt = gap[1] - gap[0] >= 220 ? gap : strip(panels);
      setBuried(many && (!wide || gap[1] - gap[0] < 220));
      const across = seenAt[1] - seenAt[0];
      // Between the panels there is less room than in the window: the shape shrinks to it, down to about three quarters.
      // The wall is read from edge to edge, so it is fitted to the free width, with a margin for the names on its left.
      const free = told ? (b.width >= 900 ? b.width * 0.6 : b.width - 24) : across - (taken.length ? 40 : 24);
      const fill = form === "wall"
        ? Math.min(1.25, free / (drawnWidth("wall", layout.wall.width + 1.15) * b.height * Math.min(1, b.width / b.height / 0.95)))
        : wide && taken.length ? Math.min(1, Math.max(many ? 0.42 : 0.76, across / (b.height * 0.95))) : 1;
      // On a phone the shape stands in the middle between the words above it and whatever comes up from below.
      const edge = (q: string, side: "top" | "bottom") => [...stage.current!.querySelectorAll(q)].flatMap((e) => { const r = e.getBoundingClientRect(); return r.width && getComputedStyle(e).visibility !== "hidden" ? [r[side] - b.top] : []; });
      const above = Math.max(0, ...edge(".core-top", "bottom"));
      const below = Math.min(b.height, ...edge(".core-deck, .core-side, .core-float", "top"));
      const up = below - above > 40 ? 1 - (above + below) / b.height : 0.18;
      renderer.current?.shift(told && b.width >= 900 ? 0.34 : wide ? (seenAt[0] - (b.width - seenAt[1])) / b.width : 0, told ? (b.width >= 900 ? 0.02 : 0.24) : wide || bare ? 76 / b.height : up, fill);
      renderer.current?.upright(!wide && !told && below - above > b.width);
      const foot = Math.min(b.height, ...edge(".core-deck", "top"));
      // In a low strip over a file the two need all of it: the controls come back with the room.
      const low = !wide && below - above < 220;
      stage.current.toggleAttribute("data-low", low);
      room.current = told ? (b.width >= 760 ? [b.width * 0.02, b.height * 0.085, b.width * 0.96, Math.max(b.height * 0.55, Math.min(b.height, ...edge(".core-scene[data-duel]", "top")) - b.height * 0.1)] : [0, b.height * 0.08, b.width, b.height * 0.56]) : [seenAt[0] + 8, above + 4, across - 16, Math.max(120, (wide ? foot - 56 : low ? below - 4 : below - 48) - above)];
      stage.current.style.setProperty("--room", `${seenAt[0]}px`);
      stage.current.style.setProperty("--room-w", `${across}px`);
      stage.current.style.setProperty("--room-b", `${b.height - (wide ? foot : below)}px`);
      marked.current.covered = [...stage.current.querySelectorAll(".core-top > *, .core-caption, .core-side, .core-deck, .core-show > *, .core-float, .core-tune, .core-win, .core-tabs, .core-term")].flatMap((e) => {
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
  }, [bare, told, wideOpen, idle, tuning, sheet, form, layout, inView, life, cover, some, many, leftOn, rightOn, shell.open, tall, sharing, duel]);

  // What lights up: one record, an answer, a finding, the thing in view, or everything.
  useEffect(() => {
    const r = renderer.current;
    if (!r) return;
    const state = new Float32Array(layout.count);
    // The field lines are the skin of the reactor; in it the drivers' own lines step back.
    const thread = Float32Array.from(layout.threads.driver, (d) => (d < 0 ? (FIELD_LINES.has(form) ? (LINE_LIGHT[form]?.[0] ?? 1) : 0) : (LINE_LIGHT[form]?.[1] ?? 1)));
    const quiet = form === "archive";
    const yearOnly = scene ? !!scene.span : part != null;
    const base = (i: number) => {
      const f = layout.family[i];
      if (off.has(FAMILY_AT[f])) return 0;
      // One year alone: records of the present state belong to no year. Things stay, because they carry the names.
      if (yearOnly && i >= layout.nodeCount && layout.time[i] < 0 && f !== 4) return 0;
      return f === 4 ? (quiet ? 1 : 0.32) : quiet ? 0.16 : 1;
    };
    for (let i = 0; i < layout.count; i++) state[i] = base(i);
    if (sharing) {
      if (sharing.theirs && sharing.node >= 0) {
        const [points, lines] = [new Set(pointsOf(core, layout, sharing.node)), threadsOf(core, layout, sharing.node)];
        for (let i = 0; i < layout.count; i++) state[i] = points.has(i) ? 1.8 : state[i] * 0.2;
        for (let i = 0; i < thread.length; i++) thread[i] = lines(i) ? 2.6 : thread[i] * 0.22;
      }
      r.light(state, thread);
      r.spin(!FRONT.has(form));
      if (stood.current !== `share ${form}`) Object.assign(r.camera, { target: [...HOME[form].target], dist: HOME[form].dist, pitch: HOME[form].pitch });
      stood.current = `share ${form}`;
      return r.wake();
    }
    const lights = scene ? scene.refs : hint ? hint.refs : shining ? (shining.refs ?? []) : refs;
    const own = scene ? scene.nodes : hint ? hint.nodes : noted ? [...new Set([...(selected >= 0 ? [selected] : []), ...noted.nodes])] : record ? core.sets[record[0]].links.map((_, i) => core.sets[record[0]].rows[record[1]][i] as number).filter((n) => n >= 0) : answer ? answer.a.nodes : signal ? signal.nodes : picked ? [...picked.nodes] : board ? pinNodes : selected >= 0 ? [selected] : (shining?.nodes ?? NO_NODES);
    const near = !scene && !hint && !noted && !record && !answer && !signal && !picked && selected >= 0 ? neighbours(core, selected).map((x) => x.node) : [];
    // What is told of a driver is written where it happened, and not where the driver has a place.
    const stands = scene?.duel || selected >= 0 && !hint && !scene && !noted ? new Map<number, number>() : standsOf(core, layout, own, lights);
    const focused = lights.length + own.length + near.length > 0;
    if (focused) {
      for (let i = 0; i < layout.count; i++) state[i] = alone && !scene ? 0 : Math.min(state[i], scene ? 0.44 : i < layout.nodeCount ? 0.16 : 0.2);
      for (let i = 0; i < thread.length; i++) thread[i] *= alone && !scene ? 0 : scene?.duel ? 0.55 : scene ? 0.52 : 0.2;
      const glow = lights.length > 1500 ? 1.1 : lights.length > 300 ? 1.5 : 2.2;
      for (const [s, i] of lights) state[layout.first[s] + i] = glow;
      for (const n of near) state[n] = 0.9;
      for (const n of own) state[n] = 2.2;
      const drivers = new Set(own.filter((n) => core.nodes[n].k === "driver"));
      const teams = new Set(own.filter((n) => core.nodes[n].k === "team"));
      for (let i = 0; i < layout.threads.count; i++) if (drivers.has(layout.threads.driver[i]) || (teams.has(layout.threads.team[i]) && (layout.threads.driver[i] >= 0 || FIELD_LINES.has(form)))) thread[i] = drivers.size + teams.size > 6 ? 0.8 : scene?.duel ? 3 : 2.4;
      // A scene about a few races lights their part of the line, not the whole life of the driver.
      if (scene && !scene.duel && lights.length > 0 && drivers.size) {
        const told = new Set(lights.map(([s, i]) => layout.first[s] + i));
        for (let i = 0; i < layout.threads.count; i++) if (drivers.has(layout.threads.driver[i])) thread[i] = told.has(layout.threads.to[i]) ? 3.4 : 0.7;
      }
      // A season, or two of them: the lines of everyone who raced in it.
      const weekends = shining?.second && !hint && !scene ? new Set([...(shining.nodes ?? []), ...shining.second]) : !hint && !scene && !noted && selected >= 0 && core.nodes[selected].k === "season" ? new Set(core.below[selected]) : null;
      if (weekends) for (let i = 0; i < layout.threads.count; i++) if (layout.threads.driver[i] >= 0 && weekends.has(raceAt(core, layout, layout.threads.to[i]))) thread[i] = 0.7;
    } else if (off.has("track")) thread.fill(0);
    // What was not lit before comes on in the order of its dates, so that an answer runs through the career once.
    const about = hint ? hint.key : scene ? scene.title : `${inView}${noted?.id ?? ""}${shining ? sayScreen(core, inFront!.spec) : ""}`;
    let wait: Float32Array | null = null;
    if (comesOn.length && about !== litNow.current && lights.length) {
      wait = new Float32Array(layout.count);
      for (const { ref, at } of comesOn) if (ref) wait[layout.first[ref[0]] + ref[1]] = at;
    } else if (about !== litNow.current && lights.length > 1) {
      const dated = lights.map(([s, i]) => layout.first[s] + i).filter((i) => layout.time[i] >= 0).sort((a, b) => layout.time[a] - layout.time[b]);
      wait = new Float32Array(layout.count);
      const long = Math.min(1.1, 0.25 + dated.length * 0.03);
      dated.forEach((i, k) => { wait![i] = (k / Math.max(1, dated.length - 1)) * long; });
    }
    const fresh = about !== litNow.current;
    litNow.current = about;
    const lit = () => r.light(state, thread, wait, comesOn.length ? () => reel.s : null);
    // While the shape of a scene comes together and the camera is on its way, nothing in it stands out yet: the clock of the scene lights it on arrival.
    if (scene && !scene.duel && focused && pace === "live" && (fresh || opens.current)) {
      const [dim, calm] = [state.slice(), Float32Array.from(thread, (x) => Math.min(x, 0.52))];
      for (let i = 0; i < dim.length; i++) dim[i] = Math.min(dim[i], 0.44);
      opens.current = lit;
      r.light(dim, calm);
    } else { opens.current = null; lit(); }
    // A window that comes to the front is felt in the picture, at the first thing it is about.
    if (wait && shining && !hint && !scene && own.length) r.wave(stands.get(own[0]) ?? own[0], 0.55);
    // A thought begins where the first thing it is about stands.
    if (thought && wait && !scene && own.length) r.wave(stands.get(own[0]) ?? own[0], 0.8);
    // A phone has room for a few names only.
    const tight = r.size().width < 700;
    const heavy = (k: "team" | "driver" | "circuit", n: number) => [...ofKind(core, k)].sort((a, b) => core.touching[b].length - core.touching[a].length).slice(0, n);
    // The archive is labelled by subject: the largest table of each stands for it.
    const subjects = quiet && !focused ? [...Map.groupBy(ofKind(core, "table"), (i) => core.nodes[i].d ?? "").values()].map((l) => l.reduce((a, b) => (core.touching[b].length > core.touching[a].length ? b : a))) : [];
    const from = hint?.from ?? null;
    // Two that race each other carry their names with them.
    const racing = !!duel;
    // Of two seasons only the seasons are named: the names of their races would hide them.
    const named = shining?.second && own === shining.nodes ? [...new Set([shining.nodes[0], shining.second[0]].flatMap((r) => core.nodes[r]?.up?.filter((u) => core.nodes[u].k === "season") ?? []))] : own;
    marked.current = { ...marked.current, stands, hovered: -1, beam: from && hint!.best >= 0 && pace === "live" ? { ...from, to: hint!.best, since: marked.current.beam?.to === hint!.best ? marked.current.beam.since : performance.now() } : null, selected: scene || hint ? -1 : record ? layout.first[record[0]] + record[1] : answer || signal ? -1 : selected, lit: racing ? [] : named.slice(0, 12), labels: focused ? near.filter((n) => core.nodes[n].k !== "table").slice(0, 9) : quiet ? subjects : form === "wall" || form === "dial" || form === "ridge" || form === "collider" || form === "tracks" ? [] : form === "globe" ? heavy("circuit", 24) : [...stars, ...heavy("team", tight ? 5 : 11), ...(form === "reactor" ? [] : heavy("driver", tight ? 2 : 6))], brief: !!scene || (!focused && !quiet), tones: scene?.duel ? new Map(scene.duel.sides.map((x, k) => [x.node, k ? SECOND_COLOR[tone] : FAMILY_COLOR[tone].track])) : undefined, old: !off.has("before") && !scene && part == null, links: record ? own : near.slice(0, 60) };
    // The camera moves when something else is in view, and stays where it was put otherwise.
    const at = scene ? -1 : hint ? hint.best : record ? layout.first[record[0]] + record[1] : answer || signal ? -1 : selected;
    const place = `${form} ${scene?.title ?? ""} ${hint?.best ?? ""} ${inView} ${life}`;
    r.spin(!FRONT.has(form) && at < 0);
    if (place === stood.current) return r.wake();
    const before = stood.current;
    stood.current = place;
    const p = layout.positions[form];
    if (at >= 0) {
      const spot = [p[at * 3], p[at * 3 + 1], p[at * 3 + 2]] as const;
      const seenIt = clicked.current;
      // What was found by its name may stand on the far side: the shape turns until it faces the reader.
      if (!seenIt && !FRONT.has(form) && Math.hypot(spot[0], spot[2]) > 0.12) {
        const yaw = Math.atan2(spot[0], spot[2]);
        r.camera.yaw = yaw + Math.round((r.camera.yaw - yaw) / (2 * Math.PI)) * 2 * Math.PI;
      }
      if (!hint) {
        const near = zoomed.current && seenIt;
        r.camera.target = near ? [...spot] : [spot[0] * 0.6, spot[1] * 0.6, spot[2] * 0.6];
        if (!near) r.camera.dist = HOME[form].dist * (seenIt ? 0.86 : 0.74);
        marked.current.since = performance.now();
        r.wave(at, seenIt ? 0.6 : 1);
      }
    } else if (!zoomed.current || !before.startsWith(`${form} `)) {
      r.camera.target = [...HOME[form].target];
      r.camera.dist = HOME[form].dist;
    }
    clicked.current = false;
    r.wake();
  }, [core, layout, form, off, selected, answer, record, signal, picked, noted, board, pinNodes, refs, scene, alone, part, life, shining, hint, thought, inFront, inView, pace, tone, sharing, duel, stars, comesOn, reel]);

  // The show, and every duel in front: two lights run through the same races, the camera goes with them.
  useEffect(() => { Object.assign(film_.current, { on: !!told, playing: told ? told.playing : !held, takes: takesOf(style), force: forceOf(style) }); }, [told, held, style]);
  useEffect(() => { renderer.current?.grade(gradeOf(seenIn)); renderer.current?.lens(lensOf(seenIn)); }, [seenIn, life]);
  useEffect(() => { renderer.current?.cover(inArena || !!field); }, [inArena, field, life]);
  /** Behind a scene the room is lit in the colour of whoever it is about. */
  const wallOf = scene ? (scene.duel ? tones?.[tone][0] : whose[0]?.color) ?? FAMILY_COLOR[tone].track : null;
  useEffect(() => {
    const [r, m] = [renderer.current, /^#([0-9a-f]{6})/i.exec(wallOf ?? "")];
    r?.room(m ? ([0, 2, 4].map((i) => (parseInt(m[1].slice(i, i + 2), 16) / 255) * (tone === "light" ? 0.24 : 0.17)) as [number, number, number]) : [0, 0, 0]);
    r?.pace(scene ? 2.1 : 1.5);
  }, [wallOf, scene, tone, life]);
  const sceneAt = told?.at ?? -1;
  const lands = scene?.id === "start" ? GROWS : landsAt(comesOn);
  /** Seconds before the first race: a scene says first what it is about. */
  const lead = scene ? undefined : QUICK;
  const seek = useCallback((u: number) => {
    if (!duel) return;
    const over = u >= duel.steps.length;
    Object.assign(reel, { s: secondAt(duel, u, lead) + (over ? 4 : 0), u, back: over ? 1 : 0 });
    if (told) setTold((t) => t && { ...t, playing: false });
    else setStopped(duel);
    reel.tell();
  }, [duel, reel, lead, told]);
  const again = () => {
    if (held && reel.back >= 1) reel.s = 0;
    setStopped(held ? null : duel);
  };
  useEffect(() => {
    const r = renderer.current;
    if (scene || reel.run !== duel) reel.s = 0;
    Object.assign(reel, { run: duel, share: 0, u: duel ? duel.steps.length : null, back: 1, before: (lead ?? TOLD).before });
    film_.current.hand = false;
    if (!scene && !duel) return reel.tell();
    const live = pace === "live" && (scene ? true : turning && !buried);
    if (!live || (!r && !inArena)) {
      // Nothing may move: the end of it, as a picture.
      runNow.current = duel && !inArena ? { run: duel, u: duel.steps.length, rings: [], a: 1 } : null;
      reel.tell();
      r?.wake();
      return () => { runNow.current = null; r?.wake(); };
    }
    const n = duel?.steps.length ?? 0;
    const whole = scene ? secondsOf(scene) : 0;
    const tail = duel ? Math.min(0.05, Math.max(0.004, (duel.steps[n - 1].t[0] - duel.steps[0].t[0]) * 0.12)) : 0;
    const mid = scene && !duel ? middleOf(layout, form, scene.refs.length ? scene.refs.map(([s, i]) => layout.first[s] + i) : scene.nodes) : null;
    const about = mid && scene?.span && FRONT.has(form) ? { ...mid, part: true } : mid;
    const rings: RunNow["rings"] = [];
    let done = duel ? Math.floor(stepsAt(duel, reel.s, lead)) : 0;
    let [raf, last, struck] = [0, 0, false];
    if (scene?.id === "start") r?.grow(GROWS, 1, true);
    const step = (at: number) => {
      raf = requestAnimationFrame(step);
      const dt = last ? Math.min(0.1, (at - last) / 1000) : 0;
      last = at;
      const goes = film_.current.playing;
      [reel.goes, reel.takes] = [goes, scene ? film_.current.takes : 1];
      if (goes) reel.s += dt / reel.takes;
      if (scene) reel.share = Math.min(1, reel.s / whole);
      if (opens.current && scene && !duel && r && reel.s >= ARRIVES - 0.35) { opens.current(); opens.current = null; }
      // Once everything has come on, a ring of light runs out from whoever it is about.
      if (scene && !duel && r && !struck && reel.s >= lands) { struck = true; if (scene.nodes.length) { r.wave(scene.nodes[0], 1); r.flare(0.16); } }
      else if (duel && !inArena && sinceEnd(duel, reel.s, lead) > 5) [reel.s, done] = [0, 0];
      if (duel) {
        const u = stepsAt(duel, reel.s, lead);
        const x = runAt(duel, u);
        Object.assign(reel, { u, back: backAt(duel, reel.s, lead) });
        // Beside the strands of light the Core is only the room they are in; without them its own lines carry the two.
        if (!inArena && r) {
          const heads = headsAt(layout, form, duel, u);
          for (; done < x.done; done++) {
            const { won } = duel.steps[done];
            const p = won === -1 ? null : heads[won];
            if (won !== -1 && p) rings.push({ side: won, at: p, since: performance.now(), big: false });
            if (done === duel.decided && heads[0]) rings.push({ side: 0, at: heads[0], since: performance.now(), big: true });
          }
          while (rings.length && performance.now() - rings[0].since > 1800) rings.shift();
          const gone = Math.max(0, (sinceEnd(duel, reel.s, lead) - 4.4) / 0.8);
          runNow.current = { run: duel, u, rings, a: Math.min(1, Math.max(0, (reel.s - 0.2) / 0.6)) * (1 - Math.min(1, gone)) };
          // Two seasons run on days of their own, so no light can run through both at once.
          r.comet(duel.kind === "season" ? -1 : x.t[0], tail);
        } else if (!scene && goes && reel.back >= 1) setStopped(duel);
        if (scene) {
          // The career up to that day stands behind them; what comes later is still dark.
          r?.until(Math.min(1, x.t[0] + 1e-4), 0);
          if (r && goes) aimAt(r, form, sceneAt, reel.share, reel.s, dt, null, film_.current.force);
          caption.current = { ...caption.current, figure: x.done ? counted(x).points.join(" : ") : undefined };
        }
      } else if (scene && r && !film_.current.hand && goes) aimAt(r, form, scene.id === "start" ? -1 : sceneAt, reel.share, reel.s, dt, about, film_.current.force);
      reel.tell();
      r?.wake();
    };
    raf = requestAnimationFrame(step);
    return () => {
      cancelAnimationFrame(raf);
      reel.goes = false;
      runNow.current = null;
      r?.comet(null);
      if (scene) r?.until(2);
      r?.wake();
    };
  }, [scene, sceneAt, duel, lead, lands, inArena, reel, layout, form, pace, turning, buried, life]);
  // A shape is worked out before its scene, so that no scene begins with a picture that stands still: those of the show before its clock runs,
  // the others once nobody waits for anything. A phone keeps its memory for the shapes that are asked for.
  useLayoutEffect(() => { const r = renderer.current; if (r) for (const id of new Set(scenes.map((x) => x.form))) r.ready(id); }, [scenes, life]);
  useEffect(() => {
    if (matchMedia("(pointer: coarse)").matches) return;
    let gone = false;
    let [t, idle] = [0, 0];
    const rest: FormationId[] = ["city", "crown", "galaxy", "pyramid"];
    const next = () => { if (!gone && rest.length) t = window.setTimeout(() => { const go = () => { if (gone) return; renderer.current?.ready(rest.shift()!); next(); }; if ("requestIdleCallback" in window) idle = requestIdleCallback(go, { timeout: 4000 }); else go(); }, 1200); };
    void allShapes(layout).then(() => { if (!gone) next(); });
    return () => { gone = true; clearTimeout(t); if ("cancelIdleCallback" in window) cancelIdleCallback(idle); };
  }, [layout, life]);

  // The words of a saved picture or film.
  useEffect(() => {
    const foot = `${core.career.name}${core.career.demo && !/fictional/i.test(core.career.name) ? ", fictional demo career" : ""}`;
    if (scene) caption.current = { head: scene.head, title: scene.title, figure: scene.figure, foot };
    else if (title) caption.current = { head: noted ? core.nodes[selected]?.n ?? "" : answer ? answer.line : part ?? (KIND_LABEL[core.nodes[selected]?.k]?.[0] ?? "The Core"), title, figure: noted?.value ?? signal?.value ?? answer?.a.value, foot };
    else if (raceDay != null) {
      const c = championshipOn(core, raceDay);
      caption.current = { head: fmtDate(isoDay(raceDay)), title: c ? `${core.nodes[c.drivers[0].key].n} leads` : "Before the first race", figure: c ? `${fmtCell(c.drivers[0].points, "points")} pts` : undefined, foot };
    } else caption.current = { head: "The Core", title: core.career.name, figure: `${core.total.toLocaleString("en-GB")} records`, foot };
  }, [core, scene, title, noted, answer, signal, selected, part, raceDay]);
  // The tab of the browser says what is in view.
  useEffect(() => {
    const was = document.title;
    const now = title || (inFront ? screenOf(core, inFront.spec, until)?.title : "") || FORMATIONS.find((x) => x.id === form)!.label;
    const mine = `${now} · The Core`;
    document.title = mine;
    // On another page the title is already that of the page.
    return () => void (document.title === mine && (document.title = was));
  }, [core, title, inFront, until, form]);

  useEffect(() => {
    if (!filming) return;
    const t = setTimeout(() => recording.current?.stop(), LONGEST * 1000);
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
  }, [playing, year, range]);

  // ---------------------------------------------------------------------------------------------- keys
  const jump = useRef(0);
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "`" && e.ctrlKey && !told) {
        e.preventDefault();
        shell.setOpen(!shell.open);
        input.current?.focus();
        return;
      }
      if (told || e.ctrlKey || e.metaKey || e.altKey || typing(e.target) || document.querySelector("dialog[open]")) return;
      // "g" starts a jump to another page (command menu); the key after it is not ours.
      if (e.key === "g") {
        jump.current = Date.now();
        return;
      }
      if (Date.now() - jump.current < 1200) return;
      if (!keys && e.key !== "Escape") return;
      const button = e.target instanceof HTMLElement && e.target.matches("button, a, summary, input");
      const f = FORMATIONS[e.key === "0" ? 9 : Number(e.key) - 1];
      if (f) setForm(f.id);
      else if (e.key === "`") {
        e.preventDefault();
        input.current?.focus();
      } else if (e.key === "Escape") { if (framing) setFraming(false); else release(); }
      else if (e.key === "Backspace") back();
      else if (e.key === " " && !button) {
        e.preventDefault();
        setPlaying((p) => !p);
      } else if (e.key === "v") setGallery(true);
      else if (e.key === "," || e.key === ".") setForm((now) => { const at = FORMATIONS.findIndex((x) => x.id === now); return FORMATIONS[(at + (e.key === "," ? FORMATIONS.length - 1 : 1)) % FORMATIONS.length].id; });
      else if (e.key === "d") drift();
      else if (e.key === "c") setBy(COLOR_BY[(COLOR_BY.findIndex((x) => x.id === by) + 1) % COLOR_BY.length].id);
      else if (e.key === "e") setFraming(!framing);
      else if (e.key === "h") setBare((b) => !b);
      else if (e.key === "p") pinThis();
      else if (e.key === "b") toggleView({ is: "board" });
      else if (e.key === "t") {
        // The table opens with its search in focus; the key must not end up in it.
        e.preventDefault();
        tabulate();
      }
      else if (e.key === "o") frame();
      else if (e.key === "s") tell();
      else if (e.key === "i") setAlone((x) => !x);
      else if (e.key === "f") full();
      else if (e.key === "w") {
        e.preventDefault();
        showMenu(!leftOn || tab !== "screens");
      } else if (e.key === "x") setWindows((d) => (shown(d).length ? lowerAll(d) : raiseAll(d)));
      else if (e.key === "a") setWindows((d) => arrange(d, d.list.some((w) => w.at) ? d.way : WAYS[(WAYS.findIndex(([w]) => w === d.way) + 1) % WAYS.length][0]));
      else if (e.key === "[" || e.key === "]") setWindows((d) => cycle(d, e.key === "["));
      else if (e.key === "z") setWindows((d) => { const w = front(d); return w ? fill(d, w.id) : d; });
      else if (e.key === "q") setWindows((d) => { const w = front(d); return w ? closeWindow(d, w.id) : d; });
      else if (e.key === "u") setWindows(reopen);
      else if (e.key === "r") home();
      else if (e.key === "n") openNear();
      else if (e.target === document.body && renderer.current) {
        // Nothing holds the focus: the arrows turn the picture, plus and minus change the distance.
        const cam = renderer.current.camera;
        const turn = { ArrowLeft: [-0.16, 0], ArrowRight: [0.16, 0], ArrowUp: [0, 0.12], ArrowDown: [0, -0.12] }[e.key];
        if (turn) {
          cam.yaw += turn[0];
          cam.pitch = Math.min(1.5, Math.max(-1.5, cam.pitch + turn[1]));
        } else if (e.key === "+" || e.key === "=" || e.key === "-") {
          closer(e.key === "-" ? 1.25 : 0.8);
        } else return;
        e.preventDefault();
        renderer.current.wake();
      }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  });

  // ---------------------------------------------------------------------------------------------- desk
  const closeMenu = useCallback(() => setMenu(null), []);
  const shared = useMemo(() => ({ core, seen, open: openAny, record: recordAny, run, point }), [core, seen, openAny, recordAny, run, point]);
  const f = FORMATIONS.find((x) => x.id === form)!;
  const upTo = raceDay == null ? null : fmtDate(isoDay(raceDay));
  const file = manual ? <Manual core={core} run={run} keys={keys} setKeys={setKeys} />
    : board ? <BoardView {...shared} list={resolve(core, pins)} set={pin} clear={() => setPins([])} />
    : record ? <RecordFile {...shared} refTo={record} />
    : answer ? <AnswerFile {...shared} a={answer.a} line={answer.line} />
    : signal ? null
    : picked ? <PickFile key={picked.id} core={core} p={picked} light={tone === "light"} open={open} point={point} narrow={(l) => choose(keepPick(core, l, []))} compare={(l) => openScreen({ id: "compare", keys: l.map((n) => nodeKey(core.nodes[n])), ...(core.nodes[l[0]].k === "team" ? { opt: { of: "teams" } } : {}) })} />
    : selected >= 0 ? <Dossier key={selected} {...shared} i={selected} season={kept_} archiveOwn={archiveOwn} noted={noted?.id ?? null} note={(n) => setLit(noted?.id === n.id ? null : { of: inView, n })} />
    : null;
  const live = !file && !signal && today != null;
  const says = manual ? "Manual" : board ? "Board" : record ? `Record of ${core.sets[record[0]].label}` : answer ? `${answer.a.title}. ${answer.a.lead ?? answer.a.value ?? ""}` : signal ? signal.text : picked ? `Selection: ${pickTitle(picked)}` : selected >= 0 ? `File on ${core.nodes[selected].n}` : "Findings";
  /** Everything that narrows the picture, each with a way out. */
  const chips = [
    ...(title && !noted ? [["view", title]] : []),
    ...(noted ? [["note", `${core.nodes[selected].n}: ${noted.title}`]] : []),
    ...(alone ? [["alone", "Isolated"]] : []),
    ...(part != null ? [["year", `Only ${part}`]] : []),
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
    <div ref={stage} className={clsx("core-stage", wideOpen && "is-bare", told && "is-show", many && "has-windows", framing && "is-framing", leftOn && "has-left", rightOn && "has-right")} data-sheet={sheet ?? undefined} data-arena={inArena || !!field || undefined} style={{ ...(shell.open && { "--term": `${tall}dvh` }), ...(tones && { "--side-a": tones[tone][0], "--side-b": tones[tone][1] }) } as CSSProperties}>
      <h1 className="sr-only">The Core: {core.career.name}</h1>
      <canvas ref={canvas} className="core-canvas" aria-hidden />
      <canvas ref={marks} className="core-canvas pointer-events-none" aria-hidden />
      {field && <FieldView key={scene!.id} keep={gradeOf(style).keep} core={core} field={field} own={core.career.playerTeam ?? -1} reel={reel} still={pace !== "live"} canvas={arena} />}
      {duel && inArena && <Arena keep={gradeOf(style).keep} core={core} run={duel} reel={reel} rounds={scene?.duel?.rounds ?? duel.steps.length} room={room} canvas={arena} />}
      <div ref={boxed} hidden className="core-frame" aria-hidden />
      {!drawn && <p className="core-nogl">This browser has no WebGL 2, so the picture is missing. The index, the files and the console work all the same.</p>}

      {!told && !sharing && !chips.length && <p key={form} className="core-caption"><b>{f.label}</b><span>{f.reads}</span></p>}
      {!told && !sharing && <DepthGauge sayRef={gauge} zoom={closer} home={home} />}
      <div className="core-top">
        <ShapeBar core={core} layout={layout} form={form} by={by} light={tone === "light"} choose={setForm} all={() => setGallery(true)} />
        {chips.length > 0 ? (
          <ul className="core-chips" aria-label="In view">
            {chips.map(([id, label]) => (
              <li key={id}><button type="button" onClick={() => drop(id)} title="Let go"><span>{label}</span><X aria-hidden className="size-3.5 shrink-0" /><span className="sr-only">, let go</span></button></li>
            ))}
          </ul>
        ) : null}
        {form === "space" && !told && (
          <div role="group" aria-label="Axes" className="core-axes">
            {axes.map((a, k) => (
              <label key={k} title={axis(a).says}><span>{["Across", "Up", "Deep"][k]}</span>
                <select value={a} onChange={(e) => { const v = e.target.value as AxisId; setAxes(axes.map((x, q) => (q === k ? v : x === v ? a : x)) as Axes); }}>{AXES.map((x) => <option key={x.id} value={x.id}>{x.label}</option>)}</select>
              </label>
            ))}
          </div>
        )}
        {sample && !told && <p className="core-reads">{sample[0] === sample[1] ? `All ${sample[1].toLocaleString("en-GB")} results.` : `${sample[0].toLocaleString("en-GB")} of ${sample[1].toLocaleString("en-GB")} results have all three values.`} The lines follow each driver.</p>}
      </div>

      {sharing && renderer.current && <ShareStudio core={core} about={sharing.node} renderer={renderer.current} paper={tone === "light"} form={form} setForm={setForm} by={by} setBy={setBy} frame={sit} light={setSharing} close={endShare} />}
      {gallery && <ShapeGallery core={core} layout={layout} form={form} by={by} light={tone === "light"} pick={setForm} play={() => { setGallery(false); tell(undefined, undefined, true); }} ambient={() => { setGallery(false); tell(undefined, undefined, true, true); }} close={() => setGallery(false)} />}
      {wm.state.list.length > 0 && !wideOpen && (
        <>
          <WindowBar core={core} state={wm.state} set={setWindows} until={until} arrange={(w) => setWindows((d) => arrange(d, w))} closeAll={() => { setWindows(closeAll); setLamp(false); }} clear={() => setWindows(lowerAll)} more={() => showMenu(true)}>
            {many && <span className="core-bar-chips">{chips.filter(([id]) => id !== "view").map(([id, label]) => <button key={id} type="button" className="core-chip" title="Let go" onClick={() => drop(id)}>{label}<X aria-hidden className="size-3" /><span className="sr-only">, let go</span></button>)}</span>}
            {many && <label className="core-way max-lg:hidden" title="Shape of the Core (1 to 0)"><span className="sr-only">Formation</span><select value={form} onChange={(e) => setForm(e.target.value as FormationId)}>{FORMATIONS.map((x) => <option key={x.id} value={x.id}>{x.label}</option>)}</select></label>}
          </WindowBar>
          <WindowArea core={core} state={wm.state} set={setWindows} until={until} open={openAny} record={recordAny} point={point} say={say} openScreen={openScreen} covers={covers} />
        </>
      )}

      <section aria-label="Index" className="core-side is-left">
        <header>
          <div role="tablist" aria-label="Index" className="flex self-stretch">
            <button type="button" role="tab" className="core-tab" aria-selected={tab === "screens"} onClick={() => setTab("screens")}>Windows</button>
            <button type="button" role="tab" className="core-tab" aria-selected={tab === "things"} onClick={() => setTab("things")}>Things</button>
          </div>
          <button type="button" className="core-tool ml-auto" aria-label="Close the index" onClick={() => showLeft()}><X className="size-4" /></button>
        </header>
        <div className="core-scroll" key={tab}>
          {tab === "screens" ? (
            <ScreenMenu core={core} state={wm.state} openScreen={openScreen} desk={(n) => { say(shell.desk(n)); setLamp(true); if (!wideWindow()) setSheet(null); }} kept={wm.kept} keepAs={(n) => run(`keep as ${n}`)} forget={(n) => run(`forget ${n}`)} />
          ) : (
            <>
              <div className="core-mapped">
                <p><b>{opened}</b> of {things.toLocaleString("en-GB")} things opened</p>
                <span aria-hidden><i style={{ width: `${(opened / Math.max(1, things)) * 100}%` }} /></span>
                <button type="button" onClick={drift}><Shuffle aria-hidden className="size-3.5" /> Drift to an unopened one</button>
              </div>
              <IndexTree {...shared} off={off} toggle={toggle} />
            </>
          )}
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
          {(core.nodes[selected]?.k === "driver" || core.nodes[selected]?.k === "team") && <FollowButton tool who={whoOf(core, selected)} />}
          {(selected >= 0 || signal?.line || (answer && answer.a.kind !== "miss")) && <button type="button" className="core-tool" title="As a window over the Core, with charts and tables (O)" onClick={frame}><AppWindow aria-hidden className="size-3.5" /> Window</button>}
          {refs.length > 0 && <button type="button" className={clsx("core-tool", !pinKey && "ml-auto")} title="Every record behind it, with every field (T)" onClick={tabulate}><Table2 aria-hidden className="size-3.5" /> Table</button>}
          {(file || signal || chips.length > 0) && <button type="button" className={clsx("core-tool", !pinKey && !refs.length && "ml-auto")} title="Let go of everything (Esc)" onClick={release}><X aria-hidden className="size-3.5" /> Clear</button>}
          <button type="button" className="core-tool lg:hidden" aria-label="Close" onClick={() => setSheet(null)}><X className="size-4" /></button>
        </header>
        <div className="core-scroll" key={signal ? "" : inView}>
          {upTo && !manual && !board && !live && <p className="core-note is-warn mb-3">{part != null ? `The picture shows the dated records of ${part} only.` : `The picture stands at ${upTo}.`} What is written here covers the whole career.</p>}
          {live ? <Live core={core} at={today} light={tone === "light"} open={open} point={point} /> : file ?? <SignalList list={found} active={signal?.id ?? null} lit={thought?.id} show={(s) => (signal?.id === s.id ? back() : go([{ is: "signal", s }], "push"))} />}
        </div>
      </section>

      {duel && !scene && !buried && !sharing && (
        <>
          <p className="sr-only">{sayRun(duel)}</p>
          <ArenaBar core={inCore} setCore={setInCore} run={duel} reel={reel} rounds={duel.steps.length} seek={seek} playing={!held} play={again} heard={heard} setHeard={setHeard} still={pace !== "live" || !turning} />
        </>
      )}
      {live && !told && <div className="core-float"><Live core={core} at={today} light={tone === "light"} brief /></div>}
      {thought && !told && (
        <button type="button" className="core-thought" onClick={() => (thought.own ? open(thought.nodes[0]) : go([{ is: "signal", s: thought }], "push"))}>
          <span>{thought.title}</span><b>{thought.value}</b><em>{thought.text}{thought.why && <small>{thought.why}</small>}</em>
        </button>
      )}
      {told && <Show lands={lands} heard={heard} setHeard={setHeard} ambient={told.ambient} reel={reel} scenes={scenes} at={told.at} playing={told.playing} still={pace !== "live"} look={style} setLook={setStyle} name={(i) => core.nodes[i].n} who={whose} go={(at) => { setForm(scenes[at].form); setTold({ ...told, at }); }} setPlaying={(playing) => setTold({ ...told, playing })} close={endShow} seek={seek} />}
      {tuning && (
        <section className="core-tune" aria-label="Tune the picture">
          <span role="group" aria-label="Styles" className="core-styles">{STYLES.map((x) => <button key={x.id} type="button" aria-pressed={TUNES.every(([k]) => tune[k] === x.tune[k])} onClick={() => setTune(x.tune)}>{x.label}</button>)}</span>
          <span role="group" aria-label="From close up" className="core-styles">{DETAILS.map((x) => <button key={x.id} type="button" title={x.says} aria-pressed={detail === x.id} onClick={() => setDetail(x.id)}>{x.label}</button>)}</span>
          <FilmLook look={style} set={setStyle} />
          {TUNES.map(([k, label, max]) => (
            <label key={k}><span>{label}</span><input type="range" min={0} max={max} step={0.05} value={tune[k]} onChange={(e) => setTune({ ...tune, [k]: Number(e.target.value) })} /><span className="core-val">{Math.round(tune[k] * 100)}%</span></label>
          ))}
          <span className="flex justify-between"><button type="button" className="core-tool" onClick={() => setTune(PLAIN)}>As it was</button><button type="button" className="core-tool" onClick={() => setTuning(false)}>Done</button></span>
        </section>
      )}

      {menu && <PointMenu at={menu} close={closeMenu} />}
      <div className={clsx("core-deck", shell.open && "has-terminal")}>
        {shell.open && <Terminal core={core} log={shell.log} run={run} open={openAny} point={point} close={() => shell.setOpen(false)} tall={tall} setTall={setTall} />}
        <div className="core-status">
          <span className="core-legend">
            {by === "finish" ? PLACE_COLOR[tone].map(([label, c]) => <span key={label}><i style={{ background: c }} />{label}</span>) : by === "season" ? yearsOf(core).slice(-8).map((y) => <span key={y}><i style={{ background: yearColor(yearsOf(core).indexOf(y)) }} />{y}</span>) : by === "family" ? (["track", "people", "money", "factory", ...(before && core.sets.some((s) => s.family === "before") ? ["before"] : [])] as Family[]).map((x) => <span key={x}><i style={{ background: FAMILY_COLOR[tone][x] }} />{FAMILY_LABEL[x]}</span>) : <span className="core-cars">{cars.map((t) => <button key={t} type="button" title={core.nodes[t].n} aria-label={core.nodes[t].n} style={{ backgroundColor: (tone === "light" ? onLight : onDark)(core.nodes[t].c) }} onPointerEnter={() => point(t)} onPointerLeave={() => point(null)} onClick={() => open(t)} />)}<span>Constructors, by points</span></span>}
          </span>
          <button ref={nearest} type="button" hidden className="core-near" title="Open what is in focus (N)" onClick={openNear}><i aria-hidden />Near <b /></button>
          <span ref={sees} className="core-sees" />
          <span ref={felt} className="core-beat" title="The Core beats once for every finished race, from the first to the newest" />
          <span role="status" className="ml-auto truncate">{filming ? <span className="core-rec">Recording</span> : notice ? <span key={notice.id} className="text-fg">{notice.text}</span> : null}</span>
          {!filming && !notice && <span className="whitespace-nowrap">{now <= 1 ? <>up to {upTo} <button type="button" className="core-tool text-accent" onClick={() => { setPlaying(false); setNow(2); }}>{part == null ? "Today" : year != null ? `All of ${year}` : "All of this part"}</button></> : `${core.total.toLocaleString("en-GB")} records`}</span>}
          <span className="flex">
            <button type="button" className="core-tool sm:hidden" aria-label={`Board, ${pins.length} pinned`} aria-pressed={board} onClick={() => toggleView({ is: "board" })}><PinIcon className="size-3.5" /></button>
            <button type="button" className="core-tool sm:hidden" aria-label="Manual" aria-pressed={manual} onClick={() => toggleView({ is: "manual" })}><ScrollText className="size-3.5" /></button>
            <label className="core-way" title="Colours of the points (C)"><span className="sr-only">Colours</span><select value={by} onChange={(e) => setBy(e.target.value as ColorBy)}>{COLOR_BY.map((x) => <option key={x.id} value={x.id}>{x.label}</option>)}</select></label>
            <button type="button" className="core-tool" aria-pressed={framing} aria-label={framing ? "Stop selecting" : "Select with a frame"} title="Select with a frame (E), or hold Ctrl and drag" onClick={() => setFraming(!framing)}><BoxSelect className="size-3.5" /></button>
            <button type="button" className="core-tool" aria-pressed={!turning} aria-label={turning ? "Hold the picture still" : "Let the picture move"} title={turning ? "Hold the picture still" : "Let the picture move"} onClick={() => setTurning(!turning)}>{turning ? <CirclePause className="size-3.5" /> : <CirclePlay className="size-3.5" />}</button>
            <span className="core-zoom max-sm:hidden">
              <button type="button" className="core-tool" aria-label="Step back" title="Step back (-)" onClick={() => closer(1.4)}><Minus className="size-3.5" /></button>
              <output ref={depth} title="How close the camera is. The closer, the more is written beside the points">×1.0</output>
              <button type="button" className="core-tool" aria-label="Come closer" title="Come closer (+), or turn the wheel over a place" onClick={() => closer(0.7)}><Plus className="size-3.5" /></button>
            </span>
            <button type="button" className="core-tool" aria-label="Bring the view back" title="Bring the view back (R)" onClick={home}><RotateCcw className="size-3.5" /></button>
            <button type="button" className="core-tool" aria-pressed={bare} aria-label={bare ? "Show the panels" : "Hide the panels"} title="Panels (H)" onClick={() => setBare(!bare)}>{bare ? <Eye className="size-3.5" /> : <EyeOff className="size-3.5" />}</button>
            <button type="button" className="core-tool max-sm:hidden" aria-expanded={tuning} aria-label="Tune the picture" title="Tune the picture" onClick={() => setTuning(!tuning)}><SlidersHorizontal className="size-3.5" /></button>
            <button type="button" className="core-tool" aria-label="Save as picture" title="Save as picture" onClick={shoot}><Camera className="size-3.5" /></button>
            <button type="button" className={clsx("core-tool max-sm:hidden", filming && "text-loss")} aria-pressed={filming} aria-label={filming ? "End the video and save it" : "Record a video"} title={filming ? "End the video and save it" : "Record a video"} onClick={shootFilm}><Video className="size-3.5" /></button>
            <button type="button" className="core-tool max-sm:hidden" aria-label="Full screen" title="Full screen (F)" onClick={full}><Maximize className="size-3.5" /></button>
          </span>
        </div>
        <div className="flex items-stretch gap-px">
          <button type="button" className="core-play" aria-label={playing ? "Stop the replay" : "Replay the career"} title="Replay (Space)" onClick={() => setPlaying(!playing)}>{playing ? <Pause className="size-4" /> : <Play className="size-4" />}</button>
          <Timeline core={core} point={point} now={now} span={part == null ? null : span} year={year} setRange={showRange} setYear={(y) => showYear(y === year ? null : y)} setNow={(t) => { setPlaying(false); setNow(t); if (span && (t < span[0] || t > span[1])) { setYear(null); setRange(null); } }} />
          <button type="button" className="core-play core-tell" title="The career as a guided show (S)" onClick={() => tell()}><Clapperboard aria-hidden className="size-4" /><span className="max-sm:sr-only">Show</span></button>
          <button type="button" className="core-play core-tell" title="A picture of your Core with your career on it, and a link others can compare with" onClick={() => share(selected)}><Share2 aria-hidden className="size-4" /><span className="max-sm:sr-only">Share</span></button>
        </div>
        <div className="flex items-stretch gap-px">
          <button type="button" className="core-play core-tell" aria-expanded={beside ? leftOn : sheet === "index"} title="Windows and things (W)" onClick={showLeft}><PanelLeft aria-hidden className="size-4" /><span className="max-sm:sr-only">Windows</span></button>
          <Console core={core} run={run} past={shell.lines} macros={shell.macros} kept={wm.kept} inputRef={input} terminal={() => shell.setOpen(!shell.open)} />
          <button type="button" className="core-play" aria-label="Terminal" title="Terminal: every line with its answer (Ctrl and `)" aria-expanded={shell.open} onClick={() => { shell.setOpen(!shell.open); input.current?.focus(); }}><SquareTerminal className="size-4" /></button>
          <button type="button" className="core-play core-pins max-sm:hidden" aria-label={`Board, ${pins.length} pinned`} title="Board (B)" aria-pressed={board} onClick={() => toggleView({ is: "board" })}><PinIcon className="size-4" />{pins.length > 0 && <b aria-hidden>{pins.length}</b>}</button>
          <button type="button" className="core-play max-sm:hidden" aria-label="Manual" title="Manual" aria-pressed={manual} onClick={() => toggleView({ is: "manual" })}><ScrollText className="size-4" /></button>
          <button type="button" className="core-play core-tell" aria-expanded={beside ? rightOn : sheet === "file"} title="File, findings and championship" onClick={showRight}><span className="max-lg:hidden">{views.length ? "File" : "Findings"}</span><span className="lg:hidden">File</span><PanelRight aria-hidden className="size-4 max-sm:hidden" /></button>
        </div>
      </div>
    </div>
  );
}
