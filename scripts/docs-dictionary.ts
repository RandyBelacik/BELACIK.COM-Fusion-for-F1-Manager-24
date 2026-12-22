/** Writes docs/DATA_DICTIONARY.md from the field registry. */
import { writeFileSync } from "node:fs";
import { dictionaryMarkdown } from "../src/ingestion/registry/dictionary";
import registry from "../src/ingestion/registry/f1m24.json";
import type { Registry } from "../src/ingestion/registry/types";

writeFileSync("docs/DATA_DICTIONARY.md", dictionaryMarkdown(registry as unknown as Registry));
