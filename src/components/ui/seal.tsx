import clsx from "clsx";
import type { CSSProperties } from "react";
import { teamColor } from "@/lib/color";
import { sealOf, type SealRace } from "@/lib/seal";

/** The seal of a career, drawn from who won which race. `label`: without it the seal is decoration beside a name. */
export function Seal({ races, className, label }: { races: readonly SealRace[]; className?: string; label?: string }) {
  const s = sealOf(races);
  if (!s) return null;
  // Small, it is one picture: rays that look the same are one path.
  const alike = label ? s.rays.map((r, i) => ({ ...r, i })) : [...Map.groupBy(s.rays.map((r, i) => ({ ...r, i })), (r) => `${r.color} ${s.width[r.i]} ${r.long}`).values()].map((l) => ({ ...l[0], d: l.map((r) => r.d).join("") }));
  return (
    <svg viewBox="0 0 100 100" className={clsx("seal", className)} {...(label ? { role: "img", "aria-label": `${label}. ${s.says}` } : { "aria-hidden": true })}>
      {label && <title>{s.says}</title>}
      {label && s.rims.map((r) => <circle key={r} cx={50} cy={50} r={r} className="seal-rim" />)}
      {label && s.ahead && <path d={s.ahead} className="seal-ahead" />}
      {alike.map((r) => <path key={r.i} d={r.d} stroke={teamColor(r.color)} strokeWidth={s.width[r.i]} opacity={r.long ? 1 : 0.72} {...(label ? { pathLength: 1, style: { "--k": r.i / s.rays.length } as CSSProperties } : {})} />)}
    </svg>
  );
}
