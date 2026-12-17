import type { Metadata } from "next";
import { connection } from "next/server";
import { Suspense } from "react";
import { Shield } from "lucide-react";
import { PageHeader } from "@/components/layout/page-header";
import { ButtonLink, EmptyState, Explain, PageSkeleton } from "@/components/ui/misc";
import { Panel } from "@/components/ui/panel";
import { teamDirectory } from "@/services/views";
import { TeamDirectory } from "./team-directory";

export const metadata: Metadata = { title: "Constructors" };

export default function TeamsPage() {
  return (
    <div className="space-y-4">
      <PageHeader eyebrow="People & teams" title="Constructors" description="Totals across all imported seasons of each team's source." actions={<ButtonLink href="/compare/teams">Compare teams</ButtonLink>} />
      <Suspense fallback={<PageSkeleton />}>
        <Directory />
      </Suspense>
    </div>
  );
}

async function Directory() {
  await connection();
  const rows = await teamDirectory();
  if (!rows.length) {
    return (
      <Panel>
        <EmptyState icon={<Shield className="size-8" strokeWidth={1.25} />} title="No constructors yet" action={<ButtonLink href="/data/import">Import a save</ButtonLink>} />
      </Panel>
    );
  }
  return (
    <Panel flush>
      <TeamDirectory rows={rows} />
      <div className="border-t border-line px-4 pb-3">
        <Explain>Races = race weekends with at least one entry. Points per race = total points (race + sprint) ÷ race weekends.</Explain>
      </div>
    </Panel>
  );
}
