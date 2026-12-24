import type { Metadata } from "next";
import { loadFixtureAction } from "@/app/(app)/data/actions";
import { ShareView } from "@/components/share/share-view";

const says = "A career from F1 Manager 24, race by race. Open it and put your own beside it.";
export const metadata: Metadata = {
  title: "A shared career",
  description: says,
  openGraph: { title: "A shared career in F1 Manager 24", description: says, url: "/share" },
};

/** The career stands behind the # of the address, which a browser never sends. So the server knows nothing about it, and this page is the same for everybody. */
export default function SharePage() {
  return (
    <>
      <noscript><p className="share-plain">The career is read by your browser, and for that this page needs JavaScript.</p></noscript>
      <ShareView demo={loadFixtureAction} />
    </>
  );
}
