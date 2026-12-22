import { ButtonLink, EmptyState } from "@/components/ui/misc";

/** A record of another workspace or a deleted career looks the same as one that never existed. */
export default function AppNotFound() {
  return (
    <EmptyState title="Nothing is stored at this address" action={<ButtonLink href="/dashboard">Go to the overview</ButtonLink>}>
      The record belongs to a career that was removed, or the link is from another workspace.
    </EmptyState>
  );
}
