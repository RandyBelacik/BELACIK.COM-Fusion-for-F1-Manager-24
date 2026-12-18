import type { Metadata } from "next";
import { connection } from "next/server";
import { Suspense } from "react";
import { UserRound, Users } from "lucide-react";
import { PageHeader } from "@/components/layout/page-header";
import { ButtonLink, EmptyState, Explain, PageSkeleton } from "@/components/ui/misc";
import { Panel } from "@/components/ui/panel";
import { driverDirectory } from "@/services/views";
import { DriverDirectory } from "./driver-directory";

export const metadata: Metadata = { title: "Drivers" };

export default function DriversPage() {
  return (
    <div className="space-y-4">
      <PageHeader icon={<UserRound strokeWidth={1.75} />} title="Drivers" description="Career totals across every imported season." actions={<ButtonLink href="/compare/drivers">Compare drivers</ButtonLink>} />
      <Suspense fallback={<PageSkeleton />}>
        <Directory />
      </Suspense>
    </div>
  );
}

async function Directory() {
  await connection();
  const rows = await driverDirectory();
  if (!rows.length) {
    return (
      <Panel>
        <EmptyState icon={<Users className="size-8" strokeWidth={1.25} />} title="No drivers yet" action={<ButtonLink href="/data/import">Import a save</ButtonLink>} />
      </Panel>
    );
  }
  return (
    <Panel flush>
      <DriverDirectory rows={rows} />
      <div className="border-t border-line px-4 pb-3">
        <Explain>Starts count main races only. Points include sprint points. The save also lists drivers who have not started a race in the imported seasons; clear “Only drivers with starts” to see them.</Explain>
      </div>
    </Panel>
  );
}
