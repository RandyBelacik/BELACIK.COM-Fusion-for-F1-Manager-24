import clsx from "clsx";
import type { CSSProperties, ReactNode } from "react";
import { teamColor } from "@/lib/color";
import "./stage-people.css";

export type DuelSide = { /** The first part of the name may be small. */ first?: string; name: string; color: string | null; score: string };

/** The opening of a comparison: the two names on their sides of the picture, the score between them. */
export function Duel({ a, b, unit, kicker, art, reads, actions }: { a: DuelSide; b: DuelSide; /** What the score counts. */ unit: string; kicker: ReactNode; art: ReactNode; reads: ReactNode; actions?: ReactNode }) {
  // Two lines are enough for the longest name.
  const long = Math.max(...[a, b].flatMap((s) => [s.name.length * 0.56, ...s.name.split(" ").map((w) => w.length)]));
  const side = (s: DuelSide, right?: boolean) => (
    <span className={clsx("match-side", right && "is-right")} style={{ "--slab": teamColor(s.color) } as CSSProperties}>
      {s.first && <small>{s.first}</small>}
      <span>{s.name}</span>
    </span>
  );
  return (
    <header className="stage is-tall match" style={{ "--long": long, "--digits": Math.max(a.score.length, b.score.length, 2) } as CSSProperties}>
      {art}
      <div className="match-words">
        <h1 className="match-names">
          {side(a)}
          <span className="sr-only"> against </span>
          {side(b, true)}
        </h1>
        <p className="match-score">
          <b>{a.score}</b>
          <span>{unit}</span>
          <b>{b.score}</b>
        </p>
        <p className="match-kicker">{kicker}</p>
      </div>
      {actions && <div className="stage-actions match-actions no-print">{actions}</div>}
      <p className="stage-reads match-reads">{reads}</p>
    </header>
  );
}
