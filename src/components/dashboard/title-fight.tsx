import clsx from "clsx";
import Link from "next/link";
import type { CSSProperties } from "react";
import { formText } from "@/components/layout/profile-hero";
import type { LinkedRow } from "@/components/analysis/linked-standings";
import { SERIES_COLORS } from "@/components/charts/palette";
import { DuelLight, type DuelData } from "@/components/stage/duel-light";
import { meet } from "@/components/stage/meet";
import { colorsClash, onDark, resolveSeriesColors, teamColor } from "@/lib/color";
import { fmtPoints } from "@/lib/format";
import type { SeasonOverview } from "@/services/views";

const nth = (n: number) => `${n}${n % 100 > 10 && n % 100 < 14 ? "th" : (["th", "st", "nd", "rd"][n % 10] ?? "th")}`;

/** The two who lead the championship and the distance between them, round by round: the question a season asks. */
export function TitleFight({ ov, rows: [leader, second], remaining, swing, decided }: { ov: SeasonOverview; rows: LinkedRow[]; remaining: number; swing: number | null; decided: boolean }) {
  if (!leader || !second) return null;
  const gap = leader.points - second.points;
  // Two drivers of one team, or two teams that look alike, need two colours to be a fight.
  const same = colorsClash(onDark(leader.color), onDark(second.color));
  const colors: DuelData["colors"] = same ? [leader.color, resolveSeriesColors([{ color: leader.color }, { color: second.color }], SERIES_COLORS).colors[1]] : [leader.color, second.color];
  const leads = ov.rounds.map((_, i) => Math.round(((leader.cumulative[i] ?? 0) - (second.cumulative[i] ?? 0)) * 10) / 10);
  const data: DuelData = {
    names: [leader.shortName, second.shortName], colors, leads,
    rounds: ov.rounds.map((round) => { const race = ov.raceList.find((r) => r.race.round === round)?.race; return { id: race?.id ?? 0, round, name: race?.name ?? "" }; }),
  };
  const seam = meet(gap, leads);
  const most = leads.reduce((a, x) => (Math.abs(x) > Math.abs(a) ? x : a), 0);
  return (
    <section aria-label="Title fight" className="duel">
      <div className="duel-field">
        <DuelLight data={data} label={`${leader.shortName} against ${second.shortName} after each round. Largest lead: ${fmtPoints(Math.abs(most))} for ${most < 0 ? second.shortName : leader.shortName}. Now ${gap === 0 ? "level" : `${fmtPoints(gap)} for ${leader.shortName}`}.`} />
      </div>
      <div className="duel-words" style={{ "--l": `${seam}fr`, "--r": `${1 - seam}fr` } as CSSProperties}>
        <Side row={leader} color={colors[0]} room={seam} place={decided ? "Champion" : "Leader"} />
        <p className="duel-gap">
          <b className="num">{fmtPoints(gap)}</b>
          <span>{gap === 0 ? "level on points" : "points apart"}</span>
        </p>
        <Side row={second} color={colors[1]} room={1 - seam} place="Second" second />
      </div>
      <p className="duel-reads">
        {!decided && remaining > 0 && `${remaining} ${remaining === 1 ? "round is" : "rounds are"} left${swing != null && swing > 0 ? `; ${second.shortName} needs to gain ${swing.toFixed(1)} points in each` : ""}. `}
        {leads.length > 1 && "Every bar is a round, the newest at the bottom, and the two meet where the lead was."}
      </p>
    </section>
  );
}

function Side({ row, color, room, place, second }: { row: LinkedRow; color: string | null; /** Its share of the width. */ room: number; place: string; second?: boolean }) {
  const last = row.form?.at(-1);
  return (
    <div className={clsx("duel-side", second && "is-second")} style={{ "--slab": teamColor(color), "--n": Math.max(7, row.shortName.length), "--room": room } as CSSProperties}>
      <p className="truncate text-xs text-fg-2">
        {place}, {row.teamName}
      </p>
      <Link href={row.href} className="duel-name">
        {row.shortName}
      </Link>
      <p className="text-[0.8125rem] text-fg-2">
        <b className="num display text-[1.1875rem] font-bold text-fg">{fmtPoints(row.points)}</b> pts, {row.wins} {row.wins === 1 ? "win" : "wins"}, {row.podiums} {row.podiums === 1 ? "podium" : "podiums"}
      </p>
      {last && <p className="text-[0.8125rem] text-fg-3">Last race: {last.finishPosition != null ? nth(last.finishPosition) : formText(last)}</p>}
    </div>
  );
}
