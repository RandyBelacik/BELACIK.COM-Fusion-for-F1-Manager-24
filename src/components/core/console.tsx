"use client";

import { CornerDownLeft } from "lucide-react";
import { useDeferredValue, useEffect, useId, useMemo, useRef, useState, type Ref } from "react";
import { MEASURES } from "@/lib/core/ask";
import { COMMANDS } from "@/lib/core/commands";
import type { Core } from "@/lib/core/model";
import { hints, SHELL } from "@/lib/core/shell";
import { sense } from "@/lib/core/sense";
import type { Kept } from "@/lib/core/windows";
import { Ink } from "./ink";
import { seek } from "./seek";

/** The line at the lower edge: a name, a question or a query, coloured by what each part is. The rest of the likeliest line stands behind the
 * caret; Tab or the right arrow takes it, the arrows walk the lines before, and Ctrl R searches them. Above it stands what the line would give. */
export function Console({ core, run, past, inputRef, macros, kept, terminal, start = "", hint = "Name, question or window, such as standings 2026" }: { /** What was typed before the console was ready. */ start?: string; hint?: string; core: Core; run: (line: string) => void; past: string[]; inputRef: Ref<HTMLInputElement>; macros: Record<string, string>; kept: Kept[]; terminal: () => void }) {
  const [text, setText] = useState(start);
  const [back, setBack] = useState(-1);
  const [pick, setPick] = useState(-1);
  const [focus, setFocus] = useState(false);
  const id = useId();
  /** Only the lines of before are searched. */
  const [early, setEarly] = useState(false);
  const options = useMemo(() => {
    if (!focus || back >= 0) return [];
    const q = text.trim().toLowerCase();
    if (early) return past.filter((l) => l.toLowerCase().includes(q)).slice(-9).reverse().map((line) => ({ line, note: "Earlier line" }));
    return q ? hints(core, text, macros, kept.map((k) => k.name)) : [];
  }, [core, text, focus, back, macros, kept, early, past]);
  const rest = !early && focus && pick < 0 && text.trim() && options[0]?.line.toLowerCase().startsWith(text.toLowerCase()) ? options[0].line.slice(text.length) : "";
  // What the line would give, a moment later than the typing, so that this never waits.
  const late = useDeferredValue(focus && !early ? (pick >= 0 && options[pick] ? options[pick].line : text) : "");
  const gives = useMemo(() => (late.trim().length > 1 && !/[|;]/.test(late) ? (sense(core, late)?.says ?? "") : ""), [core, late]);
  const ink = useRef<HTMLSpanElement>(null);
  const along = (el: HTMLInputElement) => { if (ink.current) ink.current.style.translate = `${-el.scrollLeft}px 0`; };
  const form = useRef<HTMLFormElement>(null);
  // The Core shows what the line means while it is typed: the completion that is chosen, or the line itself.
  const meant = focus ? (pick >= 0 && options[pick] ? options[pick].line : text) : "";
  useEffect(() => seek(meant || null, form.current), [meant]);
  const go = (line: string) => {
    if (!line.trim()) return;
    run(line.trim());
    setText("");
    setBack(-1);
    setPick(-1);
    setEarly(false);
  };
  return (
    <form
      ref={form}
      className="core-console"
      role="search"
      aria-label="Ask the Core"
      onSubmit={(e) => {
        e.preventDefault();
        go(pick >= 0 && options[pick] ? options[pick].line : text);
      }}
    >
      <label htmlFor={`${id}-in`} className="core-prompt">
        <span aria-hidden>{early ? "earlier" : ">"}</span>
        <span className="sr-only">{early ? "Search the earlier lines" : "Name, question or query"}</span>
      </label>
      <span className="core-line">
      <span aria-hidden className="core-ink"><span ref={ink}><Ink core={core} line={text} />{rest && <em>{rest}</em>}</span></span>
      <input
        id={`${id}-in`}
        ref={inputRef}
        value={text}
        onChange={(e) => {
          setText(e.target.value);
          setBack(-1);
          setPick(-1);
        }}
        onFocus={() => setFocus(true)}
        onBlur={() => { setFocus(false); setEarly(false); }}
        onScroll={(e) => along(e.currentTarget)}
        onSelect={(e) => along(e.currentTarget)}
        onKeyDown={(e) => {
          if (e.ctrlKey && !e.altKey && !e.metaKey && e.key.toLowerCase() === "r" && past.length) {
            e.preventDefault();
            setEarly(!early);
            setBack(-1);
            setPick(-1);
          } else if (e.ctrlKey && !e.altKey && !e.metaKey && e.key.toLowerCase() === "l") {
            e.preventDefault();
            run("cls");
          } else if (rest && (e.key === "ArrowRight" || e.key === "End") && !e.shiftKey && !e.ctrlKey && e.currentTarget.selectionStart === text.length) {
            e.preventDefault();
            setText(options[0].line);
          } else if (e.key === "Tab" && !e.shiftKey && options.length && text.trim()) {
            e.preventDefault();
            setText(`${options[Math.max(0, pick)].line} `);
            setPick(-1);
          } else if (e.key === "ArrowDown" && options.length) {
            e.preventDefault();
            setPick((pick + 1) % options.length);
          } else if (e.key === "ArrowUp" && options.length && pick >= 0) {
            e.preventDefault();
            setPick(pick - 1);
          } else if ((e.key === "ArrowUp" || e.key === "ArrowDown") && past.length) {
            e.preventDefault();
            const next = Math.min(past.length - 1, Math.max(-1, back + (e.key === "ArrowUp" ? 1 : -1)));
            setBack(next);
            setText(next < 0 ? "" : past[past.length - 1 - next]);
          } else if (e.key === "`" && !text) {
            e.preventDefault();
            terminal();
          } else if (e.key === "Escape") {
            e.stopPropagation();
            if (early) setEarly(false);
            else if (text) setText("");
            else (e.target as HTMLInputElement).blur();
          }
        }}
        placeholder={early ? "Part of an earlier line" : hint}
        autoComplete="off"
        autoCapitalize="off"
        spellCheck={false}
        enterKeyHint="go"
        role="combobox"
        aria-expanded={options.length > 0}
        aria-controls={`${id}-list`}
        aria-activedescendant={pick >= 0 ? `${id}-${pick}` : undefined}
        aria-autocomplete="both"
      />
      </span>
      <div className="core-options" hidden={!options.length && !gives}>
      {gives && <p className="core-gives"><CornerDownLeft aria-hidden className="size-3.5" /><span>{gives}</span></p>}
      <ul id={`${id}-list`} role="listbox" aria-label="Completions" hidden={!options.length}>
        {options.map((o, i) => (
          <li key={o.line} id={`${id}-${i}`} role="option" aria-selected={i === pick} onPointerDown={(e) => { e.preventDefault(); go(o.line); }}>
            <span><Ink core={core} line={o.line} /></span><small>{o.note}</small>
          </li>
        ))}
      </ul>
      </div>
    </form>
  );
}

const KEYS: [string, string][] = [
  ["1 to 0", "Shape"],
  [", and .", "The shape before, the next one"],
  ["V", "All shapes side by side"],
  ["`", "Console, once more for the terminal"],
  ["W", "Menu of the windows"],
  ["A", "Arrange the windows another way"],
  ["X", "Put the windows down, or bring them back"],
  ["Z, Q, U", "Front window: fill the area, close, bring back the last"],
  ["[ and ]", "The window before, the next one"],
  ["O", "What is open as a window"],
  ["D", "Drift to something you have not opened"],
  ["Backspace", "Back to the thing before"],
  ["Esc", "Let go of everything"],
  ["Click on nothing", "Let go of what is chosen"],
  ["Double click", "The window of a thing; on nothing, closer to that place, and from there back"],
  ["Right click", "What can be done with a point or a name"],
  ["Ctrl and click", "Add to the selection, or take out"],
  ["E, or Ctrl and drag", "Select with a frame"],
  ["Shift and click", "Compare with what is chosen, or find the chain between"],
  ["Space", "Replay the career, or stop"],
  ["Shift and drag on the time", "Only a part of the career"],
  ["C", "Other colours: family, constructor, result, year"],
  ["H", "Hide the panels"],
  ["I", "Only what is chosen"],
  ["P, B", "Pin what is open, open the board"],
  ["T", "What is open as a table"],
  ["S", "The career as a guided show"],
  ["F", "Full screen"],
  ["Two fingers", "Closer and along at once; tap twice and pull with one finger to come closer"],
  ["Wheel, + and -", "Come closer to what the pointer is on; the closer, the more is written"],
  ["Arrows", "Turn the picture"],
  ["R", "Bring the view back"],
];

const Try = ({ q, run }: { q: string; run: (line: string) => void }) => <button type="button" className="core-ask" onClick={() => run(q)}>{q}</button>;

/** The manual: how to speak to the console, with the kinds of records and fields of this very career. */
export function Manual({ core, run, keys, setKeys }: { core: Core; run: (line: string) => void; keys: boolean; setKeys: (on: boolean) => void }) {
  return (
    <div className="core-file">
      <p className="core-kind">Manual</p>
      <h2 className="core-title">The language of the Core</h2>
      <p className="core-read">Three ways to ask, each deeper than the one before, and windows for everything else. The answer always says how the line was read.</p>
      <h3 className="core-head">In words</h3>
      <p className="core-note">A measure, with a name, a year or a circuit beside it. Add <code>by team</code>, <code>by race</code> or <code>by season</code> to group it.</p>
      <p className="mt-2 flex flex-wrap gap-1.5"><Try q="most wins" run={run} /><Try q="slowest pit stop" run={run} /><Try q="spending by team" run={run} /><Try q="youngest driver" run={run} /></p>
      <details className="core-details"><summary>{MEASURES.filter((m) => core.set(m.set)).length} measures</summary><p>{MEASURES.filter((m) => core.set(m.set)).map((m) => m.words[0]).join(", ")}, age, safety cars, temperature, design cost, and every stored rating, facility and transaction by name.</p></details>
      <h3 className="core-head">Between two things</h3>
      <p className="core-note"><code>a vs b</code> compares them. <code>a &gt; b</code> finds the shortest chain of records that links them.</p>
      <h3 className="core-head">As a query</h3>
      <p className="core-note">A kind of record, then conditions on its fields: <code>= != &lt; &gt; &lt;= &gt;=</code>, and <code>~</code> for a part of a text. Units work: <code>2.2s</code>, <code>20m</code>, <code>80%</code>. End with <code>count by team</code> or <code>sum points by driver</code> to group, or <code>sort grid</code>, with <code>desc</code> to turn it round.</p>
      <p className="mt-2 flex flex-wrap gap-1.5"><Try q="results grid>10 position<=3" run={run} /><Try q="money amount<-3m sort amount asc" run={run} /><Try q="fields meaning~tyre" run={run} /></p>
      <h3 className="core-head">As a window</h3>
      <p className="core-note">The name of a window, then names, a year, a choice or a tab in any order. <code>man standings</code> says what a window takes.</p>
      <p className="mt-2 flex flex-wrap gap-1.5"><Try q="standings places" run={run} /><Try q="chart wins by driver" run={run} /><Try q="scatter salary vs points" run={run} /><Try q="race control" run={run} /></p>
      <h3 className="core-head">In the terminal</h3>
      <dl className="core-facts is-lines">{SHELL.map(([k, v]) => <div key={k}><dt>{v}</dt><dd>{k}</dd></div>)}</dl>
      <h3 className="core-head">As a command</h3>
      <dl className="core-facts">{COMMANDS.map(([k, v]) => <div key={k}><dt>{v}</dt><dd>{k}</dd></div>)}</dl>
      <h3 className="core-head">Kinds of records and their fields</h3>
      <dl className="core-lexicon">
        {core.sets.map((s) => (
          <div key={s.id}>
            <dt><button type="button" onClick={() => run(`records ${s.id}`)}>{s.id}</button></dt>
            <dd>{[...s.links, ...s.fields.map((f) => f.k)].join(" ")}</dd>
          </div>
        ))}
      </dl>
      <h3 className="core-head">Keys</h3>
      <label className="core-note mt-2 flex items-center gap-2"><input type="checkbox" checked={keys} onChange={(e) => setKeys(e.target.checked)} /> Single keys work anywhere on this page</label>
      <dl className="core-facts">{KEYS.map(([k, v]) => <div key={k}><dt>{v}</dt><dd>{k}</dd></div>)}</dl>
    </div>
  );
}
