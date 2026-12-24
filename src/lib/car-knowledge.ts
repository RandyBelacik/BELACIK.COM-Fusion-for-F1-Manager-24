/**
 * What the stored part values mean. Three things are kept apart: what the save holds, what the figure stands for in a
 * real car, and what nobody can read from it. `feeds` names car characteristics the game shows; the link comes from the
 * developer's guide and a community guide and carries no weight. Sources: docs/RESEARCH_SOURCES.md, "Car engineering".
 */
import { GAME_PARTS, type CarArea, type GamePart, type OtherArea } from "@/components/car/car-drawing";

export type StatDirection = "higher" | "probable" | "tradeoff" | "unknown";
export type StatInfo = {
  label: string;
  short: string;
  group: "Aerodynamics" | "Mechanical" | "Power unit" | "Reliability";
  /** How the game shows the figure. "index" is a game scale without a physical unit. */
  scale: "percent" | "index";
  direction: StatDirection;
  feeds: string[];
  real: string;
  unknowable: string;
  /** The physical law behind the quantity, with what is missing for a number. */
  law?: { formula: string; where: string; missing: string };
};

const LOAD_LAW = { formula: "F = ½ · ρ · v² · S · C_L", where: "Aerodynamic load grows with the square of the speed.", missing: "The save holds no air density, reference area or coefficient, so no load in newtons follows." };
const LOAD_UNKNOWN = "The load of this part in newtons, the balance between the axles or a corner speed. The figure looks like cornering g, but every part shows nearly the same one, so it is not the share of this part and the parts must not be added up.";

export const STAT_INFO: Record<string, StatInfo> = {
  low_speed_downforce: {
    label: "Low speed downforce", short: "Low speed", group: "Aerodynamics", scale: "index", direction: "higher", feeds: ["Low speed cornering"],
    real: "Air pushes the car onto the road, and the tyres can then carry more cornering force without the car getting heavier. In slow corners the air does little and mechanical grip dominates.",
    unknowable: LOAD_UNKNOWN, law: LOAD_LAW,
  },
  med_speed_downforce: {
    label: "Medium speed downforce", short: "Medium speed", group: "Aerodynamics", scale: "index", direction: "higher", feeds: ["Medium speed cornering"],
    real: "The same load at the speeds of most corners, where aerodynamic and mechanical grip both matter.",
    unknowable: LOAD_UNKNOWN, law: LOAD_LAW,
  },
  high_speed_downforce: {
    label: "High speed downforce", short: "High speed", group: "Aerodynamics", scale: "index", direction: "higher", feeds: ["High speed cornering"],
    real: "In fast corners most of the grip comes from the air. The floor produces the largest part of it on cars of the 2022 rules, the wings trim the balance.",
    unknowable: LOAD_UNKNOWN, law: LOAD_LAW,
  },
  drag_reduction: {
    label: "Drag reduction", short: "Drag", group: "Aerodynamics", scale: "percent", direction: "higher", feeds: ["Top speed", "Acceleration"],
    real: "Drag is the force of the air against the car. The power needed to overcome it grows with the cube of the speed, so on a straight it decides where acceleration ends.",
    unknowable: "A drag coefficient or a top speed. 70 % does not mean 70 % less drag; it is a position on the game's scale.",
    law: { formula: "P = ½ · ρ · v³ · S · C_D", where: "Power against drag at a steady speed.", missing: "No coefficient, area or power in kilowatts is stored, so no speed can be calculated." },
  },
  drs_delta: {
    label: "DRS effect", short: "DRS", group: "Aerodynamics", scale: "percent", direction: "higher", feeds: ["DRS effectiveness"],
    real: "The upper flap of the rear wing opens in marked zones and cuts drag. A wing that makes more drag when closed has more to gain from opening.",
    unknowable: "The gain in km/h or the time on a straight.",
  },
  air_flow_front: {
    label: "Airflow, front", short: "Airflow front", group: "Aerodynamics", scale: "percent", direction: "higher", feeds: ["Acceleration"],
    real: "The front wing and suspension steer the air around the turning wheels and towards the floor. Everything behind works with what they leave.",
    unknowable: "Pressures or a flow pattern. It is an abstract index, so no streamlines are drawn from it.",
  },
  air_flow_middle: {
    label: "Airflow, middle", short: "Airflow middle", group: "Aerodynamics", scale: "percent", direction: "higher", feeds: ["Acceleration"],
    real: "Bodywork and side pods guide the air along the car to the diffuser and rear wing, and feed the radiators on the way.",
    unknowable: "Pressures or a flow pattern. It is an abstract index.",
  },
  air_flow_tolerance: {
    label: "Dirty air tolerance", short: "Dirty air", group: "Aerodynamics", scale: "percent", direction: "higher", feeds: ["Dirty air tolerance"],
    real: "A car that follows closely drives through turbulent air and loses load. Tolerance describes how little that upsets it.",
    unknowable: "The share of downforce that remains at a certain distance. The index is not that percentage.",
  },
  engine_cooling: {
    label: "Engine cooling", short: "Cooling", group: "Mechanical", scale: "percent", direction: "higher", feeds: ["Engine cooling"],
    real: "Radiators need air, and every opening for it costs drag. Good cooling lets the bodywork stay closed on hot days.",
    unknowable: "Temperatures or a margin in degrees.",
  },
  tyre_preservation: {
    label: "Tyre preservation", short: "Tyre life", group: "Mechanical", scale: "percent", direction: "higher", feeds: ["Tyre preservation"],
    real: "Wear depends on sliding, load and temperature. A front end and suspension that keep the tyre flat on the road make it slide less.",
    unknowable: "Wear per lap or the length of a stint. Past races leave no tyre data in the save.",
  },
  durability: {
    label: "Lifespan", short: "Lifespan", group: "Reliability", scale: "index", direction: "tradeoff", feeds: [],
    real: "How long the part lasts. A light design has less margin: the developer describes a shorter lifespan as faster but in need of replacement sooner. More is therefore not simply better.",
    unknowable: "Kilometres, races or grams. Sources disagree on what the figure measures, so it is shown as stored.",
  },
  power: {
    label: "Power", short: "Power", group: "Power unit", scale: "percent", direction: "higher", feeds: ["Top speed", "Acceleration"],
    real: "What the power unit delivers. At low speed the tyres limit acceleration, at high speed power against drag does.",
    unknowable: "Kilowatts or horsepower. It is a percentage on the game's scale.",
    law: { formula: "P = F · v", where: "The driving force that a given power allows falls with speed.", missing: "Power is stored as an index, not in kilowatts." },
  },
  fuel_efficiency: {
    label: "Fuel efficiency", short: "Fuel", group: "Power unit", scale: "percent", direction: "probable", feeds: [],
    real: "How much of the energy in the fuel reaches the wheels. A thriftier engine can start with less fuel, and a lighter car is faster.",
    unknowable: "Kilograms per lap or a thermal efficiency.",
    law: { formula: "η = P / (ṁ · LHV)", where: "Useful power over the energy flow of the fuel.", missing: "Neither fuel flow nor heating value is stored." },
  },
  operational_range: {
    label: "Operating range", short: "Range", group: "Power unit", scale: "percent", direction: "unknown", feeds: [],
    real: "By its name, the window in which the engine works well. No source confirms what the game does with it.",
    unknowable: "Whether more is better. It is shown as stored and not ranked.",
  },
};
export const POWERTRAIN_DURABILITY: StatInfo = {
  ...STAT_INFO.durability, scale: "percent", direction: "probable",
  real: "How well the component withstands use. Teams have a limited number per season; one more brings a grid penalty in the real rules.",
  unknowable: "Kilometres until a failure or its probability.",
};

export const statInfo = (part: string, stat: string): StatInfo =>
  stat === "durability" && (part === "ers" || part === "gearbox")
    ? POWERTRAIN_DURABILITY
    : (STAT_INFO[stat] ?? { label: stat.replaceAll("_", " "), short: stat.replaceAll("_", " "), group: "Mechanical", scale: "index", direction: "unknown", feeds: [], real: "The meaning of this value is not confirmed.", unknowable: "Anything beyond the stored figure." });

/** Order in which values are listed. */
export const STAT_ORDER = Object.keys(STAT_INFO);
export const byStatOrder = (a: string, b: string) => STAT_ORDER.indexOf(a) - STAT_ORDER.indexOf(b);
/** A rank says something only where the direction is known. */
export const canRank = (i: StatInfo) => i.direction === "higher" || i.direction === "probable";

export const DIRECTION_LABEL: Record<StatDirection, string> = {
  higher: "Higher is better",
  probable: "Higher is probably better, by name only",
  tradeoff: "A trade-off, not ranked",
  unknown: "Direction not confirmed, not ranked",
};

export type PartInfo = { label: string; short: string; does: string; note?: string };
export const PART_INFO: Record<GamePart, PartInfo> = {
  front_wing: { label: "Front wing", short: "Front wing", does: "First surface to meet the air. It loads the front axle and decides how the flow reaches the rest of the car." },
  suspension: { label: "Suspension", short: "Suspension", does: "Holds the wheels, keeps the floor at its height and the tyres flat on the road. Its arms also steer air.", note: "The game stores one design for all four corners, without a front and rear part." },
  body: { label: "Chassis and engine cover", short: "Body", does: "The survival cell, nose and engine cover. Shapes the air between the front wheels and the rear wing.", note: "That the game's \"body\" covers exactly this area is an inference from its name and values." },
  side_pods: { label: "Side pods", short: "Side pods", does: "House the radiators and lead the air over the floor to the rear." },
  floor: { label: "Floor and diffuser", short: "Floor", does: "Two tunnels under the car speed the air up and pull the car down: the main source of load on cars of the 2022 rules.", note: "Mostly hidden from above; the drawing shows its edge, fences and diffuser." },
  rear_wing: { label: "Rear wing", short: "Rear wing", does: "Loads the rear axle at the price of drag, and opens its flap where DRS is allowed." },
  engine: { label: "Combustion engine", short: "Engine", does: "The 1.6 litre V6 turbo. Bought from one manufacturer for a season, not developed by the constructor.", note: "Its place under the cover is schematic." },
  ers: { label: "Energy recovery", short: "ERS", does: "Battery and motor generators that store braking and exhaust energy and return it as power.", note: "Its place under the cover is schematic. Battery charge and deployment are not in the save." },
  gearbox: { label: "Gearbox", short: "Gearbox", does: "Eight gears in a case that also carries the rear suspension and rear wing.", note: "Its place under the cover is schematic." },
};
export const OTHER_INFO: Record<Exclude<CarArea, GamePart>, PartInfo> = {
  tyres: { label: "Tyres, wheels and brakes", short: "Tyres", does: "The only parts that touch the road. All grip, aerodynamic or mechanical, is passed on here.", note: "The game stores no design for tyres, wheels or brakes. Wear and temperature exist only during a session and leave nothing behind in a save." },
  cockpit: { label: "Cockpit and halo", short: "Cockpit", does: "Driver, steering and the titanium halo.", note: "Not a part of the game's car development. Nothing is stored." },
};

export const areaInfo = (id: CarArea) => ((GAME_PARTS as readonly string[]).includes(id) ? PART_INFO[id as GamePart] : OTHER_INFO[id as OtherArea]);

/** What a person may look for on a car page, and why it is not here. */
export const NOT_STORED: [string, string][] = [
  ["Overall car rating", "No source publishes how much each part counts. Community tools use different weights, so no total is shown."],
  ["Lap time of an upgrade", "Results change with drivers, tracks and rivals at once. The effect of one design cannot be isolated."],
  ["Weight and its distribution", "The game shows extra weight, but no confirmed field holds it."],
  ["Brakes, tyres, battery charge", "Live state of a session. Tables for it are empty in a saved career."],
  ["Set-up", "Belongs to a race weekend, not to the design of the car."],
];

/** The figures a save holds for the design of each part (build 1.11.0). Used where no career is open. */
export const PART_STATS: Record<GamePart, string[]> = {
  front_wing: ["low_speed_downforce", "med_speed_downforce", "high_speed_downforce", "air_flow_front", "durability"],
  suspension: ["low_speed_downforce", "med_speed_downforce", "air_flow_front", "drag_reduction", "durability"],
  body: ["air_flow_middle", "drag_reduction", "drs_delta", "engine_cooling", "durability"],
  side_pods: ["air_flow_front", "air_flow_middle", "drag_reduction", "engine_cooling", "durability"],
  floor: ["low_speed_downforce", "med_speed_downforce", "high_speed_downforce", "drag_reduction", "durability"],
  rear_wing: ["low_speed_downforce", "med_speed_downforce", "high_speed_downforce", "drag_reduction", "drs_delta", "durability"],
  engine: ["power", "fuel_efficiency", "operational_range"],
  ers: ["durability"],
  gearbox: ["durability"],
};
