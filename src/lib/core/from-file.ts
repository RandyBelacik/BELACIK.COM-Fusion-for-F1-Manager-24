import type { CanonicalDatasetInput } from "@/ingestion/canonical";
import { loadReference, usesRealHere } from "@/lib/reference/load";
import { graphOfDataset } from "./from-dataset";
import { withRealHistory } from "./real";
import type { CoreGraph } from "./types";

/** The graph of a save that was read in the browser, with the real past of its people unless the visitor wants the save alone. */
export async function graphOfFile(ds: CanonicalDatasetInput): Promise<CoreGraph> {
  const graph = graphOfDataset(ds);
  // The picture does not wait for a file that cannot be fetched: then the save speaks for itself.
  return usesRealHere() ? loadReference().then((ref) => withRealHistory(graph, ref), () => graph) : graph;
}
