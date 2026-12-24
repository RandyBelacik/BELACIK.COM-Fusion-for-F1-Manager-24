import type { ReactNode } from "react";
import { PageHeader } from "@/components/layout/page-header";
import { FixtureBadge } from "@/components/ui/badge";
import { ButtonLink, EmptyState } from "@/components/ui/misc";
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
          <PageHeader title={title} />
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
          <PageHeader title={title} />
          <EmptyState title="No operations data for this career" action={<ButtonLink href="/data/import">Import the save again</ButtonLink>}>
            This career was imported before contracts, finances, facilities, car parts and pit stops were read from the save. Import the same save again to add them.
          </EmptyState>
        </>
      ),
    };
  }
  return { ctx: { season, whole, snapshot } };
}

/** Header of a page that shows the newest dated state of a career, not a season. */
export function StateHeader({ title, ctx, description, actions }: { title: string; ctx: PaddockContext; description?: string; actions?: ReactNode }) {
  return (
    <PageHeader
      title={
        <>
          {title} <FixtureBadge kind={ctx.season.sourceKind} />
        </>
      }
      description={[ctx.snapshot.asOfDate && `on ${fmtDate(ctx.snapshot.asOfDate)}`, description].filter(Boolean).join(", ")}
      actions={actions}
    />
  );
}
