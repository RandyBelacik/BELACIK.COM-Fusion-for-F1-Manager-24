"use client";

import { useState } from "react";
import { buttonClass } from "@/components/ui/misc";
import { findNode, type Core } from "@/lib/core/model";
import { sayScreen, screenOf, type Spec } from "@/lib/core/screens";
import { Sheet, useGraph, useOpenPage } from "./sheet";
import { Waiting } from "./wait";

/** The entire career of one driver or constructor on its page: the window of the Core, laid out as a part of the page. */
export function LifeView({ career, of, view }: { career: number; /** `driver:5` or `team:3`. */ of: string; /** The tab it opens on. */ view?: string }) {
  const { core, failed, again } = useGraph(career);
  if (failed) return <p className="core-sheet-wait">The records could not be read. <button type="button" className={buttonClass("secondary", "sm")} onClick={again}>Try again</button></p>;
  if (!core) return <Waiting>Reading the career…</Waiting>;
  return findNode(core, of) < 0 ? null : <Life core={core} of={of} view={view} />;
}

function Life({ core, of, view }: { core: Core; of: string; view?: string }) {
  const [spec, set] = useState<Spec>({ id: "life", keys: [of], ...(view ? { view } : {}) });
  const [said, say] = useState("");
  const open = useOpenPage(core);
  const sc = screenOf(core, spec);
  if (!sc) return null;
  return (
    <div className="mb-6">
      <Sheet core={core} sc={sc} spec={spec} set={set} open={open} say={say} label={sc.title} link={`/core?open=${encodeURIComponent(sayScreen(core, spec))}`} without={["node"]} />
      <p role="status" className="versus-note">{said}</p>
    </div>
  );
}
