import type { ReactNode } from "react";
import type { CarArea } from "./car-drawing";

/** Icons of the car areas, drawn for Fusion on the 16 px grid and stroke of the interface icons. */
const PATHS: Record<CarArea, ReactNode> = {
  front_wing: <path d="M2 4.5v7M14 4.5v7M2 6.5c3-.6 4.500 1 6 1s3-1.600 6-1M2 9.500c3-.6 4.500 1 6 1s3-1.600 6-1M8 7.500V13" />,
  rear_wing: <path d="M2 3v7.500M14 3v7.500M2 4.500h12M2 7.500h12M8 7.500V13M6 13h4" />,
  floor: <path d="M4.500 2.500h7l1.500 4v5.500l-1.500 1.500h-7L3 12V6.500zM6.500 10v3.500M9.500 10v3.500M8 2.500v5" />,
  side_pods: <path d="M2.500 4.500h3.500v7H2.500zM2.500 7h3.500M10 4.500h3.500v7H10zM10 7h3.500M8 2.500v11" />,
  body: <path d="M1.500 9.500 6 7l1.500-3h2L11 6.500l3.500 1.500v3h-13z" />,
  suspension: <path d="M2 3v10M4.500 5.500 12 7M4.500 11 12 9M12 5v6h2V5zM4.500 5.500V11" />,
  engine: <path d="m3.500 3 3 5.500M12.500 3l-3 5.500M2 4.300l2.700-1.500M14 4.300l-2.700-1.500M5 8.500h6v4.500H5zM8 8.500V13" />,
  ers: <path d="M2.500 5h9.500v7H2.500zM14 7.500v2M8 6 6 8.700h2.800L7 11.300" />,
  gearbox: <path d="M6 9.500a2.700 2.700 0 1 0 0-5.400 2.700 2.700 0 0 0 0 5.400M6 2.500v1.600M6 9.500v1.600M1.700 6.800h1.600M8.700 6.800h1.500M11.500 13.300a2 2 0 1 0 0-4 2 2 0 0 0 0 4" />,
  tyres: <path d="M8 14A6 6 0 1 0 8 2a6 6 0 0 0 0 12M8 10.500a2.500 2.500 0 1 0 0-5 2.500 2.500 0 0 0 0 5M8 2v1.500M8 12.500V14M2 8h1.500M12.500 8H14" />,
  cockpit: <path d="M2 11c.5-4.500 3-6.500 6-6.500s5.500 2 6 6.500M8 4.500V8M4.500 11a3.500 3.500 0 0 1 7 0zM1.500 13.500h13" />,
};
export function PartIcon({ id, size = 16, className }: { id: CarArea; size?: number; className?: string }) {
  return (
    <svg viewBox="0 0 16 16" width={size} height={size} fill="none" stroke="currentColor" strokeWidth={size > 18 ? 1.3 : 1.5} strokeLinecap="round" strokeLinejoin="round" aria-hidden className={className}>
      {PATHS[id]}
    </svg>
  );
}
