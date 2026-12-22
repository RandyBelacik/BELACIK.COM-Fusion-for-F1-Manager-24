/** Writes the metric definitions of src/lib/analytics/definitions.ts into docs/ANALYTICS_METHODOLOGY.md. */
import { readFileSync, writeFileSync } from "node:fs";
import { definitionsMarkdown } from "../src/lib/analytics/definitions";

const FILE = "docs/ANALYTICS_METHODOLOGY.md";
const [START, END] = ["<!-- metrics:start -->", "<!-- metrics:end -->"];
const text = readFileSync(FILE, "utf8");
const [a, b] = [text.indexOf(START), text.indexOf(END)];
if (a < 0 || b < a) throw new Error(`${FILE} lacks the markers ${START} and ${END}`);
writeFileSync(FILE, `${text.slice(0, a + START.length)}\n\n${definitionsMarkdown()}\n\n${text.slice(b)}`);
