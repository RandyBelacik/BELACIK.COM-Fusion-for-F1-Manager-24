// Build numbers in the form 0.1.N, where N is the number of things added, changed, fixed or removed so far: the
// entries of CHANGELOG.md. A release with twelve entries raises it by twelve. "Research" and "Process" entries
// describe work and not the product, so they do not count. Used by next.config.ts at build and dev time.
import { execFileSync } from "node:child_process";
import { readFileSync } from "node:fs";

export const VERSION_PREFIX = "0.1";
const NOT_A_CHANGE = ["Research", "Process"];

/** Counts the entries of a changelog; an entry is a line that starts with "- ". */
export function countChanges(changelog) {
  let part = "";
  let n = 0;
  for (const line of changelog.split(/\r?\n/)) {
    if (line.startsWith("## ")) part = "";
    else if (/^[A-Z][a-z]+$/.test(line)) part = line;
    else if (line.startsWith("- ") && !NOT_A_CHANGE.includes(part)) n++;
  }
  return n;
}

/** @returns {Promise<{ version: string; build: number | null; sha: string | null }>} */
export async function resolveBuildInfo() {
  let build = null;
  let sha = process.env.VERCEL_GIT_COMMIT_SHA ?? null;
  try {
    build = countChanges(readFileSync(new URL("../CHANGELOG.md", import.meta.url), "utf8")) || null;
  } catch {
    // no changelog next to the build: "0.1.dev"
  }
  try {
    sha ??= execFileSync("git", ["rev-parse", "HEAD"], { encoding: "utf8", stdio: ["ignore", "pipe", "ignore"] }).trim();
  } catch {
    // built outside a clone
  }
  return { version: `${VERSION_PREFIX}.${build ?? "dev"}`, build, sha: sha ? sha.slice(0, 7) : null };
}

if (import.meta.url === `file://${process.argv[1]}`) {
  resolveBuildInfo().then((info) => console.log(JSON.stringify(info)));
}
