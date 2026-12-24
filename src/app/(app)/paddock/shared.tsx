import type { ReactNode } from "react";
import { Stage } from "@/components/stage/stage";
import { FixtureBadge } from "@/components/ui/badge";
import { ButtonLink, EmptyState } from "@/components/ui/misc";
import "@/components/stage/stage-ops.css";
import { fmtDate } from "@/lib/format";
import { resolveSeason, type SeasonSummary } from "@/services/data";
import { getSnapshot } from "@/services/extended";

export type PaddockContext = {
  season: SeasonSummary;
  /** The entire career is asked for. */
  whole: boolean;
  snapshot: NonNullable<Awaited<ReturnType<typeof getSnapshot>>>;
};

/**
 * Resolves the season (and so the career) of an Operations page. Returns a ready-made page when there is
 * no data or the career was imported before extended data existed.
 */
export async function loadPaddock(title: string, requested: string | string[] | undefined): Promise<{ ctx: PaddockContext } | { page: ReactNode }> {
  const { season, whole } = await resolveSeason(requested);
  if (!season) {
    return {
      page: (
        <>
          <Stage title={title} />
          <EmptyState title="No career imported yet" action={<ButtonLink href="/data/import">Import a save</ButtonLink>} />
        </>
      ),
    };
  }
  const snapshot = await getSnapshot(season.sourceId);
  if (!snapshot) {
    return {
      page: (
        <>
          <Stage title={title} />
          <EmptyState title="No operations data for this career" action={<ButtonLink href="/data/import">Import the save again</ButtonLink>}>
            This career was imported before contracts, finances, facilities, car parts and pit stops were read from the save. Import the same save again to add them.
          </EmptyState>
        </>
      ),
    };
  }
  return { ctx: { season, whole, snapshot } };
}

/** Opening of a page that shows the newest dated state of a career, not a season. `span` names a period of its own. */
export function StateStage({ title, ctx, span, ...rest }: { title: string; ctx: PaddockContext; span?: string; description?: string; art?: ReactNode; reads?: ReactNode; color?: string | null; tall?: boolean; actions?: ReactNode; children?: ReactNode }) {
  const date = ctx.snapshot.asOfDate;
  return <Stage title={title} kicker={span ?? (date ? `State of ${fmtDate(date)}` : undefined)} badge={<FixtureBadge kind={ctx.season.sourceKind} />} {...rest} />;
}

/** The figure a page opens with, set large, and at most two quieter ones beside it. */
export function StageFigures({ items }: { items: { label: string; value: string }[] }) {
  const known = items.filter((x) => x.value !== "—");
  if (!known.length) return null;
  return (
    <dl className="ops-figure">
      {known.map((x) => (
        <div key={x.label}>
          <dt>{x.label}</dt>
          <dd>{x.value}</dd>
        </div>
      ))}
    </dl>
  );
}
