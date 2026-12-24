/** What an entry of the changelog did. Anything that is neither changed nor fixed nor removed was added. */
export type ChangeKind = "added" | "changed" | "fixed" | "removed";
export type Release = { title: string; kinds: ChangeKind[] };

const KINDS: Record<string, ChangeKind> = { Changed: "changed", Fixed: "fixed", Security: "fixed", Removed: "removed" };

/** The releases of a changelog, the oldest first, with the kind of every entry. Counts as `scripts/build-number.mjs` does. */
export function releasesOf(changelog: string): Release[] {
  const list: Release[] = [];
  let part = "";
  for (const line of changelog.split(/\r?\n/)) {
    if (line.startsWith("## ")) { part = ""; list.push({ title: line.slice(3).trim(), kinds: [] }); }
    else if (/^[A-Z][a-z]+$/.test(line)) part = line;
    else if (line.startsWith("- ") && part !== "Research" && part !== "Process") list.at(-1)?.kinds.push(KINDS[part] ?? "added");
  }
  return list.filter((r) => r.kinds.length).reverse();
}
