import Link from "next/link";
import type { CSSProperties } from "react";
import { treemap } from "@/lib/core/drawn";

export type OutlineItem = { id: string; label: string; tables: number; fields: number; /** Share of the fields that an import reads, 0 to 1. */ read: number };

const [W, H] = [1000, 340];
/** What a save holds, before one is open: a block for every subject, as large as its number of fields, lit from below as far as an import reads it. */
export function SaveOutline({ items }: { items: OutlineItem[] }) {
  const sum = (k: "tables" | "fields") => items.reduce((n, i) => n + i[k], 0).toLocaleString("en-GB");
  const boxes = treemap(items.map((i) => i.fields), W, H).sort((a, b) => a.i - b.i);
  return (
    <section aria-labelledby="outline" className="leaf">
      <h2 id="outline" className="leaf-title">Inside a save<small>{sum("tables")} tables, {sum("fields")} fields. The larger a block, the more fields; the light in it is what an import reads.</small></h2>
      <ul className="outline-map">
        {boxes.map(({ i, x, y, w, h }) => {
          const item = items[i];
          const text = `${item.label}: ${item.fields} fields in ${item.tables} ${item.tables === 1 ? "table" : "tables"}, ${Math.round(item.read * 100)}% read`;
          return (
            <li key={item.id} title={text} style={{ "--x": x / W, "--y": y / H, "--w": w / W, "--h": h / H, "--read": item.read } as CSSProperties}>
              <i aria-hidden />
              <span>{item.label}</span>
              <b>{item.fields}</b>
              <small>{item.tables} {item.tables === 1 ? "table" : "tables"}, {Math.round(item.read * 100)}% read</small>
            </li>
          );
        })}
      </ul>
      <p className="pt-6 text-xs text-fg-3">
        Counted from every field seen so far, in the saves of two careers.{" "}
        <Link href="/data/coverage" className="link">
          Field coverage of your career
        </Link>
      </p>
    </section>
  );
}
