import type { CSSProperties } from "react";
import { ROLE_LABEL, seatLabel } from "@/components/extended/labels";
import { StatTable } from "@/components/tables/stat-table";
import { attributeAverage } from "@/lib/analytics";
import { teamColor } from "@/lib/color";
import { ageAt, fmtPercent, humanize } from "@/lib/format";
import type { getTeamExtended, listFacilityHistory } from "@/services/extended";
import "@/components/stage/stage-people.css";

type Extended = Awaited<ReturnType<typeof getTeamExtended>>;

/** People under contract and the headquarters buildings. */
export function TeamOrganisation({ people, staffAttrs, facilities, history, asOf, color }: Pick<Extended, "people" | "staffAttrs" | "facilities"> & { history: Awaited<ReturnType<typeof listFacilityHistory>>; asOf: string | null; color: string | null }) {
  const attrs = Map.groupBy(staffAttrs, (a) => a.staffId);
  const roles = [...new Set(staffAttrs.map((a) => a.attribute))].sort();
  const staff = people.filter((p) => p.staff);
  const drivers = people.filter((p) => p.driver).sort((a, b) => a.c.positionInTeam - b.c.positionInTeam);
  const lastUpgrade = new Map<string, string>();
  for (const h of history) if (!lastUpgrade.has(h.facility)) lastUpgrade.set(h.facility, h.completedDate);
  const built = facilities.filter((f) => f.level).sort((a, b) => b.level! - a.level! || (b.condition ?? 0) - (a.condition ?? 0));
  return (
    <div className="space-y-16">
    {built.length > 0 && (
      <section aria-label="Level and condition of every building">
        <ol className="levels" style={{ "--c": teamColor(color), "--count": built.length } as CSSProperties}>
          {built.map((f) => (
            <li key={f.facility} style={{ "--level": f.level, "--fit": f.condition ?? 1 } as CSSProperties}>
              <b><span className="sr-only">Level </span>{f.level}</b>
              <i aria-hidden />
              <span>{f.facility}<small>{f.condition == null ? "—" : fmtPercent(f.condition, 0)}</small></span>
            </li>
          ))}
        </ol>
        <p className="mt-4 text-xs text-fg-3">A step for every level. The brighter, the better its state of repair, which stands under the name.</p>
      </section>
    )}
    <div className="grid grid-cols-[minmax(0,1fr)] items-start gap-14 xl:grid-cols-2">
      <div className="space-y-14">
        <StatTable
          id="team-drivers"
          level="primary"
          title="Drivers"
          noun={["driver", "drivers"]}
          sort={{ key: "salary", dir: "desc" }}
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
            cells: { name: { v: `${driver!.firstName} ${driver!.lastName}`, color }, seat: seatLabel(c.positionInTeam), age: ageAt(driver!.dateOfBirth, asOf), salary: c.salary, end: c.endSeason },
          }))}
        />
        <StatTable
          id="team-staff"
          title="Key staff"
          noun={["person", "people"]}
          sort={{ key: "salary", dir: "desc" }}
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
              cells: { name: { v: `${s!.firstName} ${s!.lastName}`, color }, role: ROLE_LABEL[s!.role], mean: attributeAverage(own), age: ageAt(s!.dateOfBirth, asOf), salary: c.salary, end: c.endSeason, ...Object.fromEntries(own.map((a) => [a.attribute, a.value])) },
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
          cells: { name: { v: f.facility, color }, level: f.level || null, condition: f.level && f.condition != null ? { v: f.condition, bar: f.condition } : null, upgraded: lastUpgrade.get(f.facility) ?? null },
        }))}
      />
    </div>
    </div>
  );
}
