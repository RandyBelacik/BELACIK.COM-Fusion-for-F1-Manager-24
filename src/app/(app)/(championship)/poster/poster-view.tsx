"use client";

import dynamic from "next/dynamic";
import { useRef, useState } from "react";
import { Waiting } from "@/components/core/wait";
import { nameSeason, Sheet, useGraph, useOpenPage } from "@/components/core/sheet";
import { ButtonLink, EmptyState, buttonClass } from "@/components/ui/misc";
import { results } from "@/lib/core/facts";
import { findNode, type Core } from "@/lib/core/model";
import { CAREER, DESIGNS } from "@/lib/core/poster";
import { sayScreen, screenOf, type Spec } from "@/lib/core/screens";
import { keyOf, yearOf } from "@/lib/core/screens/base";

const Seals = dynamic(() => import("@/components/core/poster").then((m) => m.Seals), { ssr: false });

export function PosterView({ career, year, of, design }: { career: number; /** Left out: the entire career. */ year?: string; of?: string; design?: string }) {
  const { core, failed, again } = useGraph(career);
  if (failed) return <p className="core-sheet-wait">The records could not be read. <button type="button" className={buttonClass("secondary", "sm")} onClick={again}>Try again</button></p>;
  if (!core) return <Waiting>Reading the career…</Waiting>;
  if (!results(core).length) return <div className="panel-secondary"><EmptyState title="No race has been run" action={<ButtonLink href="/races">Open the calendar</ButtonLink>}>A poster is drawn from races.</EmptyState></div>;
  return <One core={core} year={year} of={of} design={design} />;
}

function One({ core, year, of, design }: { core: Core; year?: string; of?: string; design?: string }) {
  const [spec, setSpec] = useState<Spec>({ id: "poster", ...(year ? { year } : {}), ...(design && DESIGNS.some((d) => d.id === design) ? { opt: { design } } : {}), ...(of && /^(driver|team|race):/.test(of) && findNode(core, of) >= 0 ? { keys: [of] } : {}) });
  const [said, say] = useState("");
  const top = useRef<HTMLDivElement>(null);
  const open = useOpenPage(core);
  const sc = screenOf(core, spec);
  if (!sc) return <div className="panel-secondary"><EmptyState title={year ? `No main race of ${year} has been run` : "No main race has been run"}>Choose another season in the bar above.</EmptyState></div>;
  const set = (s: Spec) => {
    setSpec(s);
    const q = new URLSearchParams(location.search);
    if (s.keys?.[0]) q.set("of", s.keys[0]); else q.delete("of");
    history.replaceState(null, "", `${location.pathname}?${q}`);
    nameSeason(core, s.year);
  };
  const drawn = sc.views[0].blocks[0];
  const active = drawn.is === "poster" ? drawn.node : CAREER;
  const kept: Record<string, string> = spec.opt?.design ? { design: spec.opt.design } : {};
  const pick = (i: number) => { set(i === CAREER ? { id: "poster", opt: { ...kept, span: "all" } } : core.nodes[i].k === "season" ? { id: "poster", year: yearOf(core, i), opt: kept } : { ...spec, keys: [keyOf(core, i)] }); top.current?.scrollIntoView({ block: "start" }); };
  return (
    <div ref={top} className="scroll-mt-14">
      <Sheet core={core} sc={sc} spec={spec} set={set} open={open} say={say} label={sc.title} link={`/core?open=${encodeURIComponent(sayScreen(core, spec))}`} />
      <p role="status" className="versus-note">{said}</p>
      <Seals core={core} active={active} asked={design} pick={pick} />
    </div>
  );
}
