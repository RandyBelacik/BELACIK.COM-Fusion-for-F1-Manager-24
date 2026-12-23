import { DatabaseZap, Upload } from "lucide-react";
import { loadFixtureAction } from "@/app/(app)/data/actions";
import { ButtonLink, buttonClass } from "@/components/ui/misc";
import { webMutationsEnabled } from "@/lib/mutations";

/** Shown by the Core and the overview while the workspace holds no career. */
export function Welcome() {
  const enabled = webMutationsEnabled();
  return (
    <section className="max-w-2xl py-10">
      <h1 className="display text-[34px] leading-[1.05]">The Core is cold</h1>
      <p className="mt-3 text-[13px] leading-5 text-fg-2">
        It runs on your career. Import an F1 Manager 24 save and every race, contract, pit stop and payment in it lights up. The file is read in your
        browser; only the extracted career data is stored, in a workspace only you can open.
      </p>
      <div className="mt-6 flex flex-wrap items-center gap-2">
        <ButtonLink href="/data/import" variant="primary" className="h-9 px-4">
          <Upload className="size-4" strokeWidth={1.75} /> Import a save
        </ButtonLink>
        {enabled && (
          <form action={loadFixtureAction}>
            <button className={`${buttonClass("secondary")} h-9 px-4`}>
              <DatabaseZap className="size-4" strokeWidth={1.75} /> Load the demo career
            </button>
          </form>
        )}
        <ButtonLink href="/docs" variant="ghost" className="h-9">
          How it works
        </ButtonLink>
      </div>
      <p className="mt-3 text-xs text-fg-3">
        {enabled ? "The demo career is fictional and labelled as such on every page." : "Imports are temporarily disabled on this deployment."}
      </p>
    </section>
  );
}
