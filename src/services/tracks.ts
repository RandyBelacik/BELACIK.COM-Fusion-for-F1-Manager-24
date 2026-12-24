import "server-only";
import { eq, inArray } from "drizzle-orm";
import { cookies } from "next/headers";
import { cache } from "react";
import { circuits, races } from "@/db/schema";
import { nameTracks, readChosen, type Track, TRACKS_COOKIE } from "@/lib/tracks";
import { scoped } from "./data";

/** A circuit and its races under the names that count here. `saved` is the name of the save where the visitor has chosen another. */
export type Named = Track & { saved: string | null };

/**
 * Circuits that go by another name than the save has: many mods put a new circuit in the place of an old one and leave its
 * name, so the visitor can say which it is. The database keeps what the save says; the choice is a cookie. By circuit id.
 */
export const chosenTracks = cache(async (): Promise<ReadonlyMap<number, Named>> => {
  const chosen = readChosen((await cookies()).get(TRACKS_COOKIE)?.value);
  if (!chosen.size) return new Map();
  const { db, sourceIds } = await scoped();
  const rows = await db.selectDistinct({ id: circuits.id, career: circuits.sourceId, name: circuits.name, race: races.name }).from(circuits).innerJoin(races, eq(races.circuitId, circuits.id)).where(inArray(circuits.sourceId, sourceIds));
  const out = new Map<number, Named>();
  for (const own of Map.groupBy(rows, (r) => r.career).values()) {
    if (!own.some((r) => chosen.has(r.id))) continue;
    // A race whose circuit was not touched can still lose its name to another: Barcelona's, once Madrid is there.
    nameTracks(own.map((r) => chosen.get(r.id) ?? r.name)).forEach((t, i) => {
      const r = own[i];
      if (chosen.has(r.id)) out.set(r.id, { circuit: t.circuit, event: t.event, country: t.country, saved: r.name });
      else if (t.known && t.event !== r.race) out.set(r.id, { circuit: r.name, event: t.event, country: "", saved: null });
    });
  }
  return out;
});

/** A race under the name that counts here. */
export const asNamed = <R extends { circuitId: number | null; name: string; country: string | null }>(race: R, named: ReadonlyMap<number, Named>): R => {
  const t = race.circuitId == null ? undefined : named.get(race.circuitId);
  return t ? { ...race, name: t.event, country: t.country || race.country } : race;
};
/** A circuit under the name that counts here. Laps, length and lap record stay those of the save. */
export const circuitNamed = <C extends { id: number; name: string; country: string | null }>(circuit: C, named: ReadonlyMap<number, Named>): C => {
  const t = named.get(circuit.id);
  return t ? { ...circuit, name: t.circuit, country: t.country || circuit.country } : circuit;
};
