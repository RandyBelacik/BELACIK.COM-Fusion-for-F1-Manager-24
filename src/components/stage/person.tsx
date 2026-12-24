import clsx from "clsx";
import type { CSSProperties, ReactNode } from "react";
import { teamColor } from "@/lib/color";
import { Numbers } from "./numbers";
import "./stage-people.css";

/** The opening of a driver: the name stands in the dark middle of the picture, which is laid around it. */
export function Person({ first, name, color, badge, kicker, numbers, foot, art, reads, tall }: {
  first: string;
  name: string;
  color?: string | null;
  badge?: ReactNode;
  kicker: ReactNode;
  numbers: { label: string; value: ReactNode }[];
  foot: ReactNode;
  art: ReactNode;
  reads: ReactNode;
  /** The picture is the point of the page. */
  tall?: boolean;
}) {
  const long = Math.max(5, ...name.split(" ").map((w) => w.length));
  return (
    <header className={clsx("stage person", tall && "is-tall")} style={{ "--slab": color ? teamColor(color) : "var(--color-accent)", "--long": long } as CSSProperties}>
      {art}
      <p className="stage-kicker person-kicker">{kicker}</p>
      <div className="person-eye">
        <h1 className="person-name">{first && <small>{first} </small>}<span>{name}</span>{badge}</h1>
        <Numbers items={numbers} />
      </div>
      <div className="person-foot">
        <div>{foot}</div>
        <p>{reads}</p>
      </div>
    </header>
  );
}
