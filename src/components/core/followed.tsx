"use client";

import Link from "next/link";
import { useEffect, useRef, useState, type CSSProperties } from "react";
import { useFollowed } from "@/components/layout/follow";
import { teamColor } from "@/lib/color";
import { fmtNumber, fmtPoints } from "@/lib/format";

type Item = { key: string; href: string; name: string; under: string; color: string | null; place: string; points: string; gained: string | null; last: { href: string; text: string; tip: string }[]; next: string | null };

/** News of those who are followed: where they stand, how the last races went and which round number is next. */
export function FollowedNews({ career, view }: { career: number; view: string }) {
  const [list, set] = useFollowed();
  const [items, setItems] = useState<Item[] | null>(null);
  const known = useRef(set);
  useEffect(() => { known.current = set; });
  useEffect(() => {
    if (!list.length) return;
    let gone = false;
    Promise.all([import("./graph"), import("@/lib/core/news"), import("@/lib/core/model")])
      .then(async ([{ graphFor }, { newsOf }, { ofKind }]) => {
        const core = await graphFor(career);
        if (gone) return;
        // After a new import the number of a record may be another one: the name still finds it.
        const found = list.map((f) => { const all = ofKind(core, f.k); const node = all.find((i) => core.nodes[i].id === f.id && core.nodes[i].n === f.n) ?? all.find((i) => core.nodes[i].n === f.n); return { f, node }; });
        const moved = found.map(({ f, node }) => (node == null ? f : { ...f, id: String(core.nodes[node].id) }));
        if (moved.some((m, i) => m.id !== list[i].id)) known.current(moved);
        setItems(found.flatMap(({ f, node }) => {
          const n = node == null ? null : newsOf(core, node);
          if (!n) return [];
          return [{
            key: `${f.k}:${f.n}`, href: `/${f.k === "driver" ? "drivers" : "teams"}/${core.nodes[n.node].id}?season=${view}`, name: n.name, under: [n.team, n.year].filter(Boolean).join(", "), color: n.color,
            place: n.place ? `P${n.place}` : "—", points: `${fmtPoints(n.points)} pts`, gained: n.gained > 0 ? `+${fmtPoints(n.gained)} last weekend` : null,
            last: n.last.map((r) => ({ href: `/races/${core.nodes[r.race].id}`, text: r.text, tip: `${core.nodes[r.race].n}: ${/^\d/.test(r.text) ? `P${r.text}` : r.text}` })),
            next: n.next && `${fmtNumber(n.next.missing, n.next.missing % 1 ? 1 : 0)} more to ${n.next.kind === "points" ? "" : "the "}${n.next.text}`,
          }];
        }));
      })
      // The strip is an addition: without it the page is complete, so a failure stays quiet.
      .catch(() => !gone && setItems([]));
    return () => { gone = true; };
  }, [list, career, view]);
  if (!list.length || (items && !items.length)) return null;
  return (
    <section aria-label="Followed" className="fol no-print">
      <h2>You follow</h2>
      <ul>
        {(items ?? list.map((f) => ({ key: `${f.k}:${f.n}`, name: f.n, wait: true as const }))).map((n) => "wait" in n ? <li key={n.key} aria-hidden><b>{n.name}</b></li> : (
          <li key={n.key} style={{ "--c": teamColor(n.color) } as CSSProperties}>
            <Link href={n.href}><b>{n.name}</b><span>{n.under}</span></Link>
            <p className="fol-place"><strong>{n.place}</strong><span>{n.points}{n.gained && <em>{n.gained}</em>}</span></p>
            <ol aria-label="Last races">{n.last.map((r) => <li key={r.href}><Link href={r.href} title={r.tip} data-p={r.text === "1" || r.text === "2" || r.text === "3" ? r.text : undefined} data-out={/^\d/.test(r.text) ? undefined : ""}>{r.text}</Link></li>)}</ol>
            {n.next && <p className="fol-next">{n.next}</p>}
          </li>
        ))}
      </ul>
    </section>
  );
}
