import type { Metadata } from "next";
import { headers } from "next/headers";
import { connection } from "next/server";
import { Suspense } from "react";
import { Stage } from "@/components/stage/stage";
import "@/components/stage/stage-analysis.css";
import { ButtonLink, buttonClass, PageSkeleton } from "@/components/ui/misc";
import { getCurrentWorkspace } from "@/lib/workspace";
import { switchWorkspaceAction } from "../../../data/actions";
import { CopyLink } from "../../../data/sources/copy-link";

export const metadata: Metadata = { title: "Open another workspace", robots: { index: false } };

/** Asked before a private link replaces the workspace this browser remembers (see openWorkspace). */
export default function SwitchPage({ params }: PageProps<"/open/[id]/switch">) {
  return (
    <div>
      <Stage title="Open another workspace" size="workspace" />
      <Suspense fallback={<PageSkeleton />}>
        <Switch params={params} />
      </Suspense>
    </div>
  );
}

async function Switch({ params }: { params: PageProps<"/open/[id]/switch">["params"] }) {
  await connection();
  const [{ id }, ws, h] = await Promise.all([params, getCurrentWorkspace(), headers()]);
  const origin = `${h.get("x-forwarded-proto") ?? "http"}://${h.get("x-forwarded-host") ?? h.get("host") ?? "localhost:3000"}`;
  return (
    <section>
      <h2 className="leaf-title">This browser already has a workspace</h2>
      <div className="space-y-4 text-[0.9375rem] leading-6 text-fg-2">
        <p className="max-w-3xl">
          The link opens a different workspace. This browser remembers one at a time, so your careers stay reachable only through the link below. Save it before you continue.
        </p>
        {ws && <CopyLink href={`${origin}/open/${ws.publicId}`} />}
        <p className="max-w-3xl">Whoever gave you the link can see everything you import into the other workspace.</p>
        <form action={switchWorkspaceAction} className="flex flex-wrap gap-2 pt-2 text-[0.8125rem]">
          <input type="hidden" name="id" value={id} />
          <button className={buttonClass("primary")}>Open the other workspace</button>
          <ButtonLink href="/core">Keep my workspace</ButtonLink>
        </form>
      </div>
    </section>
  );
}
