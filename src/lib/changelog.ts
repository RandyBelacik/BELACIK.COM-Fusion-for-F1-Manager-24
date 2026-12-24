/** What an entry of the changelog did. Anything that is neither changed nor fixed nor removed was added. */
export type ChangeKind = "added" | "changed" | "fixed" | "removed";
export type Change = { kind: ChangeKind; /** As written, with the marks for bold, slanted and code. */ text: string };
export type Release = { title: string; /** The number of the build, or the range of them. */ build: string; changes: Change[] };

const KINDS: Record<string, ChangeKind> = { Changed: "changed", Fixed: "fixed", Security: "fixed", Removed: "removed" };

/** The releases of a changelog, the oldest first, with every entry as it was written. Counts as `scripts/build-number.mjs` does. */
export function releasesOf(changelog: string): Release[] {
  const list: Release[] = [];
  let part = "";
  let open: Change | null = null;
  for (const line of changelog.split(/\r?\n/)) {
    if (line.startsWith("## ")) {
      const [, title, build] = /^(.*?)(?: \(Builds? (.+)\))?$/.exec(line.slice(3).trim())!;
      [part, open] = ["", null];
      list.push({ title, build: build ?? "", changes: [] });
    } else if (/^[A-Z][a-z]+$/.test(line)) [part, open] = [line, null];
    else if (line.startsWith("- ")) {
      open = null;
      if (part === "Research" || part === "Process" || !list.length) continue;
      list.at(-1)!.changes.push((open = { kind: KINDS[part] ?? "added", text: line.slice(2).trim() }));
    } else if (open && /^\s+\S/.test(line)) open.text += ` ${line.trim()}`;
    else open = null;
  }
  return list.filter((r) => r.changes.length).reverse();
}

/** An entry in pieces: plain, bold, slanted or code. */
export const piecesOf = (text: string): { as: "b" | "em" | "code" | null; text: string }[] =>
  text.split(/(\*\*[^*]+\*\*|`[^`]+`|\*[^*\s][^*]*\*)/).filter(Boolean).map((x) =>
    x.startsWith("**") && x.length > 4 ? { as: "b", text: x.slice(2, -2) } : x.length > 2 && x.startsWith("`") ? { as: "code", text: x.slice(1, -1) } : x.length > 2 && /^\*[^*]+\*$/.test(x) ? { as: "em", text: x.slice(1, -1) } : { as: null, text: x });
