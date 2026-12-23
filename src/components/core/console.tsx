"use client";

import { useId, useMemo, useState, type Ref } from "react";
import { complete } from "@/lib/core/ask";
import { COMMANDS, commandWords } from "@/lib/core/commands";
import type { Core } from "@/lib/core/model";
import { MEASURES } from "@/lib/core/ask";

/** The line at the lower edge: a name, a question or a query. Tab takes the first completion, the arrows walk the lines before. */
export function Console({ core, run, past, inputRef }: { core: Core; run: (line: string) => void; past: string[]; inputRef: Ref<HTMLInputElement> }) {
  const [text, setText] = useState("");
  const [back, setBack] = useState(-1);
  const [pick, setPick] = useState(-1);
  const [focus, setFocus] = useState(false);
  const id = useId();
  const options = useMemo(() => (focus && text.trim() && back < 0 ? [...new Set([...commandWords(core, text), ...complete(core, text)])].slice(0, 7) : []), [core, text, focus, back]);
  const go = (line: string) => {
    if (!line.trim()) return;
    run(line.trim());
    setText("");
    setBack(-1);
    setPick(-1);
  };
  return (
    <form
      className="core-console"
      role="search"
      aria-label="Ask the Core"
      onSubmit={(e) => {
        e.preventDefault();
        go(pick >= 0 && options[pick] ? options[pick] : text);
      }}
    >
      <label htmlFor={`${id}-in`} className="core-prompt">
        <span aria-hidden>&gt;</span>
        <span className="sr-only">Name, question or query</span>
      </label>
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
        onBlur={() => setFocus(false)}
        onKeyDown={(e) => {
          if (e.key === "Tab" && !e.shiftKey && options.length && text.trim()) {
            e.preventDefault();
            setText(`${options[Math.max(0, pick)]} `);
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
          } else if (e.key === "Escape") {
            e.stopPropagation();
            if (text) setText("");
            else (e.target as HTMLInputElement).blur();
          }
        }}
        placeholder="Name or question, such as biggest climb"
        autoComplete="off"
        autoCapitalize="off"
        spellCheck={false}
        enterKeyHint="go"
        role="combobox"
        aria-expanded={options.length > 0}
        aria-controls={`${id}-list`}
        aria-activedescendant={pick >= 0 ? `${id}-${pick}` : undefined}
        aria-autocomplete="list"
      />
      <ul id={`${id}-list`} role="listbox" aria-label="Completions" className="core-options" hidden={!options.length}>
        {options.map((o, i) => (
          <li key={o} id={`${id}-${i}`} role="option" aria-selected={i === pick} onPointerDown={(e) => { e.preventDefault(); go(o); }}>
            {o}
          </li>
        ))}
      </ul>
    </form>
  );
}

const KEYS: [string, string][] = [
  ["1 to 7", "Shape"],
  ["`", "Console"],
  ["D", "Drift to something you have not opened"],
  ["Backspace", "Back to the thing before"],
  ["Esc", "Let go of everything"],
  ["Click on nothing", "Let go of what is chosen"],
  ["Shift and click", "Compare with what is chosen, or find the chain between"],
  ["Space", "Replay the career, or stop"],
  ["C", "Colour by record family or constructor"],
  ["H", "Hide the panels"],
  ["I", "Only what is chosen"],
  ["P, B", "Pin what is open, open the board"],
  ["T", "What is open as a table"],
  ["S", "The career as a guided show"],
  ["F", "Full screen"],
  ["Arrows, + and -", "Turn the picture, change the distance"],
];

const Try = ({ q, run }: { q: string; run: (line: string) => void }) => <button type="button" className="core-ask" onClick={() => run(q)}>{q}</button>;

/** The manual: how to speak to the console, with the kinds of records and fields of this very career. */
export function Manual({ core, run, keys, setKeys }: { core: Core; run: (line: string) => void; keys: boolean; setKeys: (on: boolean) => void }) {
  return (
    <div className="core-file">
      <p className="core-kind">Manual</p>
      <h2 className="core-title">The language of the Core</h2>
      <p className="core-read">Three ways to ask. Each goes deeper than the one before. The answer always says how the line was read.</p>
      <h3 className="core-head">In words</h3>
      <p className="core-note">A measure, with a name, a year or a circuit beside it. Add <code>by team</code>, <code>by race</code> or <code>by season</code> to group it.</p>
      <p className="mt-2 flex flex-wrap gap-1.5"><Try q="most wins" run={run} /><Try q="slowest pit stop" run={run} /><Try q="spending by team" run={run} /><Try q="youngest driver" run={run} /></p>
      <details className="core-details"><summary>{MEASURES.filter((m) => core.set(m.set)).length} measures</summary><p>{MEASURES.filter((m) => core.set(m.set)).map((m) => m.words[0]).join(", ")}, age, safety cars, temperature, design cost, and every stored rating, facility and transaction by name.</p></details>
      <h3 className="core-head">Between two things</h3>
      <p className="core-note"><code>a vs b</code> compares them. <code>a &gt; b</code> finds the shortest chain of records that links them.</p>
      <h3 className="core-head">As a query</h3>
      <p className="core-note">A kind of record, then conditions on its fields: <code>= != &lt; &gt; &lt;= &gt;=</code>, and <code>~</code> for a part of a text. Units work: <code>2.2s</code>, <code>20m</code>, <code>80%</code>. End with <code>count by team</code> or <code>sum points by driver</code> to group, or <code>sort grid</code>, with <code>desc</code> to turn it round.</p>
      <p className="mt-2 flex flex-wrap gap-1.5"><Try q="results grid>10 position<=3" run={run} /><Try q="money amount<-3m sort amount asc" run={run} /><Try q="fields meaning~tyre" run={run} /></p>
      <h3 className="core-head">As a command</h3>
      <dl className="core-facts">{COMMANDS.map(([k, v]) => <div key={k}><dt>{v}</dt><dd>{k}</dd></div>)}</dl>
      <h3 className="core-head">Kinds of records and their fields</h3>
      <dl className="core-lexicon">
        {core.sets.map((s) => (
          <div key={s.id}>
            <dt><button type="button" onClick={() => run(s.id)}>{s.id}</button></dt>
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
