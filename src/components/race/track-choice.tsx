"use client";

import { Route } from "lucide-react";
import { useEffect, useState } from "react";
import { buttonClass } from "@/components/ui/misc";
import { Popover } from "@/components/ui/popover";

type Tracks = typeof import("@/lib/tracks");

/**
 * Says which circuit really stands here. Many mods put a new circuit in the place of an old one and leave its name, so the
 * save cannot tell. The list of circuits is loaded when the panel opens.
 */
export function TrackChoice(props: { id: number; name: string; /** Name in the save, where another circuit has been chosen. */ saved: string | null; align?: "left" | "right" }) {
  return (
    <Popover label={`Another circuit than ${props.name}?`} icon={<Route className="size-4" />} align={props.align} className="w-80">
      <Choice {...props} />
    </Popover>
  );
}

function Choice({ id, name, saved }: { id: number; name: string; saved: string | null }) {
  const [lib, setLib] = useState<Tracks | null>(null);
  const [text, setText] = useState("");
  useEffect(() => {
    let here = true;
    void import("@/lib/tracks").then((m) => { if (here) setLib(m); });
    return () => { here = false; };
  }, []);
  const typed = text.trim();
  const track = lib && typed ? lib.findTrack(typed) : null;
  const path = lib && typed ? lib.outlineOf(typed)?.path : null;
  const same = track?.circuit === name;
  return (
    <form className="track-choice" onSubmit={(e) => { e.preventDefault(); if (lib && typed && !same) lib.chooseTrack(id, track?.circuit ?? typed); }}>
      <p className="text-xs text-fg-2">Many mods put a new circuit in the place of an old one and leave its name in the save. Say which one it is: name, race, outline and place follow. Laps, length and lap record stay those of the save.</p>
      <label className="mt-3 block text-xs text-fg-3" htmlFor={`track-${id}`}>In place of {saved ?? name}</label>
      <input id={`track-${id}`} className="field mt-1 w-full" list={`tracks-${id}`} maxLength={lib?.NAME_LIMIT ?? 48} autoComplete="off" placeholder="Portimão, Istanbul, a name of its own …" value={text} onChange={(e) => setText(e.target.value)} />
      <datalist id={`tracks-${id}`}>{lib?.TRACKS.filter((t) => t.circuit !== name).map((t) => <option key={t.circuit} value={t.circuit}>{t.country}</option>)}</datalist>
      <div className="mt-3 flex min-h-20 items-center gap-3" aria-live="polite">
        {typed && lib && (
          <>
            <svg aria-hidden viewBox="-14 -14 228 228" className={path ? undefined : "is-ring"}><path d={path ?? lib.RING} /></svg>
            <span className="min-w-0 text-[0.8125rem]">
              <b className="block text-fg">{track?.circuit ?? typed}</b>
              <span className="text-fg-3">{same ? "This is what it is called already." : track ? `${track.event}, ${track.country}` : `${lib.raceOf(typed)}. Nobody has an outline of it here, so it is drawn as a ring.`}</span>
            </span>
          </>
        )}
      </div>
      <div className="mt-2 flex flex-wrap gap-2">
        <button type="submit" className={buttonClass("primary", "sm")} disabled={!lib || !typed || same}>Use it</button>
        {saved && <button type="button" className={buttonClass("secondary", "sm")} disabled={!lib} onClick={() => lib?.chooseTrack(id, null)}>Back to {saved}</button>}
      </div>
    </form>
  );
}
