import clsx from "clsx";
import type { CSSProperties } from "react";
import { teamColor } from "@/lib/color";
import { DASH, fmtPoints } from "@/lib/format";
import { figuresOf, seasonLines } from "@/lib/share/beside";
import type { ShareCard } from "@/lib/share/code";

const Name = ({ card, colour }: { card: ShareCard; colour: string }) => <span className="share-who" style={{ "--c": teamColor(colour) } as CSSProperties}><bdi>{card.name}</bdi></span>;

/** The figures of all cards. With two of them what is measured stands in the middle, as on the poster of a fight. */
export function Figures({ cards, colours, n, says }: { cards: ShareCard[]; colours: string[]; n: number; says: string }) {
  const rows = figuresOf(cards, n);
  const two = cards.length === 2;
  const cell = (r: (typeof rows)[number], i: number) => <td key={i} className={clsx(r.cells[i].best && "best")}><b>{r.cells[i].text}</b>{r.cells[i].note && <small> {r.cells[i].note}</small>}</td>;
  const head = (i: number) => <th key={i} scope="col"><Name card={cards[i]} colour={colours[i]} /></th>;
  return (
    <div className="share-scroll" tabIndex={cards.length > 2 ? 0 : undefined} role={cards.length > 2 ? "region" : undefined} aria-label={cards.length > 2 ? "Figures" : undefined}>
      <table className={clsx("share-figures", two && "is-two", cards.length === 1 && "is-one")}>
        <caption className="sr-only">Figures {says}</caption>
        <thead className={clsx(cards.length === 1 && "sr-only")}><tr>{two && head(0)}<th scope="col"><span className="sr-only">Figure</span></th>{cards.map((_, i) => (two && !i ? null : head(i)))}</tr></thead>
        <tbody>
          {rows.map((r) => <tr key={r.id}>{two && cell(r, 0)}<th scope="row">{r.label}</th>{cards.map((_, i) => (two && !i ? null : cell(r, i)))}</tr>)}
        </tbody>
      </table>
    </div>
  );
}

/** The seasons of every card: whole, whatever number of races is chosen. */
export function Seasons({ cards, colours }: { cards: ShareCard[]; colours: string[] }) {
  return (
    <div className="share-seasons">
      {cards.map((c, i) => (
        <div key={i}>
          {cards.length > 1 && <h3><Name card={c} colour={colours[i]} /></h3>}
          <table>
            <thead><tr><th scope="col">Season</th><th scope="col">Place</th><th scope="col">Points</th><th scope="col">Wins</th><th scope="col">Races</th></tr></thead>
            <tbody>
              {seasonLines(c).map((s) => (
                <tr key={s.year}>
                  <th scope="row">{s.year}{!s.done && <small> so far</small>}</th>
                  <td className={clsx(s.done && s.place === 1 && "is-first")}>{s.place == null ? DASH : `P${s.place}`}</td>
                  <td>{fmtPoints(s.points)}</td><td>{s.wins}</td><td>{s.races}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      ))}
    </div>
  );
}
