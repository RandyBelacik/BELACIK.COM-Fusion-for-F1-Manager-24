import clsx from "clsx";
import type { CSSProperties, ReactNode } from "react";
import { teamColor } from "@/lib/color";
import "./stage-people.css";

export type DuelSide = { /** The first part of the name may be small. */ first?: string; name: string; color: string | null };
/** One figure of both sides. `a` and `b` are amounts of the same thing, so that their shares can push against each other. */
export type Push = { label: string; a: number | null; b: number | null; text?: (v: number) => string; note?: string };

/** Two amounts on one line: each side comes from its own edge, and they meet where the share of the first ends. */
export function PushRow({ label, a, b, text = (v) => String(v), note }: Push) {
  const all = (a ?? 0) + (b ?? 0);
  const share = all > 0 ? (a ?? 0) / all : 0.5;
  return (
    <div className="push" style={{ "--at": `${(share * 100).toFixed(2)}%` } as CSSProperties} data-none={all > 0 && a != null && b != null ? undefined : ""}>
      <b className={clsx((b ?? 0) > (a ?? 0) && "is-less")}>{a == null ? "—" : text(a)}</b>
      <span>{label}{note && <small>{note}</small>}</span>
      <b className={clsx((a ?? 0) > (b ?? 0) && "is-less")}>{b == null ? "—" : text(b)}</b>
      <i aria-hidden />
    </div>
  );
}

const sides = (a: { color: string | null }, b: { color: string | null }) => ({ "--a": teamColor(a.color), "--b": teamColor(b.color) }) as CSSProperties;

/** The opening of a comparison: a name in each corner, the ground between them in the open, and the score as two beams that meet. */
export function Duel({ a, b, score, kicker, art, reads }: { a: DuelSide; b: DuelSide; score: Push; kicker: ReactNode; art: ReactNode; reads: ReactNode }) {
  // Two lines are enough for the longest name.
  const long = Math.max(...[a, b].flatMap((s) => [s.name.length * 0.56, ...s.name.split(" ").map((w) => w.length)]));
  const side = (s: DuelSide, right?: boolean) => (
    <span className={clsx("match-side", right && "is-right")} style={{ "--slab": teamColor(s.color) } as CSSProperties}>
      {s.first && <small>{s.first}</small>}
      <span>{s.name}</span>
    </span>
  );
  return (
    <header className="stage match" style={{ "--long": long, ...sides(a, b) } as CSSProperties}>
      {art}
      <div className="match-words">
        <h1 className="match-names">
          {side(a)}
          <span className="sr-only"> against </span>
          {side(b, true)}
        </h1>
      </div>
      <div className="match-score">
        <PushRow {...score} />
        <p className="match-foot"><span>{kicker}</span><span>{reads}</span></p>
      </div>
    </header>
  );
}

/** Two names against each other in the middle of a page, with what they reached as two beams. */
export function Rivals({ a, b, score, title }: { a: DuelSide & { note?: string }; b: DuelSide & { note?: string }; score: Push; title: string }) {
  const long = Math.max(...[a, b].flatMap((s) => [s.name.length * 0.56, ...s.name.split(" ").map((w) => w.length)]));
  const side = (s: DuelSide & { note?: string }, right?: boolean) => <span className={clsx("match-side", right && "is-right")}>{s.first && <small>{s.first}</small>}<span>{s.name}</span>{s.note && <small className="rivals-note">{s.note}</small>}</span>;
  return (
    <section className="rivals" aria-label={title} style={{ "--long": long, ...sides(a, b) } as CSSProperties}>
      <h2>{title}</h2>
      <div className="match-names">{side(a)}{side(b, true)}</div>
      <PushRow {...score} />
    </section>
  );
}

/** The amounts of two sides under each other, each as large as a headline. */
export function Pushes({ a, b, rows }: { a: { color: string | null }; b: { color: string | null }; rows: Push[] }) {
  const shown = rows.filter((r) => r.a != null && r.b != null && r.a + r.b > 0);
  if (!shown.length) return null;
  return <div className="pushes" style={sides(a, b)}>{shown.map((r) => <PushRow key={r.label} {...r} />)}</div>;
}

/** Where two sides finished: a line for every place, their finishes growing from the middle to their own side. */
export function Places({ a, b, last }: { a: { name: string; color: string | null; places: number[] }; b: { name: string; color: string | null; places: number[] }; /** The last place of the field. */ last: number }) {
  const count = (list: number[], p: number) => list.filter((x) => x === p).length;
  const rows = Array.from({ length: last }, (_, i) => ({ place: i + 1, a: count(a.places, i + 1), b: count(b.places, i + 1) }));
  const most = Math.max(1, ...rows.flatMap((r) => [r.a, r.b]));
  const end = rows.findLastIndex((r) => r.a || r.b);
  if (end < 0) return null;
  return (
    <ol className="places" style={sides(a, b)}>
      {rows.slice(0, end + 1).map((r) => (
        <li key={r.place} style={{ "--l": r.a / most, "--r": r.b / most } as CSSProperties}>
          <span className="sr-only">{`P${r.place}: ${a.name} ${r.a}, ${b.name} ${r.b}`}</span>
          <span aria-hidden className="places-a">{r.a || ""}<i /></span>
          <b aria-hidden>{r.place}</b>
          <span aria-hidden className="places-b"><i />{r.b || ""}</span>
        </li>
      ))}
    </ol>
  );
}
