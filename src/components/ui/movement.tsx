/**
 * Change of championship position since the previous round (standingsMovement in lib/analytics/standings.ts).
 * Direction is carried by the glyph and the words, not by colour alone.
 */
export function MovementCell({ value }: { value: number | "new" | undefined }) {
  if (value === undefined) return <span className="text-fg-3">—</span>;
  if (value === "new")
    return (
      <span className="text-[0.6875rem] text-fg-3" title="No result before the latest round">
        new
      </span>
    );
  if (value === 0)
    return (
      <span className="text-fg-3" title="Same position as after the previous round">
        <span aria-hidden>=</span>
        <span className="sr-only">No change</span>
      </span>
    );
  const up = value > 0;
  return (
    <span
      className={`num whitespace-nowrap text-[0.75rem] ${up ? "text-pos" : "text-neg"}`}
      title={`${up ? "Up" : "Down"} ${Math.abs(value)} since the previous round`}
    >
      <span aria-hidden>{up ? "▲" : "▼"}</span>
      <span className="sr-only">{up ? "Up" : "Down"}</span> {Math.abs(value)}
    </span>
  );
}
