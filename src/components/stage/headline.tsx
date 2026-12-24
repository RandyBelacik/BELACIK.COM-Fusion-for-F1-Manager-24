import type { CSSProperties, ReactNode } from "react";
import { teamColor } from "@/lib/color";
import "./stage-people.css";

/** One amount as the headline of a page: its figure as large as the page allows, and its light on a scale that ends at `most`. */
export function Headline({ value, text, most, label, scale, color, children }: { value: number; text: string; most: number; label: ReactNode; /** What the end of the scale is. */ scale?: ReactNode; color: string | null; children?: ReactNode }) {
  return (
    <section className="headline" style={{ "--c": teamColor(color), "--v": Math.max(0, Math.min(1, value / (most || 1))) } as CSSProperties}>
      <p><b>{text}</b><span>{label}</span></p>
      <i aria-hidden />
      {(scale || children) && <div>{children}{scale && <span className="headline-end">{scale}</span>}</div>}
    </section>
  );
}
