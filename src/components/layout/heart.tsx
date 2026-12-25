"use client";

import Link from "next/link";
import { useEffect, useMemo, useRef } from "react";
import { teamColor } from "@/lib/color";
import { beat, EVERY } from "@/lib/heart";
import { sealOf, type SealRace } from "@/lib/seal";

/**
 * The seal of the career in the header, and the heart of the site: with every beat the ray of one race lights up, from the first to the
 * newest and again from the start, and the Core feels the same beat. It leads into the Core.
 */
export function Heart({ career, races }: { career: number; races: readonly SealRace[] }) {
  const s = useMemo(() => sealOf(races), [races]);
  const ray = useRef<SVGPathElement>(null);
  useEffect(() => {
    if (!s) return;
    const quiet = matchMedia("(prefers-reduced-motion: reduce)");
    const t = setInterval(() => {
      if (document.hidden || quiet.matches || document.documentElement.dataset.motion === "off") return;
      const { race } = beat(career, s.rays.length);
      const el = ray.current;
      if (!el) return;
      el.setAttribute("d", s.rays[race].d);
      el.setAttribute("stroke-width", String(s.width[race] * 1.7));
      el.animate([{ opacity: 0 }, { opacity: 0.9, offset: 0.25 }, { opacity: 0 }], { duration: 2600, easing: "ease-out" });
    }, EVERY);
    return () => clearInterval(t);
  }, [s, career]);
  const paths = useMemo(() => s && [...Map.groupBy(s.rays.map((r, i) => ({ ...r, w: s.width[i] })), (r) => `${r.color} ${r.w} ${r.long}`).values()].map((l) => ({ ...l[0], d: l.map((r) => r.d).join("") })), [s]);
  if (!s || !paths) return null;
  return (
    <Link href="/core" prefetch={false} aria-label="Into the Core" title="The seal of this career, drawn from who won which race. It beats once for each of them. Opens the Core" className="seal-link">
      <svg viewBox="0 0 100 100" aria-hidden className="seal size-6">
        {paths.map((r) => <path key={r.d} d={r.d} stroke={teamColor(r.color)} strokeWidth={r.w} opacity={r.long ? 1 : 0.72} />)}
        <path ref={ray} className="seal-beat" />
      </svg>
    </Link>
  );
}
