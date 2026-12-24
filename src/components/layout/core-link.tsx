import { Atom, Share2 } from "lucide-react";
import { ButtonLink } from "@/components/ui/misc";

/** From a page to the same thing in the Core. `node` is its key there, for example `driver:12`. */
export function CoreLink({ node, view, label = "Trace in the Core" }: { node?: string; view?: string; label?: string }) {
  const q = new URLSearchParams({ ...(view ? { season: view } : {}), ...(node ? { node } : {}) });
  return (
    <ButtonLink href={`/core${q.size ? `?${q}` : ""}`}>
      <Atom aria-hidden className="size-3.5 text-accent" strokeWidth={1.75} /> {label}
    </ButtonLink>
  );
}

/** Opens the picture of the Core that can be shared, about a driver or constructor or about the own career. */
export function ShareLink({ node = "1" }: { node?: string }) {
  return (
    <ButtonLink variant="ghost" href={`/core?share=${node}`} title="A picture of the Core with this career on it, and a link others can compare with">
      <Share2 aria-hidden className="size-3.5" strokeWidth={1.75} /> Share
    </ButtonLink>
  );
}
