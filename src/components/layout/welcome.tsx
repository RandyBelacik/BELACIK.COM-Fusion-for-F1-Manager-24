import { DatabaseZap, Upload } from "lucide-react";
import { loadFixtureAction } from "@/app/(app)/data/actions";
import { ColdLight } from "@/components/stage/cold-light";
import { Stage } from "@/components/stage/stage";
import { ButtonLink, buttonClass } from "@/components/ui/misc";
import { webMutationsEnabled } from "@/lib/mutations";

/** Shown by the Core and the overview while the workspace holds no career. */
export function Welcome() {
  const enabled = webMutationsEnabled();
  return (
    <Stage
      tall
      title="The Core is cold"
      art={<ColdLight />}
      description="It runs on your career. Import an F1 Manager 24 save and every race, contract, pit stop and payment in it lights up. The file is read in your browser; only the extracted career data is stored, in a workspace only you can open."
      actions={<>
        <ButtonLink href="/data/import" variant="primary" className="h-11 px-5">
          <Upload className="size-4" strokeWidth={1.75} /> Import a save
        </ButtonLink>
        {enabled && (
          <form action={loadFixtureAction}>
            <button className={`${buttonClass("secondary")} h-11 px-5`}>
              <DatabaseZap className="size-4" strokeWidth={1.75} /> Load the demo career
            </button>
          </form>
        )}
        <ButtonLink href="/docs" variant="ghost" className="h-11">
          How it works
        </ButtonLink>
      </>}
      reads={enabled ? "The demo career is fictional and labelled as such on every page." : "Imports are temporarily disabled on this deployment."}
    />
  );
}
