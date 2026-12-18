import type { ReactNode } from "react";
import { Briefcase, DatabaseZap, RefreshCw } from "lucide-react";
import { PageHeader } from "@/components/layout/page-header";
import { FixtureBadge } from "@/components/ui/badge";
import { ButtonLink, EmptyState } from "@/components/ui/misc";
import { Panel } from "@/components/ui/panel";
import { SeasonSelect } from "@/components/ui/season-select";
import { fmtDate } from "@/lib/format";
import { resolveSeason, type SeasonSummary } from "@/services/data";
import { getSnapshot } from "@/services/extended";

export type PaddockContext = {
  season: SeasonSummary;
  all: SeasonSummary[];
  snapshot: NonNullable<Awaited<ReturnType<typeof getSnapshot>>>;
};

/**
 * Resolves the season (and so the career) of a Paddock page. Returns a ready-made page when there is
 * no data or the career was imported before extended data existed.
 */
export async function loadPaddock(title: string, requested: string | string[] | undefined): Promise<{ ctx: PaddockContext } | { page: ReactNode }> {
  const { season, all } = await resolveSeason(requested);
  if (!season) {
    return {
      page: (
        <div className="space-y-4">
          <PageHeader icon={<Briefcase strokeWidth={1.75} />} eyebrow="Operations" title={title} />
          <Panel>
            <EmptyState
              icon={<DatabaseZap className="size-8" strokeWidth={1.25} />}
              title="No career imported yet"
              action={<ButtonLink href="/data/import">Import a save</ButtonLink>}
            />
          </Panel>
        </div>
      ),
    };
  }
  const snapshot = await getSnapshot(season.sourceId);
  if (!snapshot) {
    return {
      page: (
        <div className="space-y-4">
          <PaddockHeader title={title} season={season} all={all} />
          <Panel>
            <EmptyState
              icon={<RefreshCw className="size-8" strokeWidth={1.25} />}
              title="No paddock data for this career"
              action={<ButtonLink href="/data/import">Import the save again</ButtonLink>}
            >
              {season.sourceKind === "dev_fixture"
                ? "The demo championship only contains results."
                : "This career was imported before contracts, finances, facilities, car parts and pit stops were read from the save. Import the same save again to add them."}
            </EmptyState>
          </Panel>
        </div>
      ),
    };
  }
  return { ctx: { season, all, snapshot } };
}

export function PaddockHeader({
  title,
  season,
  all,
  asOf,
  description,
}: {
  title: string;
  season: SeasonSummary;
  all: SeasonSummary[];
  asOf?: string | null;
  description?: ReactNode;
}) {
  return (
    <PageHeader icon={<Briefcase strokeWidth={1.75} />}
      eyebrow="Operations"
      title={
        <span className="flex items-center gap-2">
          {title} <FixtureBadge kind={season.sourceKind} />
        </span>
      }
      description={description}
      meta={[
        { label: "Career", value: season.sourceName },
        { label: "Save date", value: asOf ? fmtDate(asOf) : null },
      ]}
      actions={
        <SeasonSelect
          value={season.id}
          options={all.map((s) => ({
            id: s.id,
            label: `${s.year}, ${s.sourceName}`,
          }))}
        />
      }
    />
  );
}
