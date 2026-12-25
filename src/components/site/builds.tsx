"use client";

import { ChevronLeft, ChevronRight, X } from "lucide-react";
import { useEffect, useRef, useState, type ReactNode } from "react";
import { BuildsLight } from "@/components/stage/builds-light";
import { piecesOf, type ChangeKind, type Release } from "@/lib/changelog";

const KINDS: { id: ChangeKind; label: string }[] = [{ id: "added", label: "Added" }, { id: "changed", label: "Changed" }, { id: "fixed", label: "Fixed" }, { id: "removed", label: "Removed" }];
const Said = ({ text }: { text: string }) => piecesOf(text).map((x, i) => (x.as === "b" ? <strong key={i}>{x.text}</strong> : x.as === "em" ? <em key={i}>{x.text}</em> : x.as === "code" ? <code key={i}>{x.text}</code> : x.text));
const amount = (n: number) => `${n} ${n === 1 ? "change" : "changes"}`;
/** The address of a version on the page: its last build, such as `#build-0.1.413`. */
const markOf = (r: Release) => `#build-${r.build.split(" ").at(-1)}`;

/** The ring of all changes and the list of versions. Pressing either opens what exactly a version changed. */
export function Builds({ data, label, head, children }: { data: Release[]; label: string; /** Stands inside the ring. */ head: ReactNode; /** The page between the ring and the list. */ children: ReactNode }) {
  const [at, setAt] = useState(-1);
  const [only, setOnly] = useState<ChangeKind | null>(null);
  const box = useRef<HTMLDialogElement>(null);
  const body = useRef<HTMLDivElement>(null);
  const open = (i: number) => {
    if (!data[i]) return;
    setAt(i);
    setOnly(null);
    if (!box.current?.open) box.current?.showModal();
    body.current?.scrollTo(0, 0);
    history.replaceState(history.state, "", markOf(data[i]));
  };
  // A link to a version opens it, also when the address changes on the page.
  const opens = useRef(open);
  useEffect(() => { opens.current = open; });
  useEffect(() => {
    const read = () => { const i = data.findIndex((r) => markOf(r) === location.hash); if (i >= 0) opens.current(i); };
    read();
    window.addEventListener("hashchange", read);
    return () => window.removeEventListener("hashchange", read);
  }, [data]);
  const r = data[at];
  const count = (kind: ChangeKind, of = r) => of?.changes.filter((c) => c.kind === kind).length ?? 0;
  const most = Math.max(...data.map((x) => x.changes.length));
  return (
    <>
      <header className="site-art is-ring">
        <BuildsLight data={data} label={label} chosen={at} pick={open} />
        {head}
        <p className="site-reads">Every ray is a change, clockwise from the first build to this one, longer in a larger version. Press a version to read its changes. {KINDS.map((k) => <b key={k.id} data-kind={k.id}>{k.label}</b>)}</p>
      </header>
      {children}
      <section id="versions" className="land-in scroll-mt-6 pb-24">
        <h2 className="display border-t border-line pt-10 text-[1.625rem] font-extrabold leading-8">Versions</h2>
        <ol className="builds" reversed>
          {data.map((x, i) => (
            <li key={x.build}>
              <button type="button" aria-haspopup="dialog" onClick={() => open(i)}>
                <span className="num">{x.build}</span>
                <span className="builds-title">{x.title}</span>
                <span className="builds-bar" aria-hidden style={{ width: `${Math.max(3, Math.sqrt(x.changes.length / most) * 100)}%` }}>{KINDS.map((k) => (count(k.id, x) ? <i key={k.id} data-kind={k.id} style={{ flexGrow: count(k.id, x) }} /> : null))}</span>
                <span className="num">{amount(x.changes.length)}</span>
              </button>
            </li>
          )).reverse()}
        </ol>
      </section>
      <dialog
        ref={box} className="build-box" aria-labelledby="build-title"
        onClose={() => { setAt(-1); history.replaceState(history.state, "", location.pathname + location.search); }}
        onClick={(e) => { if (e.target === e.currentTarget) e.currentTarget.close(); }}
        onKeyDown={(e) => { const to = e.key === "ArrowLeft" ? at - 1 : e.key === "ArrowRight" ? at + 1 : -1; if (data[to]) { e.preventDefault(); open(to); } }}
      >
        {r && (
          <>
            <header>
              <div className="flex items-center gap-1">
                <p className="num mr-auto">Build {r.build}</p>
                <button type="button" disabled={at < 1} aria-label="Version before" title="Version before" onClick={() => open(at - 1)}><ChevronLeft className="size-4" /></button>
                <button type="button" disabled={at >= data.length - 1} aria-label="Next version" title="Next version" onClick={() => open(at + 1)}><ChevronRight className="size-4" /></button>
                <button type="button" aria-label="Close" onClick={() => box.current?.close()}><X className="size-4" /></button>
              </div>
              <h2 id="build-title">{r.title}</h2>
              <div role="group" aria-label="Kinds of changes" className="build-kinds">
                <button type="button" aria-pressed={!only} onClick={() => setOnly(null)}>{amount(r.changes.length)}</button>
                {KINDS.filter((k) => count(k.id)).map((k) => <button key={k.id} type="button" data-kind={k.id} aria-pressed={only === k.id} onClick={() => setOnly(only === k.id ? null : k.id)}>{k.label} <span className="num">{count(k.id)}</span></button>)}
              </div>
            </header>
            <div ref={body} className="build-body" tabIndex={0} role="region" aria-label={`Changes of build ${r.build}`}>
              {KINDS.filter((k) => count(k.id) && (!only || only === k.id)).map((k) => (
                <section key={k.id} data-kind={k.id}>
                  <h3>{k.label}</h3>
                  <ul>{r.changes.filter((c) => c.kind === k.id).map((c, i) => <li key={i} style={{ "--i": Math.min(i, 14) } as React.CSSProperties}><Said text={c.text} /></li>)}</ul>
                </section>
              ))}
            </div>
          </>
        )}
      </dialog>
    </>
  );
}
