import type { ReactNode } from "react";

/** Field lines of a small reactor, lit one after the other: something is being read. */
export function WaitRing({ size = 88 }: { size?: number }) {
  return (
    <svg aria-hidden viewBox="-50 -50 100 100" width={size} height={size} className="wait-ring">
      {Array.from({ length: 14 }, (_, i) => <ellipse key={i} rx="45" ry={6 + 2.1 * i} transform={`rotate(${(i * 180) / 14})`} pathLength={100} style={{ animationDelay: `${(-i * 2.6) / 14}s` }} />)}
    </svg>
  );
}
export const Waiting = ({ children }: { children: ReactNode }) => <p className="core-sheet-wait" role="status"><WaitRing size={56} />{children}</p>;
