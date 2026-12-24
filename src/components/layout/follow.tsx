"use client";

import { Star } from "lucide-react";
import clsx from "clsx";
import { FOLLOW_KEY, follows, followedLinks, MAX_FOLLOWED, NOBODY, parseFollowed, withFollowed, type Followed } from "@/lib/follow";
import { buttonClass } from "@/components/ui/misc";
import { useStored } from "@/lib/use-stored";

export const useFollowed = () => useStored<Followed[]>(FOLLOW_KEY, NOBODY, parseFollowed);

/** Follows a driver or a constructor: a mark at the name in every table, a name in the Core, a line on the overview. */
export function FollowButton({ who, tool }: { who: Followed; /** As a tool of the Core. */ tool?: boolean }) {
  const [list, set] = useFollowed();
  const on = follows(list, who);
  const full = !on && list.length >= MAX_FOLLOWED;
  return (
    <button
      type="button" aria-pressed={on} disabled={full} onClick={() => set(withFollowed(list, who, !on))}
      title={full ? `${MAX_FOLLOWED} are followed already` : on ? `Stop following ${who.n}` : `Follow ${who.n}: marked in every table, named in the Core, with news on the overview`}
      className={tool ? "core-tool" : clsx(buttonClass("ghost"), on && "text-fg")}
    >
      <Star aria-hidden className={clsx("size-3.5", on && "text-accent")} fill={on ? "currentColor" : "none"} strokeWidth={1.75} /> {on ? "Following" : "Follow"}
    </button>
  );
}

/** The mark at the names of those who are followed. One rule of style, so no table has to know about it. `::after` belongs to the link that fills a row. */
export function FollowMarks() {
  const [list] = useFollowed();
  if (!list.length) return null;
  const links = `tbody a:is(${followedLinks(list).join(",")})`;
  return <style>{`${links}::before{content:"\\2605" / "followed ";order:9;margin-inline:.1em .35em;font-size:.72em;color:var(--color-accent);vertical-align:.1em}${links}{font-weight:700;color:var(--color-fg)}`}</style>;
}
