import { describe, expect, it } from "vitest";
import { GRAND_PRIX_BY_TRACK } from "@/ingestion/adapters/f1m24/mapping";
import { CIRCUITS } from "@/lib/core/geo";
import { findTrack, nameTracks, outlineOf, raceOf, readChosen, RING, TRACKS } from "@/lib/tracks";

const circuit = (name: string) => findTrack(name)?.circuit ?? null;

describe("circuits recognised by their name", () => {
  it("has an outline and a place for every circuit it can name", () => {
    for (const t of TRACKS) {
      const o = CIRCUITS[t.circuit];
      expect(o, t.circuit).toBeTruthy();
      expect(Math.abs(o.at[0]) <= 180 && Math.abs(o.at[1]) <= 90, t.circuit).toBe(true);
      expect(o.path, t.circuit).toMatch(/^M\d+ \d+(L\d+ \d+){12,}z$/);
      expect(circuit(t.circuit), t.circuit).toBe(t.circuit);
    }
    expect(new Set(TRACKS.map((t) => t.circuit)).size).toBe(TRACKS.length);
  });

  it("knows the 26 circuits of the game under the game's own names, as the import does", () => {
    for (const [name, { circuit: c, event }] of Object.entries(GRAND_PRIX_BY_TRACK)) expect(findTrack(name), name).toMatchObject({ circuit: c, event });
    expect(TRACKS.filter((t) => t.ofGame).map((t) => t.circuit)).toEqual(expect.arrayContaining(Object.values(GRAND_PRIX_BY_TRACK).map((t) => t.circuit)));
  });

  it.each([
    ["Portimao", "Algarve International Circuit"], ["Portimão (Algarve)", "Algarve International Circuit"], ["PortimaoCircuit", "Algarve International Circuit"], ["Portuguese GP", "Algarve International Circuit"],
    ["Korea International Circuit (Yeongam)", "Korea International Circuit"], ["KoreaInternationalCircuit", "Korea International Circuit"], ["IstanbulPark", "Istanbul Park"], ["Turkey", "Istanbul Park"],
    ["HOCKENHEIMRING", "Hockenheimring"], ["Hokenheim", "Hockenheimring"], ["hockenheim_gp", "Hockenheimring"], ["Old Hockenheim", "Hockenheimring until 2001"], ["Hockenheim 1998", "Hockenheimring until 2001"], ["Hockenheim 2019", "Hockenheimring"],
    ["Nurburgring", "Nürburgring"], ["Nürburgring Nordschleife", "Nordschleife"], ["Paul Riccard", "Circuit Paul Ricard"], ["Autodromo Internazionale del Mugello", "Mugello"], ["Buddh International Circuit", "Buddh International Circuit"],
    ["Bahrain Outer", "Bahrain Outer Circuit"], ["Circuito de Madring", "Madring"], ["Madrid", "Madring"], ["Madrid Jarama", "Circuito del Jarama"], ["Barcelona Montjuic", "Montjuïc"], ["Germany Avus", "AVUS"], ["Spa 1966", "Spa-Francorchamps until 1970"],
    ["Autódromo José Carlos Pace", "Interlagos"], ["Adelaide", "Adelaide Street Circuit"], ["Indianapolis", "Indianapolis Motor Speedway"], ["South Africa", "Kyalami"], ["Watkins Glen", "Watkins Glen International"],
  ])("reads %s as %s", (name, expected) => expect(circuit(name)).toBe(expected));

  it.each(["Kalinago Circuit", "Hanoi", "Laguna Seca", "Cape Town, South Africa", "Circuit Ricardo Tormo, Valencia", "Homestead Miami", "Grand Prix Circuit", "Track 27", "", "Assen", "Daytona", "Bathurst"])("says that nobody knows %s", (name) => {
    expect(findTrack(name)).toBeNull();
    expect(outlineOf(name)).toBeNull();
  });

  it("calls the race of an unknown circuit after the circuit", () => {
    expect(["Kalinago Circuit", "Laguna Seca Raceway", "Hanoi Street Circuit", "Autódromo do Estoril", "Circuit de Charade", "Vietnam GP", "Circuit"].map(raceOf)).toEqual(["Kalinago Grand Prix", "Laguna Seca Grand Prix", "Hanoi Grand Prix", "Estoril Grand Prix", "Charade Grand Prix", "Vietnam Grand Prix", "Circuit Grand Prix"]);
    expect(RING).toMatch(/^M\d+ \d+L.*z$/);
  });

  it("gives no two races of a calendar the same name", () => {
    expect(nameTracks(["Adelaide", "AlbertPark", "Nurburgring", "Hockenheim", "Estoril", "Portimao"]).map((t) => t.event)).toEqual(["Adelaide Grand Prix", "Australian Grand Prix", "Nürburgring Grand Prix", "German Grand Prix", "Estoril Grand Prix", "Portuguese Grand Prix"]);
    expect(nameTracks(["Barcelona", "Madring"]).map((t) => t.event)).toEqual(["Barcelona-Catalunya Grand Prix", "Spanish Grand Prix"]);
    expect(nameTracks(["Barcelona", "Kalinago Circuit"])).toMatchObject([{ event: "Spanish Grand Prix", known: true }, { circuit: "Kalinago Circuit", event: "Kalinago Grand Prix", known: false }]);
  });

  it("reads the visitor's own choice strictly", () => {
    expect([...readChosen(encodeURIComponent(JSON.stringify({ 22: " Portimão ", 4: "Kalinago" })))]).toEqual([[4, "Kalinago"], [22, "Portimão"]]);
    expect([...readChosen('{"22":"Portimao"}')]).toEqual([[22, "Portimao"]]);
    for (const bad of [undefined, null, "", "x", "[1]", "null", "%7Bbroken", '{"a":"b"}', '{"1":2}', '{"1":""}', JSON.stringify({ 1: "x".repeat(49) })]) expect(readChosen(bad).size, String(bad)).toBe(0);
  });
});
