/**
 * Writes src/lib/core/geo.ts: where the circuits are, how they run, and dots for the land of the globe.
 *
 *   node scripts/build-geo.mjs f1-circuits.geojson ne_110m_land.geojson <folder with circuits.json and circuits/minimal/black/*.svg of f1-circuits-svg>
 *
 * Sources: https://github.com/bacinger/f1-circuits (MIT), https://github.com/julesr0y/f1-circuits-svg (CC BY 4.0) for the
 * circuits the first one lacks, and Natural Earth 1:110m land (public domain). The save holds neither the place nor the
 * outline of a circuit, so both are marked as coming from outside wherever they are shown.
 */
import { readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";

const [circuitFile, landFile, svgFolder] = process.argv.slice(2);
/** Names of the game and of the demo career, by the id of the source. After them the circuits a mod can bring (lib/tracks.ts). */
const NAMES = {
  "au-1953": ["Albert Park", "Albert Park Circuit"], "bh-2002": ["Bahrain International Circuit"], "cn-2004": ["Shanghai International Circuit"],
  "az-2016": ["Baku City Circuit"], "es-1991": ["Circuit de Barcelona-Catalunya"], "mc-1929": ["Circuit de Monaco"], "ca-1978": ["Circuit Gilles Villeneuve"],
  "fr-1969": ["Circuit Paul Ricard"], "at-1969": ["Red Bull Ring"], "gb-1948": ["Silverstone Circuit"], "sa-2021": ["Jeddah Corniche Circuit"],
  "hu-1986": ["Hungaroring"], "be-1925": ["Circuit de Spa-Francorchamps"], "it-1922": ["Monza", "Autodromo Nazionale Monza"], "sg-2008": ["Marina Bay Street Circuit"],
  "ru-2014": ["Sochi Autodrom"], "jp-1962": ["Suzuka", "Suzuka International Racing Course"], "mx-1962": ["Autódromo Hermanos Rodríguez"],
  "us-2012": ["Circuit of the Americas"], "br-1940": ["Interlagos"], "ae-2009": ["Yas Marina Circuit"], "us-2022": ["Miami International Autodrome"],
  "nl-1948": ["Zandvoort"], "it-1953": ["Imola"], "us-2023": ["Las Vegas Strip Circuit"], "qa-2004": ["Lusail International Circuit"],
  "de-1932": ["Hockenheimring"], "de-1927": ["Nürburgring"], "pt-2008": ["Algarve International Circuit"], "it-1914": ["Mugello"], "my-1999": ["Sepang International Circuit"],
  "tr-2005": ["Istanbul Park"], "fr-1960": ["Magny-Cours"], "pt-1972": ["Autódromo do Estoril"], "br-1977": ["Jacarepaguá"], "es-2026": ["Madring"],
  "us-1909": ["Indianapolis Motor Speedway"], "ar-1952": ["Autódromo Oscar y Juan Gálvez"], "za-1961": ["Kyalami"], "us-1956": ["Watkins Glen International"],
};
/** The same by the id of the layout: other circuits, and older layouts under a name of their own. */
const LAYOUTS = {
  "adelaide-1": "Adelaide Street Circuit", "aida-1": "Okayama International Circuit", "ain-diab-1": "Ain-Diab Circuit", "aintree-1": "Aintree", "anderstorp-1": "Anderstorp Raceway", "avus-1": "AVUS",
  "brands-hatch-2": "Brands Hatch", "bremgarten-1": "Circuit Bremgarten", "buddh-1": "Buddh International Circuit", "bugatti-1": "Bugatti Circuit", "caesars-palace-1": "Caesars Palace",
  "clermont-ferrand-1": "Circuit de Charade", "dallas-1": "Fair Park", "detroit-2": "Detroit Street Circuit", "dijon-2": "Dijon-Prenois", "donington-1": "Donington Park", "east-london-1": "Prince George Circuit",
  "fuji-2": "Fuji Speedway", "jarama-2": "Circuito del Jarama", "jerez-2": "Circuito de Jerez", "long-beach-3": "Long Beach", "monsanto-1": "Circuito de Monsanto", "montjuic-1": "Montjuïc", "mont-tremblant-1": "Circuit Mont-Tremblant",
  "mosport-1": "Mosport Park", "nivelles-1": "Nivelles-Baulers", "pedralbes-1": "Pedralbes", "pescara-1": "Pescara Circuit", "phoenix-2": "Phoenix Street Circuit", "porto-1": "Circuito da Boavista", "reims-2": "Reims-Gueux",
  "riverside-1": "Riverside International Raceway", "rouen-2": "Rouen-Les-Essarts", "sebring-1": "Sebring International Raceway", "valencia-1": "Valencia Street Circuit", "yeongam-1": "Korea International Circuit",
  "zeltweg-1": "Zeltweg Airfield", "zolder-2": "Circuit Zolder",
  "bahrain-3": "Bahrain Outer Circuit", "nurburgring-1": "Nordschleife", "hockenheimring-3": "Hockenheimring until 2001", "spielberg-1": "Österreichring", "spa-francorchamps-1": "Spa-Francorchamps until 1970",
};
/** Drawn against the way they are driven, by the directions in F1DB (https://github.com/f1db/f1db): cars run along the outline, so it is turned round. */
const AGAINST = new Set(["fr-1969", "sg-2008", "nurburgring-1", "caesars-palace-1", "avus-1", "montjuic-1", "phoenix-2", "yeongam-1", "detroit-2", "porto-1", "dallas-1"]);
/** The same ring from the same place, the other way. */
const driven = (id, path) => (AGAINST.has(id) ? [path[0], ...path.slice(1).reverse()] : path);
const out = {};
/** Points in a square of 200, with those left out that lie on the line between their neighbours. */
const keep = (p, near = 0.7) => {
  if (p.length < 3) return p;
  const [a, b] = [p[0], p[p.length - 1]];
  const len = Math.hypot(b[0] - a[0], b[1] - a[1]);
  let [far, at] = [0, 0];
  for (let i = 1; i < p.length - 1; i++) {
    const d = len ? Math.abs((b[0] - a[0]) * (a[1] - p[i][1]) - (a[0] - p[i][0]) * (b[1] - a[1])) / len : Math.hypot(p[i][0] - a[0], p[i][1] - a[1]);
    if (d > far) [far, at] = [d, i];
  }
  return far < near ? [a, b] : [...keep(p.slice(0, at + 1), near), ...keep(p.slice(at), near).slice(1)];
};
const boxed = (flat) => {
  const [mx, my] = [0, 1].map((k) => (Math.min(...flat.map((p) => p[k])) + Math.max(...flat.map((p) => p[k]))) / 2);
  const span = Math.max(...[0, 1].map((k) => Math.max(...flat.map((p) => p[k])) - Math.min(...flat.map((p) => p[k]))));
  return flat.map(([x, y]) => [((x - mx) / span) * 188 + 100, ((y - my) / span) * 188 + 100]);
};
for (const f of JSON.parse(readFileSync(circuitFile, "utf8")).features) {
  const names = NAMES[f.properties.id];
  if (!names) continue;
  const line = f.geometry.coordinates;
  const mid = [0, 1].map((k) => (Math.min(...line.map((p) => p[k])) + Math.max(...line.map((p) => p[k]))) / 2);
  const flat = line.map(([x, y]) => [(x - mid[0]) * Math.cos((mid[1] * Math.PI) / 180), mid[1] - y]);
  const span = Math.max(...[0, 1].map((k) => Math.max(...flat.map((p) => p[k])) - Math.min(...flat.map((p) => p[k]))));
  const path = flat.map(([x, y]) => `${Math.round((x / span) * 188 + 100)} ${Math.round((y / span) * 188 + 100)}`).filter((p, i, a) => p !== a[i - 1]);
  for (const n of names) out[n] = { at: mid.map((v) => Number(v.toFixed(3))), path: `M${driven(f.properties.id, path).join("L")}z` };
}
const places = new Map(JSON.parse(readFileSync(join(svgFolder, "circuits.json"), "utf8")).flatMap((c) => c.layouts.map((l) => [l.layoutId, [c.longitude, c.latitude]])));
for (const [id, name] of Object.entries(LAYOUTS)) {
  // Where a drawing holds two rings, the longer one is the circuit.
  const d = /<path d="(M[^"]+)"/.exec(readFileSync(join(svgFolder, `circuits/minimal/black/${id}.svg`), "utf8"))[1].split(/(?=M)/).sort((a, b) => b.length - a.length)[0];
  if (/[^MCLZ\d\s.,-]/.test(d)) throw new Error(`${id}: a command this script does not read`);
  const line = [];
  for (const [, cmd, rest] of d.matchAll(/([MCL])([^MCLZ]*)/g)) {
    const v = (rest.match(/-?[\d.]+/g) ?? []).map(Number);
    if (cmd !== "C") for (let i = 0; i < v.length; i += 2) line.push([v[i], v[i + 1]]);
    else for (let i = 0; i < v.length; i += 6) {
      const a = line[line.length - 1];
      for (let t = 0.25; t <= 1; t += 0.25) line.push([0, 1].map((k) => (1 - t) ** 3 * a[k] + 3 * (1 - t) ** 2 * t * v[i + k] + 3 * (1 - t) * t * t * v[i + 2 + k] + t ** 3 * v[i + 4 + k]));
    }
  }
  const half = line.length >> 1;
  const thin = boxed(line);
  const path = [...keep(thin.slice(0, half + 1)), ...keep(thin.slice(half)).slice(1)].map(([x, y]) => `${Math.round(x)} ${Math.round(y)}`).filter((p, i, a) => p !== a[i - 1]);
  out[name] = { at: places.get(id).map((v) => Number(v.toFixed(3))), path: `M${driven(id, path).join("L")}z`, cc: true };
}
const missing = Object.values(NAMES).flat().filter((n) => !out[n]);
if (missing.length) throw new Error(`No circuit for ${missing.join(", ")}`);

const rings = JSON.parse(readFileSync(landFile, "utf8")).features.flatMap((f) => (f.geometry.type === "Polygon" ? [f.geometry.coordinates[0]] : f.geometry.coordinates.map((p) => p[0])));
const inside = (x, y, ring) => {
  let hit = false;
  for (let i = 0, j = ring.length - 1; i < ring.length; j = i++) if (ring[i][1] > y !== ring[j][1] > y && x < ((ring[j][0] - ring[i][0]) * (y - ring[i][1])) / (ring[j][1] - ring[i][1]) + ring[i][0]) hit = !hit;
  return hit;
};
// Rows from the south to the north, each as the lengths of its runs of sea and land in turn. Dots stand equally far apart.
const STEP = 1.25;
const rows = [];
for (let k = 0; -56 + k * STEP <= 83; k++) {
  const y = -56 + k * STEP;
  const gap = STEP / Math.cos((y * Math.PI) / 180);
  const runs = [0];
  let on = false;
  for (let i = 0; (i + (k % 2) / 2) * gap < 360; i++) {
    const hit = rings.some((r) => inside((i + (k % 2) / 2) * gap - 180, y, r));
    if (hit !== on) { runs.push(0); on = hit; }
    runs[runs.length - 1]++;
  }
  rows.push(runs.map((n) => n.toString(36)).join(","));
}

writeFileSync("src/lib/core/geo.ts", `/**
 * Generated by scripts/build-geo.mjs. Not from the save.
 *
 * CIRCUITS: outlines from https://github.com/bacinger/f1-circuits, Copyright (c) 2019-2025 Tomislav Bacinger, MIT License:
 * "Permission is hereby granted, free of charge, to any person obtaining a copy of this software and associated
 * documentation files (the "Software"), to deal in the Software without restriction, including without limitation the
 * rights to use, copy, modify, merge, publish, distribute, sublicense, and/or sell copies of the Software, and to permit
 * persons to whom the Software is furnished to do so, subject to the following conditions: The above copyright notice and
 * this permission notice shall be included in all copies or substantial portions of the Software. THE SOFTWARE IS PROVIDED
 * "AS IS", WITHOUT WARRANTY OF ANY KIND, EXPRESS OR IMPLIED, INCLUDING BUT NOT LIMITED TO THE WARRANTIES OF
 * MERCHANTABILITY, FITNESS FOR A PARTICULAR PURPOSE AND NONINFRINGEMENT. IN NO EVENT SHALL THE AUTHORS OR COPYRIGHT HOLDERS
 * BE LIABLE FOR ANY CLAIM, DAMAGES OR OTHER LIABILITY, WHETHER IN AN ACTION OF CONTRACT, TORT OR OTHERWISE, ARISING FROM,
 * OUT OF OR IN CONNECTION WITH THE SOFTWARE OR THE USE OR OTHER DEALINGS IN THE SOFTWARE."
 * Those marked cc: f1-circuits-svg, https://github.com/julesr0y/f1-circuits-svg, Creative Commons Attribution
 * 4.0, https://creativecommons.org/licenses/by/4.0/, changed here to straight lines in a smaller square.
 * LAND: Natural Earth 1:110m, public domain.
 */
/** Longitude and latitude in degrees, and the outline as an SVG path in a square of 200. By the name of the circuit. \`cc\`: from f1-circuits-svg. */
export const CIRCUITS: Record<string, { at: [number, number]; path: string; cc?: true }> = ${JSON.stringify(out, null, 0).replaceAll('},"', '},\n  "').replace("{", "{\n  ")};
/** Land in rows of dots ${STEP} degrees apart, from 56 degrees south: lengths of the runs of sea and land in turn, to the base of 36. */
export const LAND = "${rows.join(";")}";
/** Longitude and latitude of the dots on land. */
export function landDots(): [number, number][] {
  return LAND.split(";").flatMap((row, k) => {
    const y = -56 + k * ${STEP};
    const gap = ${STEP} / Math.cos((y * Math.PI) / 180);
    let i = 0;
    return row.split(",").flatMap((n, r) => { const [from, many] = [i, parseInt(n, 36)]; i += many; return r % 2 ? Array.from({ length: many }, (_, q): [number, number] => [(from + q + (k % 2) / 2) * gap - 180, y]) : []; });
  });
}
`);
console.log(Object.keys(out).length, "circuits,", rows.length, "rows of land");
