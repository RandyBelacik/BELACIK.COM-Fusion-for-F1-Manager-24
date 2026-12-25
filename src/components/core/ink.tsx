import type { Core } from "@/lib/core/model";
import { inked } from "@/lib/core/shell";

/** A line of the terminal, every part in the colour of what it is. */
export const Ink = ({ core, line }: { core: Core; line: string }) => inked(core, line).map((x, i) => (x.is === "plain" ? x.t : <i key={i} data-ink={x.is}>{x.t}</i>));
