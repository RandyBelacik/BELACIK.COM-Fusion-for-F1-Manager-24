import Link from "next/link";
import type { CSSProperties } from "react";
import { teamColor } from "@/lib/color";
import "./stage-people.css";

/** Places between grid and finish of one race. Races without a grid or a classified finish are not in the list. */
export type Swing = { id: number; season: string; race: string; from: number; to: number; color: string | null };

/** Every race as places won (up) or lost (down), oldest first, with the largest of each kind named in large type. */
export function Swings({ list }: { list: Swing[] }) {
  if (!list.length) return null;
  const gain = (s: Swing) => s.from - s.to;
  const most = Math.max(1, ...list.map((s) => Math.abs(gain(s))));
  const best = list.reduce((a, s) => (gain(s) > gain(a) ? s : a));
  const worst = list.reduce((a, s) => (gain(s) < gain(a) ? s : a));
  const seasons = [...Map.groupBy(list, (s) => s.season)];
  const up = Math.max(0.12, ...list.map((s) => gain(s) / most));
  const down = Math.max(0.12, ...list.map((s) => -gain(s) / most));
  const say = (s: Swing, label: string, sign: string) => (
    <Link href={`/races/${s.id}`} className="swing-peak">
      <b>{sign}{Math.abs(gain(s))}</b>
      <span>{label}<small>{s.season} {s.race}, P{s.from} to P{s.to}</small></span>
    </Link>
  );
  return (
    <section className="swings" aria-label="Places won and lost in every race" style={{ "--up": up, "--down": down } as CSSProperties}>
      <div className="swing-peaks">
        {gain(best) > 0 && say(best, "Most places won", "+")}
        {gain(worst) < 0 && say(worst, "Most places lost", "−")}
      </div>
      <div className="swing-seasons">
        {seasons.map(([year, races]) => (
          <div key={year} style={{ flexGrow: races.length }}>
            <ol>
              {races.map((s) => {
                const g = gain(s);
                const text = `${s.season} ${s.race}: P${s.from} to P${s.to}, ${g > 0 ? `${g} won` : g < 0 ? `${-g} lost` : "no place won or lost"}`;
                return (
                  <li key={s.id} className={g > 0 ? "is-up" : g < 0 ? "is-down" : undefined} data-peak={s === best || s === worst ? "" : undefined}>
                    <Link href={`/races/${s.id}`} title={text} prefetch={false} style={{ "--g": Math.abs(g) / most, "--c": teamColor(s.color) } as CSSProperties}><span className="sr-only">{text}</span><i aria-hidden /></Link>
                  </li>
                );
              })}
            </ol>
            <h2>{year}</h2>
          </div>
        ))}
      </div>
    </section>
  );
}
