import { ROLE_LABEL, seatLabel } from "@/components/extended/labels";
import { StatTable } from "@/components/tables/stat-table";
import { attributeAverage } from "@/lib/analytics";
import { ageAt, humanize } from "@/lib/format";
import type { getTeamExtended, listFacilityHistory } from "@/services/extended";

type Extended = Awaited<ReturnType<typeof getTeamExtended>>;

/** People under contract and the headquarters buildings. */
export function TeamOrganisation({ people, staffAttrs, facilities, history, asOf }: Pick<Extended, "people" | "staffAttrs" | "facilities"> & { history: Awaited<ReturnType<typeof listFacilityHistory>>; asOf: string | null }) {
  const attrs = Map.groupBy(staffAttrs, (a) => a.staffId);
  const roles = [...new Set(staffAttrs.map((a) => a.attribute))].sort();
  const staff = people.filter((p) => p.staff);
  const drivers = people.filter((p) => p.driver).sort((a, b) => a.c.positionInTeam - b.c.positionInTeam);
  const lastUpgrade = new Map<string, string>();
  for (const h of history) if (!lastUpgrade.has(h.facility)) lastUpgrade.set(h.facility, h.completedDate);
  return (
    <div className="grid grid-cols-[minmax(0,1fr)] items-start gap-14 xl:grid-cols-2">
      <div className="space-y-14">
        <StatTable
          id="team-drivers"
          level="primary"
          title="Drivers"
          noun={["driver", "drivers"]}
          source="Stored contracts. Positions above 3 are shown as stored; their meaning is not verified."
          columns={[
            { key: "name", label: "Driver" },
            { key: "seat", label: "Seat", mute: true },
            { key: "age", label: "Age", format: "int", priority: 2 },
            { key: "salary", label: "Salary", format: "money" },
            { key: "end", label: "Until", align: "right", firstDir: "asc" },
          ]}
          rows={drivers.map(({ c, driver }) => ({
            id: c.id,
            href: `/drivers/${driver!.id}?tab=contract`,
            cells: { name: `${driver!.firstName} ${driver!.lastName}`, seat: seatLabel(c.positionInTeam), age: ageAt(driver!.dateOfBirth, asOf), salary: c.salary, end: c.endSeason },
          }))}
        />
        <StatTable
          id="team-staff"
          title="Key staff"
          noun={["person", "people"]}
          source="The mean of the attributes is our own summary, not the rating shown in the game. Single attributes are in the column menu."
          columns={[
            { key: "name", label: "Name" },
            { key: "role", label: "Role", mute: true },
            { key: "mean", label: "Mean of attributes", format: "dec1", strong: true },
            { key: "age", label: "Age", format: "int", priority: 2 },
            { key: "salary", label: "Salary", format: "money" },
            { key: "end", label: "Until", align: "right", firstDir: "asc" },
            ...roles.map((r) => ({ key: r, label: humanize(r), format: "int" as const, hidden: true })),
          ]}
          rows={staff.map(({ c, staff: s }) => {
            const own = attrs.get(s!.id) ?? [];
            return {
              id: c.id,
              cells: { name: `${s!.firstName} ${s!.lastName}`, role: ROLE_LABEL[s!.role], mean: attributeAverage(own), age: ageAt(s!.dateOfBirth, asOf), salary: c.salary, end: c.endSeason, ...Object.fromEntries(own.map((a) => [a.attribute, a.value])) },
            };
          })}
        />
      </div>
      <StatTable
        id="team-buildings"
        title="Buildings"
        noun={["building", "buildings"]}
        source="Stored level and state of repair, 100 % is new. A dash in the level column means the building does not exist yet."
        columns={[
          { key: "name", label: "Building" },
          { key: "level", label: "Level", format: "int", strong: true },
          { key: "condition", label: "Condition", format: "pct", firstDir: "asc" },
          { key: "upgraded", label: "Last upgrade", format: "date", mute: true },
        ]}
        rows={facilities.map((f) => ({
          id: f.facility,
          cells: { name: f.facility, level: f.level || null, condition: f.level && f.condition != null ? { v: f.condition, bar: f.condition } : null, upgraded: lastUpgrade.get(f.facility) ?? null },
        }))}
      />
    </div>
  );
}
