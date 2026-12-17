// Build numbers in the form 0.1.N, where N is the number of commits reachable from the built
// commit (so every change on main raises it by one). Used by next.config.ts at build/dev time.
//
// Vercel clones repositories shallowly (about 10 commits), so a plain `git rev-list --count`
// would be wrong there. Order of attempts:
//   1. full local history          -> git rev-list --count HEAD
//   2. shallow clone of the public repository -> git fetch --unshallow, then count
//   3. GitHub REST API (commits list, per_page=1, read the last page number)
//   4. give up: "0.1.dev"
import { execFileSync } from "node:child_process";

export const VERSION_PREFIX = "0.1";
const REPO = "RandyBelacik/BELACIK.COM-Fusion-for-F1-Manager-24";

function git(args, timeout = 20_000) {
  return execFileSync("git", args, { encoding: "utf8", stdio: ["ignore", "pipe", "ignore"], timeout }).trim();
}

function countLocal() {
  if (git(["rev-parse", "--is-shallow-repository"]) === "true") {
    const owner = process.env.VERCEL_GIT_REPO_OWNER;
    const slug = process.env.VERCEL_GIT_REPO_SLUG;
    const repo = owner && slug ? `${owner}/${slug}` : REPO;
    git(["fetch", "--unshallow", "--quiet", `https://github.com/${repo}.git`, "HEAD"], 60_000);
    if (git(["rev-parse", "--is-shallow-repository"]) === "true") return null;
  }
  const n = Number(git(["rev-list", "--count", "HEAD"]));
  return Number.isInteger(n) && n > 0 ? n : null;
}

async function countViaApi(sha) {
  const owner = process.env.VERCEL_GIT_REPO_OWNER;
  const slug = process.env.VERCEL_GIT_REPO_SLUG;
  const repo = owner && slug ? `${owner}/${slug}` : REPO;
  const res = await fetch(`https://api.github.com/repos/${repo}/commits?sha=${encodeURIComponent(sha)}&per_page=1`, {
    headers: { Accept: "application/vnd.github+json", "User-Agent": "build-number" },
    signal: AbortSignal.timeout(10_000),
  });
  if (!res.ok) return null;
  const last = /[?&]page=(\d+)>;\s*rel="last"/.exec(res.headers.get("link") ?? "");
  if (last) return Number(last[1]);
  const body = await res.json();
  return Array.isArray(body) && body.length === 1 ? 1 : null;
}

/** @returns {Promise<{ version: string; build: number | null; sha: string | null }>} */
export async function resolveBuildInfo() {
  let sha = process.env.VERCEL_GIT_COMMIT_SHA ?? null;
  let build = null;
  try {
    sha ??= git(["rev-parse", "HEAD"]);
    build = countLocal();
  } catch {
    build = null;
  }
  if (build == null && sha) {
    try {
      build = await countViaApi(sha);
    } catch {
      build = null;
    }
  }
  return { version: `${VERSION_PREFIX}.${build ?? "dev"}`, build, sha: sha ? sha.slice(0, 7) : null };
}

if (import.meta.url === `file://${process.argv[1]}`) {
  resolveBuildInfo().then((info) => console.log(JSON.stringify(info)));
}
