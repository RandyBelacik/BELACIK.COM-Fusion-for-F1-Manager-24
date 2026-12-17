/** Display labels for coded values of the extended save data. */

export const SERIES_LABEL: Record<number, string> = {
  1: "Formula 1",
  2: "Formula 2",
  3: "Formula 3",
};

export const ROLE_LABEL: Record<string, string> = {
  technical_chief: "Technical chief",
  race_engineer: "Race engineer",
  head_of_aerodynamics: "Head of aerodynamics",
  sporting_director: "Sporting director",
};

/** Staff_Contracts.PosInTeam for drivers: 1 and 2 are the race seats, 3 the reserve. Other values are
 *  shown as they are because their meaning has not been verified. */
export function seatLabel(pos: number) {
  if (pos === 1 || pos === 2) return `Race seat ${pos}`;
  if (pos === 3) return "Reserve driver";
  return `Position ${pos} (unverified)`;
}

export const PART_ORDER = ["engine", "ers", "gearbox", "body", "front_wing", "rear_wing", "side_pods", "underfloor", "floor", "suspension"];
