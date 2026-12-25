import { eyeOf, type Eye } from "@/components/stage/light";
import type { CarArea } from "./car-drawing";
import { carSolid, FLOATS } from "./car-solid";

/**
 * The car body drawn with WebGL 2, without a library: in the dark look a studio with long lights over a glossy floor, on paper an
 * engraving whose lines are the sections of the car. Null when the browser has no WebGL 2; the page then works without the picture.
 */
export type CarItem = {
  area: CarArea;
  /** Moved by this much, in lengths of 100 cm. */
  move?: [number, number, number];
  /** Both sides of the car drawn apart by this much. */
  apart?: number;
  color: string;
  /** 0 is lit by the studio, 1 glows by itself. */
  glow?: number;
  /** How much of the light reaches it, 0 to 1. */
  gain?: number;
  /** Its colour stands for a value: carbon and metal take it as well, so that a floor reads like a wing. */
  tinted?: boolean;
  /** Painted in as many bands from its front to its back as it has values: the colour of each, and how brightly it burns, 0 to 1. */
  bands?: { color: string; heat: number }[];
  /** Only a sheet of light in its shape. */
  shell?: boolean;
  /** Drawn from its front up to this share of its length. */
  upto?: number;
};
export type CarShot = { w: number; h: number; scale: number; eye: Eye; paper: boolean; bg: string; fg: string; items: CarItem[]; /** The floor shows the car again. */ floor?: boolean };
/** One metre of the car is this many units of the drawing. */
export const METRE = 200;
export const inScene = (x: number, y: number, z: number): [number, number, number] => [(x - 560) / METRE, z / METRE, y / METRE];

const VS = `#version 300 es
in vec3 aP; in vec3 aN; in float aM;
uniform vec3 uMove; uniform vec4 uTurn; uniform vec4 uView; uniform vec2 uSize; uniform float uFlip, uApart;
out vec3 vP; out vec3 vN; out vec3 vO; flat out float vM;
void main() {
  vec3 p = vec3((aP.x - 560.) / 200., aP.z / 200., aP.y / 200. + sign(aP.y) * uApart) + uMove;
  vP = p; vN = vec3(aN.x, aN.z, aN.y); vO = aP; vM = aM;
  p.y *= uFlip;
  float rx = p.x * uTurn.x + p.z * uTurn.y, rz = -p.x * uTurn.y + p.z * uTurn.x;
  float ry = p.y * uTurn.z - rz * uTurn.w, d = p.y * uTurn.w + rz * uTurn.z;
  float w = max(.1, (uView.x - d) / uView.x);
  gl_Position = vec4(((uView.z / uSize.x) * 2. - 1.) * w + 2. * rx * uView.y / uSize.x, (1. - (uView.w / uSize.y) * 2.) * w + 2. * ry * uView.y / uSize.y, (w - 1.) * .55 * w, w);
}`;
const FS = `#version 300 es
precision highp float;
in vec3 vP; in vec3 vN; in vec3 vO; flat in float vM;
uniform vec3 uEye, uColor, uBg, uFg; uniform float uGlow, uGain, uUpto, uFlip, uPaper, uShell, uTint; uniform vec2 uSpan; uniform vec4 uBand[12]; uniform float uBands;
out vec4 o;
float box(vec2 q, vec2 half_, float soft) { vec2 d = abs(q) - half_; return smoothstep(soft, -soft, max(d.x, d.y)); }
/** What a ray meets in the studio: two long lamps over the car, a low wall of light behind it, a faint one in front. */
float studio(vec3 p, vec3 r, float soft) {
  float l = 0.;
  if (r.y > .02) {
    float t = (2.6 - p.y) / r.y; vec2 q = p.xz + r.xz * t;
    l += 1.5 * box(q - vec2(0., -1.15), vec2(3.6, .34), soft * (.3 + t * .1));
    l += .75 * box(q - vec2(.2, 1.5), vec2(3.2, .1), soft * (.25 + t * .1));
  }
  if (r.z < -.02) { float t = (-4.2 - p.z) / r.z; vec2 q = p.xy + r.xy * t; l += .55 * box(q - vec2(0., 1.1), vec2(5.4, .5), .5 + soft); }
  if (r.z > .02) { float t = (4.6 - p.z) / r.z; vec2 q = p.xy + r.xy * t; l += .5 * box(q - vec2(-1., 2.1), vec2(4.2, .34), .3 + soft * .8) + .1 * box(q - vec2(-1., .7), vec2(4.6, 1.2), 1.); }
  return l;
}
void main() {
  float along = (vO.x - uSpan.x) / max(1., uSpan.y - uSpan.x);
  if (along > uUpto) discard;
  vec3 V = normalize(uEye - vP), N = normalize(vN);
  if (dot(N, V) < 0.) N = -N;
  float nv = clamp(dot(N, V), 0., 1.), edge = 1. - nv;
  float cut = uUpto < 1. ? smoothstep(.03, 0., uUpto - along) : 0.;
  int m = int(vM + .5);
  bool paint = m == 0 || (uTint > .5 && m < 4);
  vec3 tone = uColor; float heat = 0., seam = 1.;
  if (uBands > .5 && m < 4) {
    // The suspension stands at both axles: each one carries every band.
    float place = uSpan.y - uSpan.x > 800. && uSpan.x > 100. ? (vO.x < 560. ? (vO.x - 150.) / 136. : (vO.x - 846.) / 160.) : along;
    float at = clamp(place, 0., .9999) * uBands, w = fwidth(at);
    vec4 b = uBand[int(at)];
    tone = b.rgb; heat = b.a; paint = true;
    float gap = min(fract(at), 1. - fract(at));
    seam = (at < .5 || at > uBands - .5) ? 1. : smoothstep(w * .3, w * 1.6, gap);
  }
  // A pale colour would drown its own shape when it shines: its light is held to the same strength for every constructor.
  vec3 hue = tone * min(1., .42 / max(.05, dot(tone, vec3(.3, .59, .11))));
  float s = vO.x / 5., aa = fwidth(s);
  float line = abs(fract(s) - .5) * 2.;
  if (uPaper > .5) {
    if (uShell > .5) {
      float ink = clamp(pow(edge, 2.6) * .8 + .5 * (1. - smoothstep(.12, .12 + aa * 2., line)) * step(aa, .5) * .4 + cut * .9, 0., 1.) * uGain;
      o = vec4(mix(uBg, uColor, ink), 1.); if (ink < .06) discard; return;
    }
    float lit = .12 + .88 * max(0., dot(N, normalize(vec3(-.35, .85, .45))));
    lit *= paint ? 1. : m == 1 ? .5 : m == 2 ? .8 : m == 3 ? .3 : m == 4 ? .02 : m == 6 ? .55 : .9;
    float want = clamp(pow(1. - lit, 1.15), .03, .97);
    float ink = mix(1. - smoothstep(want - aa, want + aa, line), want, smoothstep(.35, .8, aa));
    ink = max(ink * .86, smoothstep(.24, .08, nv));
    vec3 base = mix(paint ? tone : mix(uColor, uFg, .75), uFg, .15);
    if (uBands > .5 && m < 4) ink = max(ink * (.5 + .5 * heat), (1. - seam) * .8) + .34 * heat * (1. - ink);
    ink = mix(ink * .34, ink, uGain);
    vec3 c = mix(uBg, base, ink);
    if (uGlow > 0.) c = mix(c, mix(tone, uFg, .4), uGlow * .62);
    o = vec4(c, 1.); return;
  }
  if (uShell > .5) {
    float l = pow(edge, 3.2) * .95 + .02 + .1 * (1. - smoothstep(.1, .1 + aa * 2., line)) * smoothstep(.6, .2, aa) + cut * .8;
    o = vec4((hue * l + vec3(pow(edge, 9.) * .32 + cut * .3)) * uGain, 1.); return;
  }
  vec3 R = reflect(-V, N);
  float gloss = m == 0 ? .12 : m == 1 ? .3 : m == 2 ? .5 : m == 3 ? 1.2 : m == 5 ? .08 : .4;
  // Where the surface bends within a pixel, the lamps are seen blurred instead of in dots.
  gloss = max(gloss, min(1.4, length(fwidth(N)) * 1.3));
  float f0 = m == 2 ? .42 : m == 6 ? .16 : m == 3 ? .02 : m == 4 ? .0 : .05;
  float F = f0 + (1. - f0) * pow(edge, 5.) * (m == 3 ? .5 : m == 4 ? .15 : m == 1 ? .4 : 1.);
  float L = studio(vP, R, gloss), soft = studio(vP, normalize(R + N * .9), 1.1);
  // A colour that stands for a value must not be washed out by the lamps.
  if (uTint > .5 || uBands > .5) { L *= .45; soft *= .8; }
  vec3 base = paint ? tone : m == 1 ? vec3(.032, .03, .038) : m == 2 ? vec3(.3, .29, .33) : m == 3 ? vec3(.02, .019, .022) : m == 4 ? vec3(.002) : m == 5 ? vec3(.5, .48, .54) : vec3(.12, .115, .13);
  if (m == 6) { vec2 q = vec2(vO.x < 560. ? vO.x - 220. : vO.x - 940., vO.z - 72.); float a = atan(q.y, q.x) * 1.5915494; base *= .45 + 1.5 * smoothstep(.1, .2, abs(fract(a) - .5)) * smoothstep(8., 12., length(q)); }
  vec3 lamp = vec3(1., .98, 1.02), wall = vec3(.78, .74, 1.);
  // Paint: flakes that take the lamps softly, under a clear coat that mirrors them.
  vec3 c = base * (.018 + .42 * soft + .1 * max(0., N.y)) * lamp + base * L * (paint ? .5 : .3) + lamp * L * F * 1.15;
  c += (paint ? mix(tone, vec3(1.), .35) : wall * .6) * pow(edge, 3.5) * max(0., .35 - N.z * .9 + N.y * .3) * (m == 4 ? .1 : m == 3 ? .35 : .75);
  c *= mix(1., .5, smoothstep(.12, 0., vP.y));
  c = mix(c, c * .35 + hue * (.42 + .7 * soft + .5 * pow(edge, 1.6)) + vec3(1.) * (pow(edge, 3.) * .6 + .05 + .5 * L * F), uGlow);
  if (uBands > .5 && m < 4) c = (c * (.3 + .7 * heat) + hue * heat * heat * (.34 + .7 * pow(edge, 1.8)) + vec3(1.) * heat * heat * .1 * pow(edge, 3.)) * (.25 + .75 * seam);
  c *= uGain;
  c = 1. - exp(-c * 1.55);
  if (uFlip < 0.) c *= .34 * exp(-max(0., vP.y) * 2.6);
  o = vec4(uBg + c * (1. - uBg), 1.);
}`;

type Kit = { el: HTMLCanvasElement; gl: WebGL2RenderingContext; u: (n: string) => WebGLUniformLocation | null };
let kit: Kit | null = null;
let without = false;
let coming: { el: HTMLCanvasElement; gl: WebGL2RenderingContext; p: WebGLProgram; beside: { COMPLETION_STATUS_KHR: number } | null } | null = null;
/** Whether this browser cannot draw it at all. */
export const cannot = () => without;
/** `patient`: nothing while the browser still compiles, instead of holding the page until it is done. */
function ready(patient: boolean): Kit | null {
  if (kit && !kit.gl.isContextLost()) return kit;
  if (without) return null;
  if (!coming || coming.gl.isContextLost()) begin();
  if (!coming) return null;
  if (patient && coming.beside && !coming.gl.getProgramParameter(coming.p, coming.beside.COMPLETION_STATUS_KHR)) return null;
  const { el, gl, p } = coming;
  coming = null;
  if (!gl.getProgramParameter(p, gl.LINK_STATUS) && !gl.isContextLost()) { if (process.env.NODE_ENV !== "production") console.error(gl.getProgramInfoLog(p), ...(gl.getAttachedShaders(p) ?? []).map((s) => gl.getShaderInfoLog(s))); without = true; return null; }
  return (kit = furnish(el, gl, p));
}
function begin() {
  const el = document.createElement("canvas");
  const gl = el.getContext("webgl2", { antialias: true, alpha: false, preserveDrawingBuffer: false });
  if (!gl) { without = true; return; }
  const p = gl.createProgram()!;
  for (const [type, src] of [[gl.VERTEX_SHADER, VS], [gl.FRAGMENT_SHADER, FS]] as const) {
    const s = gl.createShader(type)!;
    gl.shaderSource(s, src);
    gl.compileShader(s);
    gl.attachShader(p, s);
  }
  gl.linkProgram(p);
  coming = { el, gl, p, beside: gl.getExtension("KHR_parallel_shader_compile") };
}
function furnish(el: HTMLCanvasElement, gl: WebGL2RenderingContext, p: WebGLProgram): Kit {
  gl.useProgram(p);
  const { corners, faces } = carSolid();
  gl.bindBuffer(gl.ARRAY_BUFFER, gl.createBuffer());
  gl.bufferData(gl.ARRAY_BUFFER, corners, gl.STATIC_DRAW);
  gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, gl.createBuffer());
  gl.bufferData(gl.ELEMENT_ARRAY_BUFFER, faces, gl.STATIC_DRAW);
  for (const [name, size, from] of [["aP", 3, 0], ["aN", 3, 3], ["aM", 1, 6]] as const) {
    const at = gl.getAttribLocation(p, name);
    gl.enableVertexAttribArray(at);
    gl.vertexAttribPointer(at, size, gl.FLOAT, false, FLOATS * 4, from * 4);
  }
  gl.enable(gl.DEPTH_TEST);
  gl.depthFunc(gl.LEQUAL);
  const seen = new Map<string, WebGLUniformLocation | null>();
  return { el, gl, u: (n) => { if (!seen.has(n)) seen.set(n, gl.getUniformLocation(p, n)); return seen.get(n)!; } };
}
const rgb = (hex: string): [number, number, number] => [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16) / 255) as [number, number, number];

/** Said in the place of the picture when the browser cannot draw it. */
export const NO_PICTURE = "The picture needs WebGL 2, which this browser does not offer.";

/** Without a graphics card a large picture takes too long: when the moments follow one another too slowly, they are drawn smaller. */
const pace = { last: 0, slow: 0, quality: 1 };
function quality(): number {
  const now = performance.now();
  const gap = now - pace.last;
  pace.last = now;
  // A picture that stood still tells nothing about the speed.
  if (gap < 700) pace.slow = pace.slow * 0.7 + gap * 0.3;
  if (pace.slow > 60 && pace.quality > 0.45) { pace.quality *= 0.75; pace.slow = 40; }
  return pace.quality;
}

/** The picture of a moment, to be laid under everything else of a stage: it fills its ground. */
export function carShot(shot: CarShot, /** Nothing while the browser still prepares it; the next frame asks again. */ patient = false): HTMLCanvasElement | null {
  const k = ready(patient);
  if (!k) return null;
  const { el, gl, u } = k;
  const { w, h, eye, paper } = shot;
  // On a plain screen it is drawn larger and made small again: thin bright edges would break into dots.
  const scale = (shot.scale < 1.5 && w * h < 1_100_000 ? shot.scale * 1.5 : shot.scale) * quality();
  const [cw, ch] = [Math.max(1, Math.round(w * scale)), Math.max(1, Math.round(h * scale))];
  if (el.width !== cw || el.height !== ch) [el.width, el.height] = [cw, ch];
  const bg = rgb(shot.bg);
  gl.viewport(0, 0, cw, ch);
  gl.depthMask(true);
  gl.clearColor(...bg, 1);
  gl.clear(gl.COLOR_BUFFER_BIT | gl.DEPTH_BUFFER_BIT);
  const [cy, sy, cp, sp] = [Math.cos(eye.yaw), Math.sin(eye.yaw), Math.cos(eye.pitch), Math.sin(eye.pitch)];
  gl.uniform4f(u("uTurn"), cy, sy, cp, sp);
  gl.uniform4f(u("uView"), eye.far, eye.zoom, eye.x, eye.y);
  gl.uniform2f(u("uSize"), w, h);
  
  gl.uniform3f(u("uBg"), ...bg);
  gl.uniform3f(u("uFg"), ...rgb(shot.fg));
  gl.uniform1f(u("uPaper"), paper ? 1 : 0);
  const { parts } = carSolid();
  const draw = (i: CarItem, flip: number) => {
    const piece = parts[i.area];
    gl.uniform3f(u("uMove"), ...(i.move ?? [0, 0, 0]));
    gl.uniform3f(u("uColor"), ...rgb(i.color));
    gl.uniform1f(u("uGlow"), i.glow ?? 0);
    gl.uniform1f(u("uGain"), i.gain ?? 1);
    gl.uniform1f(u("uShell"), i.shell ? 1 : 0);
    gl.uniform1f(u("uTint"), i.tinted ? 1 : 0);
    gl.uniform1f(u("uUpto"), i.upto ?? 1);
    gl.uniform1f(u("uApart"), i.apart ?? 0);
    gl.uniform1f(u("uFlip"), flip);
    gl.uniform3f(u("uEye"), -cp * sy * eye.far, sp * eye.far * flip, cp * cy * eye.far);
    gl.uniform1f(u("uBands"), i.bands?.length ?? 0);
    if (i.bands?.length) gl.uniform4fv(u("uBand"), new Float32Array(i.bands.slice(0, 12).flatMap((b) => [...rgb(b.color), b.heat])));
    gl.uniform2f(u("uSpan"), piece.low[0], piece.high[0]);
    gl.drawElements(gl.TRIANGLES, piece.count, gl.UNSIGNED_INT, piece.from * 4);
  };
  const solid = shot.items.filter((i) => !i.shell);
  gl.disable(gl.BLEND);
  if (shot.floor && !paper) for (const i of solid) draw(i, -1);
  for (const i of solid) draw(i, 1);
  // Sheets of light add up and hide nothing.
  if (!paper) { gl.enable(gl.BLEND); gl.blendFunc(gl.ONE, gl.ONE); gl.depthMask(false); }
  for (const i of shot.items) if (i.shell) draw(i, 1);
  return el;
}

/** The part at a place of the canvas, the nearest first; null beside the car. */
export function carPick(eye: Eye, items: CarItem[], x: number, y: number, reach = 9): CarArea | null {
  const { corners, faces, parts } = carSolid();
  const see = eyeOf(eye);
  let [best, area]: [number, CarArea | null] = [0, null];
  for (const i of items) {
    if (i.gain === 0) continue;
    const { from, count, low, high } = parts[i.area];
    const [mx, my, mz] = i.move ?? [0, 0, 0];
    const end = low[0] + (high[0] - low[0]) * (i.upto ?? 1);
    // Every third corner is close enough: patches are smaller than the reach.
    for (let k = from; k < from + count; k += 3) {
      const c = faces[k] * FLOATS;
      if (corners[c] > end) continue;
      const [px, py, pz] = inScene(corners[c], corners[c + 1], corners[c + 2]);
      const [sx, sy, near] = see(px + mx, py + my, pz + Math.sign(corners[c + 1]) * (i.apart ?? 0) + mz);
      if (near > best && (sx - x) ** 2 + (sy - y) ** 2 < reach * reach) [best, area] = [near, i.area];
    }
  }
  return area;
}
