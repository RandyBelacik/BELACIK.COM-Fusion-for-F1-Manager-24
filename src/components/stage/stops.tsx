import Link from "next/link";
import type { CSSProperties } from "react";
import { stopTenths } from "@/lib/analytics";
import { teamColor } from "@/lib/color";
import "./stage-pieces.css";

/** A car that stopped before the flag. */
export type Stop = { /** The race. */ id: number; share: number; laps: number; name: string; short: string; race: string; color: string | null };

/** Every retirement as a light over the part of the race in which it happened, each a link to its race, and beside it the longest run of finishes. */
export function Stops({ stops, unknown, best }: { stops: Stop[]; unknown: number; best: { n: number; name: string; href: string; note: string } | null }) {
  const parts = stopTenths(stops);
  const most = Math.max(1, ...parts.map((p) => p.length));
  if (!stops.length && !best) return null;
  return (
    <section className="halts" aria-label="Where in the race cars stopped">
      {best && (
        <Link href={best.href} className="halts-best">
          <b>{best.n}</b>
          <span>{best.n === 1 ? "start" : "starts"} in a row to the flag</span>
          <strong>{best.name}</strong>
          <small>{best.note}</small>
        </Link>
      )}
      {stops.length > 0 && (
        <div className="halts-wall">
          <h2>Where they stopped</h2>
          <ol style={{ "--most": most } as CSSProperties}>
            {parts.map((p, i) => (
              <li key={i}>
                <span className="sr-only">{`${i * 10} to ${i * 10 + 10} % of the race: ${p.length} stopped`}</span>
                {p.map((s) => {
                  const says = `${s.name}, ${s.race}, stopped after ${s.laps} ${s.laps === 1 ? "lap" : "laps"}`;
                  return <Link key={`${s.id} ${s.name}`} href={`/races/${s.id}`} title={says} prefetch={false} style={{ "--c": teamColor(s.color) } as CSSProperties}><span className="sr-only">{says}</span><i aria-hidden>{s.short}</i></Link>;
                })}
                <b aria-hidden>{p.length || ""}</b>
              </li>
            ))}
          </ol>
          <p aria-hidden><span>Lights out</span><span>Half distance</span><span>Flag</span></p>
          <small>One light is one car, over the tenth of the race it stopped in.{unknown > 0 ? ` ${unknown} without a stored lap ${unknown === 1 ? "is" : "are"} left out.` : ""}</small>
        </div>
      )}
    </section>
  );
}
