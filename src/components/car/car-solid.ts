import type { CarArea } from "./car-drawing";

/**
 * The car of the drawing (`car-drawing.tsx`) as a body: the same generic Formula 1 car in the same units, two to the centimetre, x along
 * the car from its nose, y to the side, z up from the ground. Sections are lofted between the outlines of the plan and the side
 * elevation. The save holds no geometry, so it is the same for every constructor and only takes its colour.
 */
export const PAINT = 0;
export const CARBON = 1;
export const METAL = 2;
export const RUBBER = 3;
export const VOID = 4;
export const HELMET = 5;
export const RIM = 6;
type V = [number, number, number];

/** Seven numbers per corner: place, normal and material. */
export type Solid = { corners: Float32Array; faces: Uint32Array; parts: Record<CarArea, Piece> };
/** Which triangles an area owns, its middle and its reach. */
export type Piece = { from: number; count: number; middle: V; low: V; high: V };
export const AREAS: readonly CarArea[] = ["floor", "suspension", "gearbox", "ers", "engine", "front_wing", "body", "side_pods", "cockpit", "rear_wing", "tyres"];
export const FLOATS = 7;

/** A smooth line through measured places that never swings past them. */
function through(points: [number, number][]): (x: number) => number {
  const n = points.length;
  const slope = points.slice(1).map((p, i) => (p[1] - points[i][1]) / (p[0] - points[i][0]));
  const lean = points.map((_, i) => (i === 0 ? slope[0] : i === n - 1 ? slope[n - 2] : slope[i - 1] * slope[i] <= 0 ? 0 : (2 * slope[i - 1] * slope[i]) / (slope[i - 1] + slope[i])));
  return (x) => {
    if (x <= points[0][0]) return points[0][1];
    if (x >= points[n - 1][0]) return points[n - 1][1];
    let i = 0;
    while (x > points[i + 1][0]) i++;
    const h = points[i + 1][0] - points[i][0];
    const t = (x - points[i][0]) / h;
    return points[i][1] * (1 + 2 * t) * (1 - t) ** 2 + lean[i] * h * t * (1 - t) ** 2 + points[i + 1][1] * t * t * (3 - 2 * t) + lean[i + 1] * h * t * t * (t - 1);
  };
}
const sub = (a: V, b: V): V => [a[0] - b[0], a[1] - b[1], a[2] - b[2]];
const cross = (a: V, b: V): V => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
const unit = (a: V): V => { const l = Math.hypot(...a) || 1; return [a[0] / l, a[1] / l, a[2] / l]; };
const mix = (a: number, b: number, t: number) => a + (b - a) * t;
const signed = (x: number, e: number) => Math.sign(x) * Math.abs(x) ** e;

let made: Solid | null = null;
/** Hands over a body that was built elsewhere (`car-soon.ts`). */
export const carGiven = (solid: Solid) => void (made ??= solid);
export const carThere = () => made != null;
/** Built once, when first asked for. */
export function carSolid(): Solid {
  if (made) return made;
  const corners: number[] = [];
  const faces: number[] = [];
  /** A sheet of n × m patches through `at(u, v)`. `round`: its v edges meet. */
  const sheet = (n: number, m: number, material: number, at: (u: number, v: number) => V, round = false) => {
    const base = corners.length / FLOATS;
    const eps = 1e-3;
    for (let i = 0; i <= n; i++)
      for (let j = 0; j <= m; j++) {
        const [u, v] = [i / n, j / m];
        const p = at(u, v);
        const [u0, u1] = [Math.max(0, u - eps), Math.min(1, u + eps)];
        const [v0, v1] = round ? [v - eps, v + eps] : [Math.max(0, v - eps), Math.min(1, v + eps)];
        // At a pole one direction is lost: take the normal a little beside it.
        let q = cross(sub(at(u1, v), at(u0, v)), sub(at(u, v1), at(u, v0)));
        if (Math.hypot(...q) < 1e-7) { const w = u < 0.5 ? u + 0.01 : u - 0.01; q = cross(sub(at(w + eps, v), at(w - eps, v)), sub(at(w, v1), at(w, v0))); }
        corners.push(...p, ...unit(q), material);
      }
    for (let i = 0; i < n; i++) for (let j = 0; j < m; j++) { const a = base + i * (m + 1) + j; const b = a + m + 1; faces.push(a, b, a + 1, b, b + 1, a + 1); }
  };
  /** A body between two outlines: half its width, its top and its bottom at every x; `e` is how square its sections are. */
  const loft = (x0: number, x1: number, n: number, m: number, material: number, wide: (x: number) => number, top: (x: number) => number, low: (x: number) => number, e: (x: number) => number) =>
    sheet(n, m, material, (u, v) => {
      const x = mix(x0, x1, u);
      const a = v * Math.PI * 2;
      const [t, b, p] = [top(x), low(x), 2 / e(x)];
      return [x, wide(x) * signed(Math.cos(a), p), (t + b) / 2 + ((t - b) / 2) * signed(Math.sin(a), p)];
    }, true);
  /** A rod through places, round or flattened like a wing along the car. */
  const rod = (path: V[], r: number, material: number, flat = 1, m = 8) => {
    const run = path.map((_, i) => i);
    const f = [0, 1, 2].map((k) => through(path.map((p, i) => [run[i], p[k]])));
    const n = path.length > 2 ? path.length * 5 : 1;
    sheet(n, m, material, (u, v) => {
      const s = u * (path.length - 1);
      const at = (z: number): V => [f[0](z), f[1](z), f[2](z)];
      const way = unit(sub(at(Math.min(path.length - 1, s + 0.01)), at(Math.max(0, s - 0.01))));
      const side = unit(cross(way, Math.abs(way[0]) > 0.92 ? [0, 1, 0] : [1, 0, 0]));
      const up = cross(side, way);
      const [c, d] = [Math.cos(v * Math.PI * 2) * r * flat, Math.sin(v * Math.PI * 2) * r];
      const p = at(s);
      return [p[0] + up[0] * c + side[0] * d, p[1] + up[1] * c + side[1] * d, p[2] + up[2] * c + side[2] * d];
    }, true);
  };
  /** Something turned about an axis across the car: a profile of [offset to the side, radius]. */
  const turned = (cx: number, cy: number, cz: number, profile: [number, number][], material: number, m = 40) => {
    const f = [through(profile.map((p, i) => [i, p[0]])), through(profile.map((p, i) => [i, p[1]]))];
    const last = profile.length - 1;
    sheet(last * 3, m, material, (u, v) => { const a = v * Math.PI * 2; const r = f[1](u * last); return [cx + Math.cos(a) * r, cy + f[0](u * last), cz + Math.sin(a) * r]; }, true);
  };
  /** A blade across the car: leading and trailing edge as [x, z] at every y, with a thickness. */
  const blade = (y0: number, y1: number, n: number, material: number, lead: (y: number) => [number, number], trail: (y: number) => [number, number], thick: number, side: 1 | -1 = 1) =>
    sheet(n, 12, material, (u, v) => {
      const y = mix(y0, y1, u);
      const a = v * Math.PI * 2;
      const [s, h] = [(1 - Math.cos(a)) / 2, Math.sin(a)];
      const [p, q] = [lead(y), trail(y)];
      const body = thick * h * Math.sqrt(Math.max(0, s)) * (1.15 - s);
      // Hollow from below, like a wing that presses down.
      return [mix(p[0], q[0], s), side * y, mix(p[1], q[1], s) + body - Math.sin(s * Math.PI) * Math.abs(q[1] - p[1]) * 0.18];
    }, true);
  const both = (f: (s: 1 | -1) => void) => { f(1); f(-1); };

  const build: Record<CarArea, () => void> = {
    floor() {
      const wide = through([[398, 84], [406, 110], [420, 126], [440, 138], [470, 155], [510, 160], [806, 160], [834, 153], [852, 131], [868, 111], [940, 108], [1016, 105]]);
      const low = through([[398, 14], [414, 7], [846, 7], [884, 8], [1016, 44]]);
      loft(398, 1016, 64, 28, CARBON, wide, (x) => low(x) + through([[398, 14], [420, 7], [1016, 7]])(x), low, () => 9);
      both((s) => {
        // The rolled edge, the fences at the inlet and the strakes of the diffuser.
        sheet(30, 5, CARBON, (u, v) => { const x = mix(500, 846, u); return [x, s * (wide(x) - 1 + v * 3), 13 + v * 15 * Math.sin(Math.PI * Math.min(1, u * 1.08)) ** 0.4]; });
        for (let i = 0; i < 4; i++) {
          const y = through([[0, 90 + i * 12], [40, 99 + i * 11], [78, 105 + i * 10]]);
          sheet(16, 4, CARBON, (u, v) => [402 + i * 8 + u * 74, s * (y(u * 78) + v * 5), mix(9, mix(26, 46 - i * 3, Math.sin(u * 2.2)), v)]);
        }
        for (const y of [24, 48, 72, 94]) sheet(10, 2, CARBON, (u, v) => [mix(884, 1012, u), s * mix(y * 0.8, y, u), low(mix(884, 1012, u)) - v * mix(0, 24, u)]);
      });
    },
    suspension() {
      both((s) => {
        const arm = (a: V, b: V, r = 2.6, flat = 2.4) => rod([[a[0], s * a[1], a[2]], [b[0], s * b[1], b[2]]], r, CARBON, flat);
        arm([156, 28, 68], [220, 138, 48]); arm([284, 41, 68], [220, 138, 48]);
        arm([178, 29, 90], [220, 136, 98]); arm([264, 38, 104], [220, 136, 98]);
        arm([198, 32, 78], [245, 138, 74], 2.2, 1.8); arm([250, 38, 104], [224, 130, 56], 2.4, 1.4);
        arm([846, 34, 48], [940, 122, 46]); arm([1004, 16, 62], [940, 122, 46]);
        arm([878, 28, 92], [940, 118, 98]); arm([986, 14, 92], [940, 118, 98]);
        arm([906, 22, 100], [936, 118, 60], 2.4, 1.4);
        // The drums between arm and wheel.
        turned(220, s * 129, 72, [[-10, 0], [-10, 30], [-8, 36], [10, 38]], CARBON, 32);
        turned(940, s * 110, 72, [[-10, 0], [-10, 30], [-8, 36], [10, 38]], CARBON, 32);
      });
    },
    gearbox() {
      loft(716, 1040, 40, 28, METAL, through([[716, 34], [790, 30], [900, 21], [962, 18], [1040, 8]]), through([[716, 76], [860, 82], [962, 80], [1040, 76]]), through([[716, 30], [860, 40], [960, 58], [1040, 64]]), () => 5);
      for (const x of [744, 778, 812, 848, 884]) loft(x - 2, x + 2, 1, 28, METAL, () => through([[716, 36], [900, 23]])(x), () => 84, () => through([[716, 28], [900, 48]])(x), () => 5);
      both((s) => rod([[940, s * 14, 70], [940, s * 120, 72]], 4.5, METAL));
    },
    ers() {
      loft(508, 574, 8, 40, METAL, () => 44, () => 58, () => 24, () => 14);
      for (let r = 0; r < 4; r++) for (let c = 0; c < 3; c++) loft(514 + c * 19.5, 529.5 + c * 19.5, 2, 20, CARBON, () => 7.6, () => 61, () => 50, () => 12);
      turned(603, 42, 66, [[-9, 0], [-9, 9], [9, 9], [9, 0]], METAL, 24);
      rod([[574, 20, 50], [600, 50, 70], [660, 50, 90], [700, 10, 98]], 2.4, METAL);
    },
    engine() {
      loft(578, 712, 16, 36, METAL, through([[578, 32], [586, 40], [698, 40], [712, 30]]), through([[578, 74], [604, 96], [684, 96], [712, 78]]), () => 28, () => 7);
      both((s) => {
        sheet(12, 20, METAL, (u, v) => { const a = v * Math.PI * 2; return [mix(588, 696, u), s * (27 + 13 * signed(Math.cos(a), 0.4)), 96 + 9 * signed(Math.sin(a), 0.4)]; }, true);
        for (const [i, x] of [606, 642, 678].entries()) rod([[x, s * 40, 86], [x + 14, s * (56 - i * 3), 82], [704 - i * 2, s * (44 - i * 5), 88], [720, s * 14, 92]], 4.4, METAL);
      });
      turned(724, 0, 92, [[-14, 0], [-14, 9], [-8, 16], [8, 16], [14, 9], [14, 0]], METAL, 32);
      rod([[738, 0, 92], [820, 0, 94], [920, 0, 91], [1012, 0, 86]], 6.5, METAL);
    },
    front_wing() {
      const half = (f: (y: number) => number) => (y: number) => f(Math.abs(y));
      const mainLead = through([[0, 20], [40, 21], [90, 27], [132, 38], [156, 46], [174, 58], [190, 74]]);
      const mainTrail = through([[0, 54], [46, 55], [86, 58], [120, 64], [146, 70], [168, 80], [190, 92]]);
      const lift = through([[0, 24], [70, 20], [130, 13], [190, 12]]);
      blade(-191, 191, 56, PAINT, (y) => [half(mainLead)(y), half(lift)(y)], (y) => [half(mainTrail)(y), half(lift)(y) + 5], 3.2);
      both((s) => {
        for (let i = 0; i < 3; i++) {
          const [a, b, o, p] = [57 + i * 21, 75 + i * 21, 90 + i * 12, 101 + i * 12];
          const lead = through([[18, a], [92, a + 1], [126, mix(a, o, 0.36)], [160, mix(a, o, 0.66)], [191, o]]);
          const trail = through([[18, b], [92, b + 1], [126, mix(b, p, 0.4)], [160, mix(b, p, 0.68)], [191, p]]);
          const rise = through([[18, 1], [80, 0.92], [140, 0.6], [191, 0.36]]);
          blade(18, 191, 30, i === 1 ? CARBON : PAINT, (y) => [lead(y), lift(y) + 6 + (6 + i * 13) * rise(y)], (y) => [trail(y), lift(y) + 6 + (15 + i * 14) * rise(y)], 2.4, s);
        }
        // End plate and its dive plane.
        const top = through([[60, 20], [92, 30], [122, 46], [150, 68]]);
        sheet(20, 10, PAINT, (u, v) => { const x = mix(60, 153, u); return [x, s * (190 + Math.sin(u * 2.6) * 6 - v * v * 7), mix(8, top(x), v)]; });
        sheet(12, 4, CARBON, (u, v) => [mix(84, 136, u), s * (194 + v * 11 * Math.sin(u * Math.PI) ** 0.5), 16 + u * u * 16]);
      });
    },
    body() {
      const wide = through([[10, 6], [16, 14], [28, 19], [80, 23], [176, 33], [236, 40], [300, 46], [360, 52], [450, 56], [580, 48], [660, 39], [760, 29], [860, 19], [920, 14], [1004, 5]]);
      const top = through([[10, 54], [18, 62], [44, 70], [120, 85], [200, 101], [290, 116], [372, 124], [488, 120], [600, 116], [720, 110], [860, 103], [1004, 94]]);
      const low = through([[10, 50], [18, 45], [44, 45], [120, 52], [200, 57], [300, 56], [396, 40], [440, 30], [780, 30], [860, 54], [940, 76], [1004, 84]]);
      loft(10, 1004, 100, 40, PAINT, wide, top, low, through([[10, 2], [120, 2.5], [300, 3], [480, 3.2], [700, 2.6], [1004, 2]]));
      // Airbox and engine cover, and the fin on it.
      const spine = through([[496, 20], [520, 22], [560, 25], [640, 33], [740, 27], [860, 15], [1000, 4]]);
      const back = through([[496, 178], [512, 187], [536, 189], [556, 187], [604, 170], [700, 144], [820, 118], [920, 105], [1000, 97]]);
      const foot = through([[496, 140], [512, 118], [560, 96], [1000, 84]]);
      loft(496, 1000, 48, 28, PAINT, spine, back, foot, () => 2.1);
      sheet(40, 3, PAINT, (u, v) => { const x = mix(612, 996, u); return [x, 0, mix(back(x) - 3, Math.max(back(x), through([[612, 170], [646, 178], [976, 124], [996, 98]])(x)), v)]; });
      sheet(4, 28, VOID, (u, v) => { const a = v * Math.PI * 2; return [495.4 - Math.cos(u * 1.5) * 1.5, 16.5 * u * Math.cos(a), 160 + 21 * u * Math.sin(a)]; }, true);
      // Mirrors on their stalks.
      both((s) => { rod([[393, s * 50, 116], [398, s * 84, 126]], 1.8, CARBON, 2); sheet(12, 16, PAINT, (u, v) => { const [a, b] = [u * Math.PI, v * Math.PI * 2]; return [397 + 11 * Math.cos(a), s * (92 + 11 * Math.sin(a) * Math.cos(b)), 133 + 8 * Math.sin(a) * Math.sin(b)]; }, true); });
    },
    side_pods() {
      const out = through([[430, 126], [444, 134], [466, 145], [492, 149], [560, 151], [610, 148], [660, 134], [720, 113], [770, 88], [812, 66], [850, 47], [884, 32]]);
      const top = through([[430, 98], [440, 104], [470, 108], [512, 108], [620, 99], [700, 82], [780, 60], [846, 45], [884, 40]]);
      const low = through([[430, 66], [444, 58], [470, 46], [500, 32], [530, 20], [884, 18]]);
      // How far the flank is drawn in below, for the air to the floor.
      const cut = through([[430, 0.12], [500, 0.36], [600, 0.34], [740, 0.18], [884, 0]]);
      const flank = (x: number, v: number, k: number, s: 1 | -1): V => {
        const a = v * Math.PI * 2;
        const [t, b, y1] = [top(x), low(x), out(x)];
        const h = signed(Math.sin(a), 0.72);
        const inner = Math.min(38, y1 - 8);
        const reach = (y1 - inner) / 2;
        const y = (y1 + inner) / 2 + reach * k * signed(Math.cos(a), 0.72);
        const drawn = Math.max(0, -h) * cut(x) * Math.max(0, y - inner);
        return [x, s * (y - drawn), (t + b) / 2 + ((t - b) / 2) * k * h];
      };
      both((s) => {
        sheet(60, 32, PAINT, (u, v) => { const x = mix(430, 884, u); return flank(x, v, 1 - 0.16 * Math.max(0, 1 - u * 60) ** 2, s); }, true);
        // The inlet: a dark mouth behind a lip.
        sheet(6, 32, VOID, (u, v) => { const p = flank(430, v, 0.84 * u, s); return [444 - 13.5 * u ** 6, p[1], p[2]]; }, true);
      });
    },
    cockpit() {
      sheet(10, 40, VOID, (u, v) => { const a = v * Math.PI * 2; return [436 + 61 * u * Math.cos(a), 32 * u * signed(Math.sin(a), 0.8), 124.5 - 2.5 * u * u + (Math.cos(a) > 0 ? 3 * u : 0)]; }, true);
      // The padded rim around the head.
      rod([[404, 33, 122], [450, 36, 127], [486, 32, 131], [500, 18, 134], [503, 0, 135], [500, -18, 134], [486, -32, 131], [450, -36, 127], [404, -33, 122]], 5, CARBON);
      sheet(20, 28, HELMET, (u, v) => { const [a, b] = [u * Math.PI, v * Math.PI * 2]; return [456 - 18.5 * Math.cos(a), 15.5 * Math.sin(a) * Math.cos(b), 139 + 17 * Math.sin(a) * Math.sin(b)]; }, true);
      rod([[372, 0, 121], [384, 0, 140], [396, 0, 160]], 3.6, CARBON, 1.5);
      rod([[512, 30, 132], [500, 33, 153], [450, 37.5, 163], [412, 28, 163], [396, 0, 161], [412, -28, 163], [450, -37.5, 163], [500, -33, 153], [512, -30, 132]], 4.2, CARBON, 1.25, 14);
    },
    rear_wing() {
      blade(-92, 92, 16, PAINT, () => [1040, 160], () => [1078, 167], 4);
      blade(-93, 93, 16, PAINT, () => [1080, 169], () => [1110, 187], 3);
      blade(-60, 60, 10, CARBON, () => [1002, 82], () => [1036, 93], 3);
      const front = through([[58, 1010], [90, 1020], [130, 1026], [172, 1025], [184, 1032], [191, 1050]]);
      const rear = through([[58, 1034], [70, 1046], [96, 1072], [128, 1110], [160, 1118], [184, 1119], [191, 1112]]);
      const y = through([[58, 56], [84, 63], [112, 84], [140, 97], [170, 100], [191, 95]]);
      both((s) => sheet(26, 12, PAINT, (u, v) => { const z = mix(58, 191, u); return [mix(front(z), rear(z), v), s * (y(z) + Math.sin(v * 3) * 2), z]; }));
      rod([[1002, 0, 92], [1012, 0, 140], [1030, 0, 180], [1056, 0, 178], [1064, 0, 166]], 3.2, CARBON, 1.8);
    },
    tyres() {
      both((s) => {
        for (const [x, y, w] of [[220, 169.5, 61], [940, 159.5, 81]] as const) {
          const h = w / 2;
          turned(x, s * y, 72, [[-h + 2, 46], [-h - 1, 52], [-h, 62], [-h + 3, 68.5], [-h + 9, 71.4], [-h * 0.4, 72], [h * 0.4, 72], [h - 9, 71.4], [h - 3, 68.5], [h, 62], [h + 1, 52], [h - 2, 46]], RUBBER, 60);
          turned(x, s * y, 72, s > 0 ? [[h - 2, 46.5], [h - 3, 42], [h - 7, 30], [h - 9, 12], [h - 6, 7], [h - 5, 0]] : [[-h + 2, 46.5], [-h + 3, 42], [-h + 7, 30], [-h + 9, 12], [-h + 6, 7], [-h + 5, 0]], RIM, 48);
          turned(x, s * y, 72, s > 0 ? [[-h + 2, 46], [-h + 8, 30], [-h + 8, 0]] : [[h - 2, 46], [h - 8, 30], [h - 8, 0]], CARBON, 30);
        }
        // Over the front wheels.
        sheet(16, 5, CARBON, (u, v) => { const a = mix(0.55, 2.3, u); return [220 + Math.cos(a) * 80, s * (134 + v * 22 * Math.sin(u * 3)), 72 + Math.sin(a) * 80]; });
      });
    },
  };
  const parts = {} as Record<CarArea, Piece>;
  for (const id of AREAS) {
    const [from, first] = [faces.length, corners.length];
    build[id]();
    const [low, high]: [V, V] = [[Infinity, Infinity, Infinity], [-Infinity, -Infinity, -Infinity]];
    for (let k = first; k < corners.length; k += FLOATS) for (let a = 0; a < 3; a++) { low[a] = Math.min(low[a], corners[k + a]); high[a] = Math.max(high[a], corners[k + a]); }
    parts[id] = { from, count: faces.length - from, low, high, middle: [(low[0] + high[0]) / 2, (low[1] + high[1]) / 2, (low[2] + high[2]) / 2] };
  }
  return (made = { corners: new Float32Array(corners), faces: new Uint32Array(faces), parts });
}
