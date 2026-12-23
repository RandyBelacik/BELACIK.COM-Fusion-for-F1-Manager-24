import type { GamePart } from "@/components/car/car-drawing";

/** Parts that the search offers. The full descriptions stay in `lib/car-knowledge.ts`, so that not every page loads them. */
const LABELS: Record<GamePart, string> = {
  front_wing: "Front wing",
  suspension: "Suspension",
  side_pods: "Side pods",
  body: "Chassis and engine cover",
  floor: "Floor and diffuser",
  rear_wing: "Rear wing",
  ers: "Energy recovery (ERS)",
  engine: "Engine",
  gearbox: "Gearbox",
};
export const CAR_PARTS = Object.entries(LABELS).map(([id, label]) => ({ id: id as GamePart, label }));
