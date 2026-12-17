import { ButtonLink, EmptyState } from "@/components/ui/misc";
import { Panel } from "@/components/ui/panel";

export default function NotFound() {
  return (
    <Panel>
      <EmptyState title="Not found" action={<ButtonLink href="/dashboard">Back to dashboard</ButtonLink>}>
        The record you requested does not exist, or its data source was removed.
      </EmptyState>
    </Panel>
  );
}
