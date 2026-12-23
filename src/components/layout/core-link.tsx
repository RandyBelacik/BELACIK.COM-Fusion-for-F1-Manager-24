import { Atom } from "lucide-react";
import { ButtonLink } from "@/components/ui/misc";

/** From a page to the same thing in the Core. `node` is its key there, for example `driver:12`. */
export function CoreLink({ node, season, label = "Trace in the Core" }: { node?: string; season?: number | null; label?: string }) {
  const q = new URLSearchParams({ ...(season != null ? { season: String(season) } : {}), ...(node ? { node } : {}) });
  return (
    <ButtonLink href={`/core${q.size ? `?${q}` : ""}`}>
      <Atom aria-hidden className="size-3.5 text-accent" strokeWidth={1.75} /> {label}
    </ButtonLink>
  );
}
