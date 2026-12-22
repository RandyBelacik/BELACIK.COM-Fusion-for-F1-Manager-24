/** What changed between two dated states of one career. */

export type DriverState = {
  driverId: number;
  teamId: number | null;
  positionInTeam: number | null;
  contractEndSeason: number | null;
  salary: number | null;
  mentality: number | null;
  marketability: number | null;
  attributes: Record<string, [number, number | null]>;
};
export type TeamState = { teamId: number; balance: number | null; facilities: Record<string, [number, number | null]> };
export type CareerState = { asOfDate: string; drivers: DriverState[]; teams: TeamState[] };

export type DriverChange = {
  driverId: number;
  /** Both states know the driver; otherwise the driver appeared or left. */
  presence: "both" | "new" | "gone";
  rating: { before: number | null; after: number | null; delta: number | null };
  attributes: { key: string; before: number; after: number }[];
  team: { before: number | null; after: number | null } | null;
  contractEnd: { before: number | null; after: number | null } | null;
  salary: { before: number | null; after: number | null } | null;
};
export type TeamChange = {
  teamId: number;
  balance: { before: number | null; after: number | null; delta: number | null };
  upgrades: { facility: string; before: number; after: number }[];
};

/** Mean attribute on a 0–100 scale; null without attributes. */
export function ratingOf(attributes: Record<string, [number, number | null]>): number | null {
  const xs = Object.values(attributes).flatMap(([v, max]) => (max === 0 ? [] : [max ? (v / max) * 100 : v]));
  return xs.length ? xs.reduce((a, b) => a + b, 0) / xs.length : null;
}
const delta = (a: number | null, b: number | null) => (a == null || b == null ? null : b - a);
const changed = <T,>(before: T, after: T) => (before === after ? null : { before, after });

export function compareStates(before: CareerState, after: CareerState): { drivers: DriverChange[]; teams: TeamChange[] } {
  const a = new Map(before.drivers.map((d) => [d.driverId, d]));
  const b = new Map(after.drivers.map((d) => [d.driverId, d]));
  const drivers = [...new Set([...a.keys(), ...b.keys()])].map((driverId): DriverChange => {
    const x = a.get(driverId);
    const y = b.get(driverId);
    const rating = { before: x ? ratingOf(x.attributes) : null, after: y ? ratingOf(y.attributes) : null };
    return {
      driverId,
      presence: x && y ? "both" : y ? "new" : "gone",
      rating: { ...rating, delta: delta(rating.before, rating.after) },
      attributes: x && y ? Object.entries(y.attributes).flatMap(([key, [v]]) => (x.attributes[key] && x.attributes[key][0] !== v ? [{ key, before: x.attributes[key][0], after: v }] : [])) : [],
      team: x && y ? changed(x.teamId, y.teamId) : null,
      contractEnd: x && y ? changed(x.contractEndSeason, y.contractEndSeason) : null,
      salary: x && y ? changed(x.salary, y.salary) : null,
    };
  });
  const teamsBefore = new Map(before.teams.map((t) => [t.teamId, t]));
  const teams = after.teams.map((t): TeamChange => {
    const x = teamsBefore.get(t.teamId);
    return {
      teamId: t.teamId,
      balance: { before: x?.balance ?? null, after: t.balance, delta: delta(x?.balance ?? null, t.balance) },
      upgrades: Object.entries(t.facilities).flatMap(([facility, [level]]) => (x?.facilities[facility] && x.facilities[facility][0] !== level ? [{ facility, before: x.facilities[facility][0], after: level }] : [])),
    };
  });
  return { drivers, teams };
}
