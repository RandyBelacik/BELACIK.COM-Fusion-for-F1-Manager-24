"use client";

import { ArrowRight, ClipboardCopy, Download, Image as Picture, Plus, Send, Share2, X } from "lucide-react";
import Link from "next/link";
import { type CSSProperties, type FormEvent, useCallback, useEffect, useMemo, useRef, useState } from "react";
import { inkNow } from "@/components/stage/canvas";
import { ColdLight } from "@/components/stage/cold-light";
import { ShareLight } from "@/components/stage/share-light";
import { teamColor } from "@/lib/color";
import type { Core } from "@/lib/core/model";
import { DASH, fmtDate, fmtNumber, fmtPoints } from "@/lib/format";
import { codesIn, differences, duelOf, MOST_CARDS, resultText, sameCard, verdict } from "@/lib/share/beside";
import { cardOf, pack, type ShareCard, statsOf, unpack, yearsOf } from "@/lib/share/card";
import { cardIn } from "@/lib/share/png";
import type { Choice } from "@/lib/share/own";
import { Figures, Seasons } from "./figures";
import { Lines } from "./lines";
import { resultFile, SIZES, type Size } from "./picture";
import { coloursOf, readsOf, sceneOf } from "./scene";

type Sent = { code: string; card: ShareCard };
/** What the address held. `none`: nothing. `broken`: something that is not a whole card. */
type Read = { state: "reading" | "none" | "broken" | "here"; sent: Sent[] };
type Own = { state: "asking" | "none" | "failed" } | { state: "here"; core: Core; teams: Choice[]; drivers: Choice[]; /** The card that was sent is one of this career. */ yours: boolean };

const races = (n: number) => (n === 1 ? "1 race" : `${n} races`);
const readAll = async (codes: string[]): Promise<Sent[]> => (await Promise.all(codes.map(async (code) => ({ code, card: await unpack(code) })))).filter((x): x is Sent => x.card != null);

export function ShareView({ demo }: { demo: () => Promise<void> }) {
  const [read, setRead] = useState<Read>({ state: "reading", sent: [] });
  const [own, setOwn] = useState<Own>({ state: "asking" });
  const [node, setNode] = useState<number | null>(null);
  const [upTo, setUpTo] = useState<number | null>(null);
  const [said, setSaid] = useState("");
  const [over, setOver] = useState(false);
  const say = useCallback((text: string) => { setSaid(""); requestAnimationFrame(() => setSaid(text)); }, []);

  // The card is in the part of the address that stays in the browser.
  useEffect(() => {
    let last = 0;
    const look = async () => {
      const turn = ++last;
      const codes = codesIn(location.hash.slice(1));
      const sent = await readAll(codes);
      if (turn !== last) return;
      setUpTo(null);
      setRead({ state: !codes.length ? "none" : sent.length ? "here" : "broken", sent });
      if (sent.length && sent.length < codes.length) say("One of the careers in the link was cut off and is left out.");
    };
    void look();
    const heard = () => void look();
    window.addEventListener("hashchange", heard);
    return () => { last = -1; window.removeEventListener("hashchange", heard); };
  }, [say]);

  // The own career is asked for once, after the card is on the screen. The question says nothing about the card.
  const first = read.sent[0]?.card;
  const asked = useRef(false);
  useEffect(() => {
    if (!first || asked.current) return;
    asked.current = true;
    void (async () => {
      try {
        const [{ graphFor }, { choicesOf, madeHere, ownFor }] = await Promise.all([import("@/components/core/graph"), import("@/lib/share/own")]);
        const core = await graphFor(null);
        const yours = madeHere(core, first, sameCard);
        setOwn({ state: "here", core, yours, ...choicesOf(core) });
        if (!yours) setNode(ownFor(core, first));
      } catch (e) { setOwn({ state: e instanceof Error && e.message === "404" ? "none" : "failed" }); }
    })();
  }, [first]);

  const mine = useMemo(() => (own.state === "here" && node != null ? cardOf(own.core, node) : null), [own, node]);
  const cards = useMemo(() => [...read.sent.map((s) => s.card), ...(mine ? [mine] : [])].slice(0, MOST_CARDS), [read, mine]);

  /** More careers beside those that are here. The address keeps them, so that a reload or a copied link shows them all. */
  const add = useCallback(async (codes: string[], from: "link" | "picture"): Promise<boolean> => {
    const sent = await readAll(codes);
    if (!sent.length) { say(from === "link" ? "This link is not complete. Copy it once more, all of it." : "The career in this picture cannot be read. Ask for the link."); return false; }
    const room = MOST_CARDS - (mine ? 1 : 0);
    const fresh = sent.filter((s) => !read.sent.some((x) => sameCard(x.card, s.card)));
    if (!fresh.length) { say("This career is already here."); return false; }
    setSaid("");
    if (read.sent.length + fresh.length > room) say(`Up to ${MOST_CARDS} careers fit beside each other. Take one away first.`);
    const all = [...read.sent, ...fresh].slice(0, room);
    history.replaceState(null, "", `#${all.map((s) => s.code).join(".")}`);
    setUpTo(null);
    setRead({ state: "here", sent: all });
    return true;
  }, [mine, read, say]);
  const drop = (i: number) => {
    const all = read.sent.filter((_, k) => k !== i);
    history.replaceState(null, "", all.length ? `#${all.map((s) => s.code).join(".")}` : location.pathname);
    setUpTo(null);
    setRead({ state: all.length ? "here" : "none", sent: all });
  };
  const file = useCallback(async (f: File | undefined) => {
    if (!f) return;
    if (f.size > 40_000_000) return say("This file is too large to be a picture of Fusion.");
    const code = cardIn(new Uint8Array(await f.arrayBuffer()));
    if (code) await add(codesIn(code), "picture");
    else say(f.type === "image/png" ? "There is no career in this picture. Many chat apps take it out on the way, so ask for the link instead." : "Only a PNG made by Fusion carries a career. Ask for the link instead.");
  }, [add, say]);

  // A link can be pasted and a picture dropped anywhere on the page.
  useEffect(() => {
    const paste = (e: ClipboardEvent) => {
      const f = e.clipboardData?.files[0];
      if (f) { e.preventDefault(); return void file(f); }
      if (e.target instanceof HTMLInputElement && e.target.type === "text") return;
      // Any other text that is pasted is none of our business.
      const text = e.clipboardData?.getData("text") ?? "";
      if (/#[\w-]{20,}|^\s*[\w.-]{60,}\s*$/.test(text)) void add(codesIn(text), "link");
    };
    const has = (e: DragEvent) => !!e.dataTransfer?.types.some((t) => t === "Files" || t === "text/uri-list");
    const drag = (e: DragEvent) => { if (has(e)) { e.preventDefault(); setOver(true); } };
    const leave = (e: DragEvent) => { if (!e.relatedTarget) setOver(false); };
    const dropped = (e: DragEvent) => {
      if (!has(e)) return;
      e.preventDefault(); setOver(false);
      const f = e.dataTransfer!.files[0];
      if (f) void file(f); else void add(codesIn(e.dataTransfer!.getData("text/uri-list")), "link");
    };
    window.addEventListener("paste", paste); window.addEventListener("dragover", drag); window.addEventListener("dragleave", leave); window.addEventListener("drop", dropped);
    return () => { window.removeEventListener("paste", paste); window.removeEventListener("dragover", drag); window.removeEventListener("dragleave", leave); window.removeEventListener("drop", dropped); };
  }, [add, file]);

  const note = <p role="status" className="share-said">{said}</p>;
  const veil = over && <div className="share-over"><p>Drop it here</p><span>A picture made by Fusion, or a link</span></div>;
  const field = <Field add={(text) => add(codesIn(text), "link")} file={file} />;

  if (read.state === "reading") return <section className="shared is-empty" aria-busy><p className="sr-only">Reading the link</p></section>;
  if (read.state !== "here") {
    const lost = read.state === "broken";
    return (
      <>
        <section className="shared is-empty">
          <ColdLight lost={lost} />
          <div className="shared-words">
            <p className="shared-kicker">{lost ? "Nothing to show" : "F1 Manager 24"}</p>
            <h1 className="shared-name" style={{ "--n": 8 } as CSSProperties}>{lost ? "This link is not complete" : "Two careers side by side"}</h1>
            <p className="shared-text">
              {lost ? "A career travels in the link itself, and some apps cut a long link off. Copy it once more, all of it, and paste it here. The picture that came with it works too." : "Somebody sends you their career as a link or as a picture. Open it here and your own stands beside it, race by race."}
            </p>
            {field}
            {note}
            <div className="shared-row"><Link href="/core?share=1" className="share-act">Share your own career <ArrowRight aria-hidden /></Link></div>
          </div>
        </section>
        {veil}
      </>
    );
  }

  const longest = Math.max(...cards.map((c) => c.races.length));
  const shortest = Math.min(...cards.map((c) => c.races.length));
  const n = Math.min(upTo ?? (cards.length > 1 ? shortest : longest), longest);
  const all = { cards, n, own, node, setNode, drop, sent: read.sent.length, mine };
  return (
    <>
      <Opening key={cards.length} {...all} />
      <Scrub n={n} shortest={shortest} longest={longest} many={cards.length > 1} choose={setUpTo} />
      <Below {...all} code={(i) => read.sent[i]?.code} choose={setUpTo} say={say} demo={demo} field={cards.length < MOST_CARDS ? field : null} note={note} />
      {veil}
    </>
  );
}

/** A place for a link, and one for a picture. */
function Field({ add, file }: { add: (text: string) => Promise<boolean>; file: (f: File | undefined) => Promise<void> }) {
  const [text, setText] = useState("");
  const send = async (e: FormEvent) => { e.preventDefault(); if (text.trim() && (await add(text))) setText(""); };
  return (
    <form className="share-field" onSubmit={send}>
      <label>
        <span className="sr-only">Link to a career</span>
        <input type="text" inputMode="url" autoComplete="off" spellCheck={false} placeholder="Paste a link" value={text} onChange={(e) => setText(e.target.value)} />
      </label>
      <button type="submit" className="share-act" disabled={!text.trim()}>Open</button>
      <label className="share-act is-quiet"><Picture aria-hidden /> Choose or drop a picture<input type="file" accept="image/png" className="sr-only" onChange={(e) => { void file(e.target.files?.[0]); e.target.value = ""; }} /></label>
    </form>
  );
}

type Shown = { cards: ShareCard[]; n: number; own: Own; node: number | null; setNode: (n: number | null) => void; drop: (i: number) => void; /** How many of the cards were sent; the own one comes after them. */ sent: number; mine: ShareCard | null };

const size = (name: string) => ({ "--n": Math.max(4, ...name.split(/\s+/).map((w) => w.length)), "--all": name.length }) as CSSProperties;

function Opening({ cards, n, own, node, setNode, drop, sent, mine }: Shown) {
  const colours = useMemo(() => coloursOf(cards), [cards]);
  const scene = useMemo(() => sceneOf(cards, colours, n), [cards, colours, n]);
  const stats = cards.map((c) => statsOf(c, n));
  const whose = own.state === "here" && mine && (
    <label className="share-pick">
      <span aria-hidden>Change</span>
      <select aria-label="Whom of your career to put here" value={node ?? ""} onChange={(e) => setNode(Number(e.target.value))}>
        <optgroup label="Constructors">{own.teams.map((t) => <option key={t.node} value={t.node}>{t.name}</option>)}</optgroup>
        <optgroup label="Drivers">{own.drivers.map((t) => <option key={t.node} value={t.node}>{t.name}</option>)}</optgroup>
      </select>
    </label>
  );
  const line = (c: ShareCard, i: number) => (
    <p className="share-of">
      {i >= sent ? <b>Your career</b> : <bdi>{c.career === c.name ? (c.kind === "team" ? "Constructor" : "Driver") : c.career}</bdi>}
      <span>{yearsOf(c)}</span><span>{races(c.races.length)}</span>{c.demo && <span>Demo</span>}
    </p>
  );
  const away = (c: ShareCard, i: number) => cards.length > 1 && <button type="button" className="share-away" title="Take it away" aria-label={`Take ${c.name} away`} onClick={() => (i >= sent ? setNode(null) : drop(i))}><X aria-hidden /></button>;
  if (cards.length === 1) {
    const [c, s] = [cards[0], stats[0]];
    return (
      <header className="shared is-one" style={{ "--c": teamColor(colours[0]) } as CSSProperties}>
        <ShareLight data={scene} label={`${c.name}: ${races(c.races.length)} as loops of light, ${yearsOf(c)}. ${s.wins} won, best place ${s.best ? `P${s.best}` : "none"}.`} />
        <div className="shared-words">
          <p className="shared-kicker">{own.state === "here" && own.yours ? "Your career, as others see it" : "A career in F1 Manager 24"}</p>
          <h1 className="shared-name" style={size(c.name)}><bdi>{c.name}</bdi></h1>
          <p className="share-of">{c.career !== c.name && <bdi>{c.career}</bdi>}<span>{yearsOf(c)}</span><span>{races(c.races.length)}</span>{c.demo && <span>Demo</span>}</p>
          <dl className="shared-figures">
            {([["Points", fmtPoints(s.points)], ["Wins", fmtNumber(s.wins)], ["Podiums", fmtNumber(s.podiums)], ["Best finish", s.best ? `P${s.best}` : null]] as const).map(([k, v]) => v != null && <div key={k}><dt>{k}</dt><dd>{v}</dd></div>)}
          </dl>
          <p className="share-years">{c.seasons.slice(-8).map((x) => <span key={x.year} className={x.done && x.place === 1 ? "is-first" : undefined}>{x.year} <b>{x.place ? `P${x.place}` : DASH}</b></span>)}</p>
        </div>
        <p className="shared-reads">{readsOf(cards)}</p>
      </header>
    );
  }
  const two = cards.length === 2;
  const duel = two ? duelOf(cards[0], cards[1], n) : null;
  const even = stats.every((s) => s.races === stats[0].races);
  const last = duel?.changes.at(-1);
  const led = duel && (duel.changes.length ? `The lead changed hands ${duel.changes.length === 1 ? `once, after race ${last}` : `${duel.changes.length} times, last after race ${last}`}.` : duel.led[0] || duel.led[1] ? "The lead never changed hands." : "Neither has scored yet.");
  return (
    <header className={two ? "shared is-two" : "shared is-many"}>
      <ShareLight data={scene} label={`${cards.map((c, i) => `${c.name}, ${fmtPoints(stats[i].points)} points`).join("; ")}. ${two ? led : ""}`} />
      <h1 className="sr-only">{cards.map((c) => c.name).join(" against ")}</h1>
      <ul className="shared-sides">
        {cards.map((c, i) => (
          <li key={i} style={{ "--c": teamColor(colours[i]) } as CSSProperties}>
            <div className="share-top">{line(c, i)}{i >= sent && whose}{away(c, i)}</div>
            <h2 className="shared-name" style={size(c.name)}><bdi>{c.name}</bdi></h2>
            <p className="share-score" style={{ "--digits": fmtPoints(stats[i].points).length } as CSSProperties}><b>{fmtPoints(stats[i].points)}</b> <span>{stats[i].points === 1 ? "point" : "points"}</span></p>
          </li>
        ))}
      </ul>
      <div className="share-verdict">
        {two && <p><b>{even ? verdict(cards, n, 24) : `${stats.map((s) => s.races).join(" and ")} races`}</b> <span>{even ? led : led?.replace(/\.$/, ` in the first ${duel!.gap.length}.`)}</span></p>}
        <p className="shared-reads">{readsOf(cards)}</p>
      </div>
    </header>
  );
}

/** How many races count. The line stays at the foot of the window, so that everything on the page can be watched while it moves. */
function Scrub({ n, shortest, longest, many, choose }: { n: number; shortest: number; longest: number; many: boolean; choose: (n: number | null) => void }) {
  if (longest < 2) return null;
  const says = many ? (n <= shortest ? (n === 1 ? "After the first race" : `After ${n} races each`) : n === longest ? "Whole careers" : `Up to race ${n}`) : n === longest ? `All ${n} races` : `After race ${n} of ${longest}`;
  return (
    <div className="share-scrub no-print">
      <p aria-hidden>{says}</p>
      <input id="share-races" type="range" min={1} max={longest} value={n} aria-label="How many races count" aria-valuetext={says} style={{ "--at": `${((n - 1) / (longest - 1)) * 100}%`, "--even": `${((shortest - 1) / (longest - 1)) * 100}%` } as CSSProperties} onChange={(e) => choose(Number(e.target.value))} />
      {many && shortest < longest ? (
        <span role="group" aria-label="How much is compared">
          <button type="button" aria-pressed={n === shortest} onClick={() => choose(shortest)}>Same number</button>
          <button type="button" aria-pressed={n === longest} onClick={() => choose(longest)}>Whole careers</button>
        </span>
      ) : <span><button type="button" disabled={n === longest} onClick={() => choose(null)}>All races</button></span>}
    </div>
  );
}

function Below({ cards, n, own, setNode, sent, mine, code, choose, say, demo, field, note }: Shown & { code: (i: number) => string | undefined; choose: (n: number) => void; say: (text: string) => void; demo: () => Promise<void>; field: React.ReactNode; note: React.ReactNode }) {
  const colours = useMemo(() => coloursOf(cards), [cards]);
  const box = useRef<HTMLDivElement>(null);
  const [size, setSize] = useState<Size>(SIZES[0]);
  const [canSend, setCanSend] = useState(false);
  useEffect(() => { const t = setTimeout(() => setCanSend(!!navigator.canShare?.({ files: [new File([""], "a.png", { type: "image/png" })] }))); return () => clearTimeout(t); }, []);
  const even = cards.every((c) => Math.min(n, c.races.length) === Math.min(n, cards[0].races.length));
  const says = cards.length === 1 ? (n === cards[0].races.length ? "of the whole career" : `after race ${n}`) : even ? (n === 1 ? "after the first race" : `after ${n} races each`) : `of ${cards.map((c) => races(Math.min(n, c.races.length))).join(" and ")}`;
  const made = async () => {
    const codes = await Promise.all(cards.map((c, i) => code(i) ?? pack(c)));
    return resultFile(size, cards, colours, codes, n, inkNow(box.current!), getComputedStyle(box.current!).getPropertyValue("--font-cut").trim() || "Archivo");
  };
  const save = async () => {
    const f = await made();
    if (!f) return say("The picture could not be made.");
    const a = document.createElement("a");
    a.href = URL.createObjectURL(f); a.download = f.name; a.click();
    setTimeout(() => URL.revokeObjectURL(a.href), 10_000);
    say(`Saved, ${size.w} by ${size.h} pixels.`);
  };
  const send = async () => {
    const f = await made();
    if (f) await navigator.share({ files: [f] }).catch((e: unknown) => { if (!(e instanceof DOMException && e.name === "AbortError")) say("Sharing did not work here. Save the picture instead."); });
  };
  const copy = async () => { try { await navigator.clipboard.writeText(resultText(cards, n)); say("Copied. Paste it into a chat."); } catch { say("This browser does not let a page copy. Save the picture instead."); } };
  const apart = differences(cards, n);
  const has = own.state === "here";
  return (
    <div ref={box} className="share-body">
      {cards.length === 1 && own.state !== "asking" && (
        <section className="share-call">
          {has ? (
            own.yours ? <><h2>This is your own career</h2><p>Send the link to somebody. They see this picture and can put theirs beside it.</p></>
              : <><h2>Put yours beside it</h2><p>{own.core.career.name} is open in this browser.</p></>
          ) : own.state === "none" ? <><h2>Put yours beside it</h2><p>There is no career in this browser yet. Load a save of F1 Manager 24 and both stand side by side. On a phone, look at the demo first.</p></>
            : <><h2>Your own career could not be read</h2><p>What was sent to you is not affected. Try again in a moment.</p></>}
          <div className="shared-row">
            {has && !own.yours && <Beside own={own} setNode={setNode} />}
            {!has && own.state === "none" && <><Link href="/data/import" className="share-act is-main">Load your own save</Link><form action={demo}><button className="share-act">Look at the demo</button></form></>}
          </div>
        </section>
      )}
      <section>
        <h2>{cards.length > 1 ? "Side by side" : "The career in figures"} <small>{says}</small></h2>
        {apart.length > 0 && <p className="share-apart">{apart.join(" ")}</p>}
        <Figures cards={cards} colours={colours} n={n} says={says} />
      </section>
      <section>
        <h2>Points race by race</h2>
        <Lines cards={cards} colours={colours} n={n} choose={choose} />
      </section>
      <section>
        <h2>Season by season</h2>
        <Seasons cards={cards} colours={colours} />
      </section>
      <section className="no-print">
        <h2>{cards.length > 1 ? "Take the result with you" : "Take it with you"}</h2>
        <div className="shared-row">
          <span role="group" aria-label="Shape of the picture" className="share-shape">{SIZES.map((s) => <button key={s.id} type="button" aria-pressed={s.id === size.id} onClick={() => setSize(s)}>{s.label}</button>)}</span>
          <button type="button" className="share-act is-main" onClick={save}><Download aria-hidden /> Save as picture</button>
          {canSend && <button type="button" className="share-act" onClick={send}><Share2 aria-hidden /> Share picture</button>}
          {cards.length > 1 && <button type="button" className="share-act" onClick={copy}><ClipboardCopy aria-hidden /> Copy result as text</button>}
          {has && <Link href="/core?share=1" className="share-act"><Send aria-hidden /> {own.yours ? "Share it again" : "Send mine back"}</Link>}
        </div>
      </section>
      {field && (
        <section className="no-print">
          <h2><Plus aria-hidden /> Another career</h2>
          <p className="share-text">Up to {MOST_CARDS} stand beside each other. Paste a link, or drop a picture made by Fusion anywhere on this page.</p>
          {field}
          {has && !mine && !(cards.length === 1 && !own.yours) && <div className="shared-row"><Beside own={own} setNode={setNode} /></div>}
        </section>
      )}
      {note}
      <p className="share-small">These figures come with the link. Fusion does not store them and cannot check them.{cards.slice(0, sent).some((c) => c.asOf) && ` State of the save: ${cards.slice(0, sent).map((c) => fmtDate(c.asOf)).join(", ")}.`}</p>
    </div>
  );
}

/** Whom of the own career to put beside the others. */
function Beside({ own, setNode }: { own: Extract<Own, { state: "here" }>; setNode: (n: number) => void }) {
  return (
    <label className="share-pick is-big">
      <span className="sr-only">Whom of your career to put beside it</span>
      <select value="" onChange={(e) => { if (e.target.value) setNode(Number(e.target.value)); }}>
        <option value="">Choose from your career</option>
        <optgroup label="Constructors">{own.teams.map((t) => <option key={t.node} value={t.node}>{t.name}</option>)}</optgroup>
        <optgroup label="Drivers">{own.drivers.map((t) => <option key={t.node} value={t.node}>{t.name}</option>)}</optgroup>
      </select>
    </label>
  );
}
