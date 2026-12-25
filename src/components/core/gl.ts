import { shinesFull } from "@/lib/appearance";
import { landDots } from "@/lib/core/geo";
import type { Grade } from "@/lib/core/film";
import type { FormationId, Layout } from "@/lib/core/layout";

/**
 * Draws the Core with plain WebGL 2: one glowing point per record, threads for the seasons of the drivers, light added up
 * and spread over the picture, so dense places burn brighter. No library. Everything a point means (place, colour, size)
 * is decided outside; this file only moves and lights it. Every point is a record; the haze, the glow and the reflection
 * below are made of the light of those points and add none of their own.
 */
export type CoreTheme = { light: boolean; bg: [number, number, number] };
export type Quality = "full" | "reduced";
const LEVEL_KEY = "core:level";
/** How far the picture had to be taken down on this device the last time. */
const lastLevel = () => { try { const n = Number(localStorage.getItem(LEVEL_KEY)); return Number.isInteger(n) && n > 0 && n < 9 ? n : 0; } catch { return 0; } };
const keepLevel = (n: number) => { try { localStorage.setItem(LEVEL_KEY, String(n)); } catch { /* It is found out again. */ } };

/** The light that runs through what is chosen: where it stands on the axis of time, how short its tail is and how bright it burns. */
const COMET = "uniform vec3 uComet; uniform float uLens;";
/** While something is chosen the rest stays as a ghost of itself: its shape in the violet of the room, without its colours. */
const GHOST = `
vec3 ghost(vec3 colour, float state) {
  return mix(colour, vec3(0.52, 0.42, 1.0) * (0.5 + 0.8 * dot(colour, vec3(0.33))), 0.85 * (1.0 - smoothstep(0.21, 0.31, state)));
}`;
/** How much of a place the globe leaves in sight: what is behind it goes out, what is inside it shines through. */
const BALL = `
float seen(vec3 p, vec3 eye) {
  if (length(p) < 0.93) return 0.5;
  vec3 d = p - eye; float far = length(d); d /= far;
  float t = min(-dot(eye, d), far);
  return mix(0.05, 1.0, smoothstep(0.95, 1.0, length(eye + d * t)));
}`;
/** On its way to another shape everything is drawn towards the middle and thrown out again, turning as it goes; `mid` is 1 half way. */
const SWIRL = `
vec3 swirl(vec3 p, float mid) {
  float a = mid * 1.15 / (0.45 + length(p.xz));
  p.xz = mat2(cos(a), sin(a), -sin(a), cos(a)) * p.xz;
  return p * (1.0 - 0.34 * mid);
}
// The front of a wave pushes what it passes away from its beginning, and lets it fall back.
vec3 push(vec3 p) {
  vec3 d = p - uPing.xyz; float far = length(d);
  float w = (far - uPing.w) / 0.2;
  return p + d / max(far, 1e-3) * exp(-w * w) * uPingA * 0.1;
}`;
const POINT_VS = `#version 300 es
${COMET}
layout(location=0) in vec3 aFrom; layout(location=1) in vec3 aTo; layout(location=2) in vec3 aColor;
layout(location=3) in vec4 aInfo; // size, state, time, seed
layout(location=4) in vec3 aCrowd; // how much light a point keeps among its neighbours, in the last shape and in this one; its value, 0 to 1
uniform mat4 uView; uniform mat4 uProj; uniform float uMix, uClock, uNow, uFrom, uGrow, uScale, uLive, uReach, uPingA, uNear, uPlane, uPitchV, uDof, uGain, uBall; uniform vec3 uEye; uniform vec4 uPing; uniform vec2 uMirror; uniform int uNodes, uHover; uniform vec4 uTorch;
${BALL}${GHOST}${SWIRL}
out vec3 vColor; out float vGlow; flat out vec2 vStar; flat out vec4 vForm; // radius in pixels, value, whether it is a thing, how far out of focus
void main() {
  float m = clamp(uMix * 1.7 - aInfo.w * 0.7, 0.0, 1.0); m = m * m * (3.0 - 2.0 * m);
  vec3 p = mix(aFrom, aTo, m);
  // Growth: a point falls in from far outside when its day comes; what has no day comes at a moment of its own.
  float born = 1.0;
  if (uGrow < 1.2) {
    float g = clamp((uGrow - (aInfo.z >= 0.0 ? aInfo.z : aInfo.w)) * 7.0, 0.0, 1.0);
    born = step(0.0001, g);
    float e = 1.0 - pow(1.0 - g, 3.0);
    float th = aInfo.w * 81.7, ph = fract(aInfo.w * 57.31) * 3.14159;
    vec3 far = vec3(cos(th) * sin(ph), cos(ph), sin(th) * sin(ph)) * 3.4;
    p = mix(far, p, e);
  }
  float mid = sin(3.14159 * m);
  float a = aInfo.w * 6.283 + p.y * 3.0;
  p = swirl(p, mid) + vec3(cos(a), sin(a * 1.7), sin(a)) * mid * 0.16;
  p += vec3(sin(uClock * 0.6 + aInfo.w * 40.0), cos(uClock * 0.5 + aInfo.w * 70.0), sin(uClock * 0.4 + aInfo.w * 90.0)) * 0.004 * uLive * min(1.0, -(uView * vec4(p, 1.0)).z / uReach);
  p = push(p);
  // The picture on the black glass below: the same point, as deep under the floor as it stands above it.
  float over = p.y - uMirror.x;
  if (uMirror.y > 0.0) p.y = uMirror.x - over;
  vec4 v = uView * vec4(p, 1.0);
  gl_Position = uProj * v;
  float z = max(0.05, -v.z);
  vec2 hand = (gl_Position.xy / max(gl_Position.w, 1e-3) - uTorch.xy) * vec2(uTorch.z, 1.0);
  float torch = exp(-dot(hand, hand) * 34.0) * uTorch.w;
  float close = uReach / z; // 1 at the usual distance, more when the camera has come closer
  float shown = aInfo.y;
  float flash = 0.0;
  if (uNow <= 1.0 && aInfo.z >= 0.0) {
    float d = uNow - aInfo.z;
    if (d < 0.0 || aInfo.z < uFrom) shown *= 0.0; else if (uNow < 1.0) flash = exp(-d * 60.0);
  }
  // Something is chosen: a light runs through its records in the order of their dates, again and again.
  if (uLive > 0.5 && uGrow >= 1.2 && shown > 2.0 && aInfo.z >= 0.0) { float d = uComet.x - aInfo.z; if (d > 0.0) flash += 0.55 * uComet.z * exp(-d * uComet.y * 2.3); }
  if (uGrow < 1.2) { float d = uGrow - (aInfo.z >= 0.0 ? aInfo.z : aInfo.w); shown *= born; flash = max(flash, d > 0.1 ? exp(-(d - 0.1) * 26.0) : 0.35 * born); }
  float depth = clamp(1.6 - z / uLens * 0.22, 0.35, 1.25) * smoothstep(0.05, 0.3, z);
  // Closer, the neighbours stand apart, and each point gets its own light back.
  shown *= mix(pow(mix(aCrowd.x, aCrowd.y, m), 1.0 / max(1.0, close * 0.8)), 1.0, clamp(shown - 1.0, 0.0, 1.0));
  // A wave that runs out from one place lights what it passes.
  float wave = (distance(p, uPing.xyz) - uPing.w) / 0.17;
  wave = exp(-wave * wave) * uPingA * step(0.002, shown);
  shown += wave * 0.8;
  // From close up only what stands around the place looked at is in full light: what hangs in front of it makes way, what is far behind fades.
  float plane = z / uPlane;
  float kept = smoothstep(0.3, 0.72, plane) * (1.0 - 0.72 * smoothstep(1.3, 2.4, plane));
  shown *= mix(1.0, mix(kept, 1.0, clamp(shown - 1.6, 0.0, 0.6) / 0.6), uNear) * (1.0 - 0.12 * uNear);
  shown += min(shown, 0.6) * torch * 1.5;
  if (gl_VertexID == uHover) { shown = max(shown, 0.9) + 0.8; flash += 0.35; }
  vGlow = shown * depth * (1.0 + flash * 2.5) * mix(uGain, 1.0, clamp(shown - 1.0, 0.0, 1.0));
  if (uBall > 0.0) vGlow *= mix(1.0, seen(p, uEye), uBall);
  if (uMirror.y > 0.0) vGlow *= uMirror.y * exp(-max(0.0, over) * 1.15) * step(-0.02, over);
  vColor = mix(ghost(aColor, aInfo.y), vec3(1.0), min(1.0, flash * 0.6 + wave * 0.25));
  // What stands far behind takes on the violet of the room.
  vColor = mix(vColor, vColor * vec3(0.62, 0.6, 1.08), 0.55 * smoothstep(1.05, 1.7, plane));
  // Twice as close is not twice as large: the points come apart instead of melting into each other.
  float grown = close <= 1.0 ? close : pow(close, 0.42);
  gl_PointSize = max(1.0, aInfo.x * (1.0 + flash * 1.4 + min(1.4, max(0.0, shown - 1.0) * 0.8)) * uScale / uReach * grown);
  // Out of the plane the camera looks at, a point opens into a soft disc. What is chosen or pointed at stays sharp.
  float blur = clamp((abs(plane - 1.0) - 0.14) * 1.7, 0.0, 1.0) * uDof * (1.0 - clamp(shown - 1.0, 0.0, 1.0)) * (gl_VertexID == uHover ? 0.0 : 1.0);
  float wide = min(gl_PointSize + blur * 15.0 * uPitchV, 30.0 * uPitchV);
  vGlow *= mix(1.0, max(0.05, pow(gl_PointSize / max(wide, 1.0), 1.55)), step(0.001, blur));
  gl_PointSize = max(gl_PointSize, blur > 0.001 ? wide : 0.0);
  vForm = vec4(gl_PointSize * 0.5, aCrowd.z, gl_VertexID < uNodes ? 1.0 : 0.0, blur);
  // A thing that is lit burns like a star: rays of light stand around it, longer the more it is lit.
  float star = gl_VertexID < uNodes && uMirror.y <= 0.0 ? smoothstep(1.35, 2.2, shown) : 0.0;
  vStar = vec2(1.0 + star * (3.0 + 2.5 * min(1.0, flash)), star);
  gl_PointSize *= vStar.x;
  if (shown <= 0.002) gl_Position = vec4(2.0, 2.0, 2.0, 1.0);
}`;
const POINT_FS = `#version 300 es
precision highp float; in vec3 vColor; in float vGlow; flat in vec2 vStar; flat in vec4 vForm; uniform float uPitch; out vec4 o;
void main() {
  vec2 q = (gl_PointCoord * 2.0 - 1.0) * vStar.x; float d = dot(q, q);
  float rays = 0.0;
  if (vStar.y > 0.0) {
    // Three blades across one another; the level one is the longest, as in the eye of a telescope.
    float end = 1.0 - smoothstep(0.55, 1.0, length(q) / vStar.x);
    vec2 a = abs(q), b = abs(vec2(q.x * 0.5 + q.y * 0.866, q.y * 0.5 - q.x * 0.866)), c = abs(vec2(q.x * 0.5 - q.y * 0.866, q.y * 0.5 + q.x * 0.866));
    rays = (exp(-a.y * 15.0 - a.x * 0.75) + 0.6 * exp(-b.y * 17.0 - b.x * 1.1) + 0.6 * exp(-c.y * 17.0 - c.x * 1.1)) * vStar.y * end * 0.85;
  }
  if (d > 1.0) { if (rays < 0.004) discard; o = vec4(mix(vColor, vec3(1.0), 0.35) * vGlow * rays, 1.0); return; }
  float body = smoothstep(0.32, 0.05, d) + 0.35 * exp(-d * 4.5) * (1.0 - d);
  // Large enough to have a form: a disc with an edge one pixel wide, and around it a ring that is closed as far as the value goes.
  float wide = vForm.x / uPitch;
  float form = smoothstep(4.0, 8.0, wide) * (1.0 - smoothstep(0.0, 0.25, vForm.w));
  if (form > 0.0) {
    float r = sqrt(d) * vForm.x;
    float disc = 1.0 - smoothstep(-0.6, 0.6, r - vForm.x * 0.34);
    float line = 1.0 - smoothstep(0.0, 0.75, abs(r - vForm.x * 0.72) - 0.4 * uPitch);
    float turn = atan(q.x, -q.y) / 6.28319; turn += step(turn, 0.0);
    float ring = line * mix(turn < vForm.y ? 0.85 : 0.13, 0.55, vForm.z) * smoothstep(7.0, 11.0, wide);
    body = mix(body, disc * 0.95 + ring + 0.1 * exp(-d * 5.0) * (1.0 - d), form);
  }
  // The disc of a lens: even in the middle, a little brighter at the rim.
  if (vForm.w > 0.0) body = mix(body, (0.55 + 0.35 * smoothstep(0.35, 0.85, d)) * (1.0 - smoothstep(0.82, 1.0, d)), smoothstep(0.0, 0.35, vForm.w));
  o = vec4(vColor * vGlow * body + mix(vColor, vec3(1.0), 0.35) * vGlow * rays, 1.0);
}`;
/** A line is a ribbon with soft edges that faces the camera: thin far away, broader close by and where it carries more. */
const LINE_VS = `#version 300 es
${COMET}
layout(location=0) in vec3 aFromA; layout(location=1) in vec3 aFromB; layout(location=2) in vec3 aToA; layout(location=3) in vec3 aToB;
layout(location=4) in vec3 aColorA; layout(location=5) in vec3 aColorB; layout(location=6) in vec2 aInfoA; layout(location=7) in vec2 aInfoB; // state, time
uniform mat4 uView; uniform mat4 uProj; uniform float uMix, uClock, uNow, uFrom, uGrow, uLive, uFade, uPingA, uNear, uPlane, uPitchV, uReach, uGain, uBall; uniform vec3 uEye; uniform vec4 uPing; uniform vec2 uMirror, uWindow; uniform float uTube; uniform vec4 uTorch;
${BALL}${GHOST}${SWIRL}
out vec3 vColor; out vec2 vAcross; // place across the ribbon in pixels, half of its width
void main() {
  bool b = gl_VertexID > 1;
  float side = (gl_VertexID & 1) == 0 ? -1.0 : 1.0;
  float m = uMix * uMix * (3.0 - 2.0 * uMix);
  vec3 pa = mix(aFromA, aToA, m), pb = mix(aFromB, aToB, m);
  float mid = sin(3.14159 * m); if (mid > 0.001) { pa = swirl(pa, mid); pb = swirl(pb, mid); }
  if (uPingA > 0.0) { pa = push(pa); pb = push(pb); }
  vec3 p = b ? pb : pa; vec2 info = b ? aInfoB : aInfoA; vec3 colour = b ? aColorB : aColorA;
  float over = p.y - uMirror.x;
  vec3 real = p;
  if (uMirror.y > 0.0) { pa.y = 2.0 * uMirror.x - pa.y; pb.y = 2.0 * uMirror.x - pb.y; p = b ? pb : pa; }
  vec4 va = uView * vec4(pa, 1.0), vb = uView * vec4(pb, 1.0), v = b ? vb : va;
  vec4 ca = uProj * va, cb = uProj * vb, c = b ? cb : ca;
  float z = -v.z;
  float wave = (distance(real, uPing.xyz) - uPing.w) / 0.17; wave = exp(-wave * wave) * uPingA;
  float pulse = exp(-pow((fract(info.y - uClock * 0.045) - 0.5) * 22.0, 2.0)) * uLive;
  // Along the line of a chosen driver: a head with a tail, once through the career.
  float behind = uComet.x - info.y;
  float comet = step(1.8, info.x) * uLive * uComet.z * (behind >= 0.0 ? exp(-behind * uComet.y) : exp(behind * 500.0));
  float on = uNow <= 1.0 && (info.y > uNow || info.y < uFrom) ? 0.0 : 1.0;
  float d = uGrow - 0.12 - info.y;
  if (uGrow < 1.2) on *= d < 0.0 ? 0.0 : 1.0 + 5.0 * exp(-d * 30.0);
  float plane = z / uPlane;
  float chosen = clamp(info.x - 1.0, 0.0, 1.0);
  vec2 hand = (c.xy / max(c.w, 1e-3) - uTorch.xy) * vec2(uTorch.z, 1.0);
  float torch = exp(-dot(hand, hand) * 34.0) * uTorch.w;
  float strong = 0.20 + 0.22 * chosen + pulse * 0.9 + wave * 0.7 + comet * 2.4 + torch * 0.34;
  vColor = ghost(colour, info.x) * info.x * on * uFade * strong * clamp(1.6 - z / uLens * 0.22, 0.3, 1.2) * smoothstep(0.05, 0.5, z) * mix(1.0, 0.5 * smoothstep(0.3, 0.8, plane) * (1.0 - 0.7 * smoothstep(1.3, 2.4, plane)), uNear);
  vColor *= mix(uGain, 1.0, chosen);
  if (uBall > 0.0) vColor *= mix(1.0, seen(real, uEye), uBall);
  vColor = mix(vColor, vColor * vec3(0.62, 0.6, 1.08), 0.55 * smoothstep(1.05, 1.7, plane));
  if (uMirror.y > 0.0) vColor *= uMirror.y * exp(-max(0.0, over) * 1.15) * step(-0.02, over);
  float close = clamp(uReach / max(0.05, z), 0.7, 2.6);
  float half_ = 0.5 * uPitchV * (0.95 * sqrt(close) + chosen * 1.5 + (pulse + comet) * 0.8);
  vec2 sa = ca.xy / max(ca.w, 1e-4) * uWindow, sb = cb.xy / max(cb.w, 1e-4) * uWindow;
  vec2 along = sb - sa; float len = length(along);
  vec2 n = len > 1e-3 ? vec2(-along.y, along.x) / len : vec2(0.0, 1.0);
  // A thin line of full light in a wider, faint one of its colour, as a tube that glows.
  float reach = half_ + 0.75 + uTube * uPitchV * 2.6;
  c.xy += n * side * reach / uWindow * c.w;
  vAcross = vec2(side * reach, half_);
  gl_Position = min(ca.w, cb.w) < 0.05 || max(max(vColor.r, vColor.g), vColor.b) < 0.0004 ? vec4(2.0, 2.0, 2.0, 1.0) : c;
}`;
/** The silk of a constructor: its nine field lines are the threads of one cloth. Seen from the front it is almost clear, along its edge it shines. */
const VEIL_VS = `#version 300 es
${COMET}
layout(location=0) in vec3 aFrom; layout(location=1) in vec3 aTo; layout(location=2) in vec3 aColor; layout(location=3) in vec2 aInfo;
uniform mat4 uView; uniform mat4 uProj; uniform float uMix, uClock, uNow, uFrom, uGrow, uLive, uFade, uPingA, uNear, uPlane, uPitchV, uReach, uGain, uBall; uniform vec3 uEye; uniform vec4 uPing, uTorch;
${GHOST}${SWIRL}
out vec3 vColor; out vec3 vAt; out float vTime;
void main() {
  float m = uMix * uMix * (3.0 - 2.0 * uMix);
  vec3 p = mix(aFrom, aTo, m); float mid = sin(3.14159 * m);
  if (mid > 0.001) p = swirl(p, mid);
  if (uPingA > 0.0) p = push(p);
  vec4 v = uView * vec4(p, 1.0); gl_Position = uProj * v;
  float z = max(0.05, -v.z);
  float on = uNow <= 1.0 && (aInfo.y > uNow || aInfo.y < uFrom) ? 0.0 : 1.0;
  if (uGrow < 1.2) on *= clamp((uGrow - 0.12 - aInfo.y) * 9.0, 0.0, 1.0);
  vec2 hand = (gl_Position.xy / max(gl_Position.w, 1e-3) - uTorch.xy) * vec2(uTorch.z, 1.0);
  vColor = ghost(aColor, aInfo.x) * min(aInfo.x, 1.4) * on * uFade * uGain * clamp(1.6 - z / uLens * 0.22, 0.3, 1.2) * smoothstep(0.1, 0.9, z) * (1.0 - 0.7 * uNear) * (1.0 - 0.6 * mid) * (1.0 + 1.6 * uTorch.w * exp(-dot(hand, hand) * 20.0));
  vAt = p; vTime = aInfo.y;
}`;
const VEIL_FS = `#version 300 es
precision highp float; in vec3 vColor; in vec3 vAt; in float vTime; out vec4 o; uniform vec3 uEye; uniform float uClock, uLive;
void main() {
  if (max(vColor.r, max(vColor.g, vColor.b)) < 0.0005) discard;
  vec3 n = cross(dFdx(vAt), dFdy(vAt)); float l = length(n); if (l < 1e-9) discard;
  float side = 1.0 - abs(dot(n / l, normalize(uEye - vAt)));
  // A slow sheen moves through the cloth in the direction of time.
  float sheen = 0.75 + 0.25 * sin(vTime * 58.0 - uClock * 0.5 * uLive + side * 5.0);
  vec3 shift = 0.86 + 0.14 * cos(vec3(0.0, 2.1, 4.2) + side * 7.0 + vTime * 9.0);
  o = vec4(vColor * shift * (0.035 + 0.55 * side * side * side * side) * sheen, 1.0);
}`;
const LINE_FS = `#version 300 es
precision highp float; in vec3 vColor; in vec2 vAcross; out vec4 o; uniform float uTube, uPitchV;
void main() {
  float x = abs(vAcross.x);
  float body = 1.0 - smoothstep(vAcross.y - 0.55, vAcross.y + 0.55, x);
  float round = max(0.0, 1.0 - x / (vAcross.y + 0.75 + uPitchV * 2.6));
  float strong = max(vColor.r, max(vColor.g, vColor.b));
  // Strong light turns white in the middle and keeps its colour around it.
  vec3 hot = mix(vColor, vec3(strong), 0.55 * uTube * smoothstep(0.16, 0.7, strong));
  o = vec4(hot * body + vColor * uTube * 0.2 * round * round * round, 1.0);
}`;
/** The Earth of the globe: the land as dots lit from one side, and the air at its edge. It is a place to stand on, not data. */
const LAND_VS = `#version 300 es
layout(location=0) in vec3 aAt; uniform mat4 uView, uProj; uniform vec3 uEye, uSun; uniform vec2 uMirror; uniform float uPitchV, uBall; out vec3 vColor;
void main() {
  vec3 p = aAt; float over = p.y - uMirror.x; if (uMirror.y > 0.0) p.y = uMirror.x - over;
  gl_Position = uProj * uView * vec4(p, 1.0);
  float facing = dot(aAt, normalize(uEye - aAt)); float day = dot(aAt, uSun);
  gl_PointSize = uPitchV * (1.3 + 1.1 * max(0.0, facing));
  vColor = mix(vec3(0.20, 0.15, 0.42), vec3(0.74, 0.70, 1.0), smoothstep(-0.25, 0.8, day)) * smoothstep(0.0, 0.3, facing) * (0.12 + 0.55 * smoothstep(-0.3, 0.9, day)) * uBall;
  if (uMirror.y > 0.0) vColor *= uMirror.y * exp(-max(0.0, over) * 1.15);
}`;
const LAND_FS = `#version 300 es
precision highp float; in vec3 vColor; out vec4 o;
void main() { o = vec4(vColor * (1.0 - smoothstep(0.55, 1.0, length(gl_PointCoord * 2.0 - 1.0))), 1.0); }`;
const AIR_FS = `#version 300 es
precision highp float; in vec2 uv; uniform vec3 uRight, uUp, uAhead, uEye, uSun; uniform float uBall; out vec4 o;
void main() {
  vec2 q = uv * 2.0 - 1.0;
  vec3 d = normalize(uAhead + uRight * q.x + uUp * q.y);
  float t = -dot(uEye, d); vec3 at = uEye + d * t; float b = length(at);
  float day = smoothstep(-0.55, 0.9, dot(normalize(at), uSun));
  vec3 air = mix(vec3(0.36, 0.20, 1.0), vec3(1.0, 0.42, 0.78), day * day);
  float out_ = exp(-(b - 1.0) * 13.0) * 0.5 + exp(-(b - 1.0) * 3.6) * 0.09;
  float in_ = pow(min(b, 1.0), 9.0) * 0.5 + 0.012;
  o = vec4(air * mix(in_, out_, smoothstep(0.994, 1.004, b)) * (0.05 + 0.95 * day) * uBall * step(0.0, t), 1.0);
}`;
const QUAD_VS = `#version 300 es
out vec2 uv; void main() { uv = vec2((gl_VertexID << 1) & 2, gl_VertexID & 2); gl_Position = vec4(uv * 2.0 - 1.0, 0.0, 1.0); }`;
/**
 * The picture exposes itself, as a camera does: the more of the window is bright, and the brighter it is, the less light is let in.
 * It is read from the picture that was made smaller for the glow, once a frame. A thin drawing is left as it is.
 */
const FINAL_VS = `#version 300 es
out vec2 uv; flat out float vOpen; uniform sampler2D uMean; uniform float uAuto;
void main() {
  uv = vec2((gl_VertexID << 1) & 2, gl_VertexID & 2); gl_Position = vec4(uv * 2.0 - 1.0, 0.0, 1.0);
  float s = 0.0, b = 0.0;
  for (int i = 0; i < 12; i++) for (int j = 0; j < 9; j++) { vec3 t = textureLod(uMean, (vec2(float(i), float(j)) + 0.5) / vec2(12.0, 9.0), 0.0).rgb; float l = min(6.0, max(t.r, max(t.g, t.b))); s += l; b += l * l; }
  float peak = b / max(s, 1e-3);
  vOpen = 1.0 / (1.0 + uAuto * (1.6 * s / 108.0 + 0.55 * max(0.0, peak - 0.35)));
}`;
/** The light is spread in steps: each picture half as large as the last, then back up, so that a glow is tight and wide at once. */
const DOWN_FS = `#version 300 es
precision highp float; in vec2 uv; uniform sampler2D uTex; uniform vec2 uStep; uniform float uFirst; out vec4 o;
void main() {
  vec3 c = texture(uTex, uv).rgb * 4.0;
  c += texture(uTex, uv + uStep * vec2(-1.0, -1.0)).rgb + texture(uTex, uv + uStep * vec2(1.0, -1.0)).rgb + texture(uTex, uv + uStep * vec2(-1.0, 1.0)).rgb + texture(uTex, uv + uStep).rgb;
  c *= 0.125;
  // Dim light is seen, but it does not shine.
  if (uFirst > 0.5) c *= smoothstep(0.02, 0.5, max(c.r, max(c.g, c.b)));
  o = vec4(c, 1.0);
}`;
const UP_FS = `#version 300 es
precision highp float; in vec2 uv; uniform sampler2D uTex, uWide; uniform vec2 uStep; uniform float uShare; out vec4 o;
void main() {
  vec3 c = texture(uWide, uv + vec2(-uStep.x, 0.0) * 2.0).rgb + texture(uWide, uv + vec2(uStep.x, 0.0) * 2.0).rgb + texture(uWide, uv + vec2(0.0, uStep.y) * 2.0).rgb + texture(uWide, uv - vec2(0.0, uStep.y) * 2.0).rgb;
  c += 2.0 * (texture(uWide, uv + vec2(-uStep.x, uStep.y)).rgb + texture(uWide, uv + uStep).rgb + texture(uWide, uv + vec2(uStep.x, -uStep.y)).rgb + texture(uWide, uv - uStep).rgb);
  o = vec4(mix(texture(uTex, uv).rgb, c / 12.0, uShare), 1.0);
}`;
/** Smoke in the room: it has no light of its own, only what the points throw on it. It hangs still while the camera goes round. */
const HAZE_FS = `#version 300 es
precision highp float; in vec2 uv; uniform sampler2D uTex; uniform vec3 uRight, uUp, uAhead; uniform vec2 uStep; uniform float uClock; out vec4 o;
float hash(vec3 p) { p = fract(p * 0.3183099 + 0.1); p *= 17.0; return fract(p.x * p.y * p.z * (p.x + p.y + p.z)); }
float noise(vec3 x) {
  vec3 i = floor(x), f = fract(x); f = f * f * (3.0 - 2.0 * f);
  return mix(mix(mix(hash(i), hash(i + vec3(1,0,0)), f.x), mix(hash(i + vec3(0,1,0)), hash(i + vec3(1,1,0)), f.x), f.y), mix(mix(hash(i + vec3(0,0,1)), hash(i + vec3(1,0,1)), f.x), mix(hash(i + vec3(0,1,1)), hash(i + vec3(1,1,1)), f.x), f.y), f.z);
}
float fbm(vec3 p) { float a = 0.5, s = 0.0; for (int i = 0; i < 5; i++) { s += a * noise(p); p = p * 2.03 + 7.1; a *= 0.5; } return s; }
void main() {
  vec2 q = uv * 2.0 - 1.0;
  vec3 d = normalize(uAhead + uRight * q.x + uUp * q.y);
  vec3 drift = vec3(0.0, -uClock * 0.012, uClock * 0.008);
  float a = fbm(d * 2.6 + drift);
  float n = fbm(d * 3.4 + a * 1.9 + drift * 1.7);
  float smoke = smoothstep(0.34, 0.82, n);
  // The light reaches the smoke from the side of the points: looked up a little nearer to the middle of them.
  vec2 bend = (vec2(a, n) - 0.5) * 0.10;
  vec3 light = texture(uTex, uv + bend).rgb * 0.5 + texture(uTex, uv + bend + uStep * vec2(2.5, 1.0)).rgb * 0.25 + texture(uTex, uv + bend - uStep * vec2(2.5, 1.0)).rgb * 0.25;
  o = vec4(light * (0.10 + 1.5 * smoke), 1.0);
}`;
const STREAK_FS = `#version 300 es
precision highp float; in vec2 uv; uniform sampler2D uTex; uniform vec2 uStep; uniform float uFirst; out vec4 o;
void main() {
  vec3 c = vec3(0.0); float w = 0.0;
  for (int i = -7; i <= 7; i++) { float k = exp(-float(i * i) * 0.045); vec3 t = texture(uTex, uv + uStep * float(i)).rgb; if (uFirst > 0.5) t *= smoothstep(0.75, 2.2, max(t.r, max(t.g, t.b))); c += t * k; w += k; }
  o = vec4(c / w, 1.0);
}`;
/** Beams: the light of the shape goes on outwards from its middle, as it does where the air is not quite clear. */
const BEAM_FS = `#version 300 es
precision highp float; in vec2 uv; uniform sampler2D uTex; uniform vec2 uFrom; uniform float uSize; out vec4 o;
void main() {
  // Every pixel begins at a step of its own, so that the few steps leave no rings.
  float at = fract(52.9829189 * fract(dot(gl_FragCoord.xy, vec2(0.06711056, 0.00583715))));
  vec2 step_ = (uFrom - uv) * uSize / 22.0; vec2 p = uv + step_ * at; vec3 c = vec3(0.0); float k = 1.0, all = 0.0;
  for (int i = 0; i < 22; i++) { vec3 t = texture(uTex, p).rgb; c += t * smoothstep(0.12, 0.9, max(t.r, max(t.g, t.b))) * k; all += k; k *= 0.925; p += step_; }
  o = vec4(c / all, 1.0);
}`;
/** Long exposure: light that has moved on stays for a moment where it was. What stands still leaves nothing. */
const TRAIL_FS = `#version 300 es
precision highp float; in vec2 uv; uniform sampler2D uTex, uWas; uniform float uStay; out vec4 o;
void main() { o = vec4(max(texture(uTex, uv).rgb, texture(uWas, uv).rgb * uStay - 0.002), 1.0); }`;
const FINAL_FS = `#version 300 es
precision highp float; in vec2 uv; flat in float vOpen; uniform sampler2D uTex, uGlow, uHaze, uFloor, uStreak, uBeam, uTrail, uNowSoft; uniform vec3 uBg; uniform float uCalm, uRays, uLong, uBloom, uPaper, uScan, uPitch, uFx, uClock, uExpo, uMist, uKeep; uniform vec3 uLow, uHigh, uRoom; uniform vec4 uRoomAt; out vec4 o;
float grain(vec2 p) { return fract(52.9829189 * fract(dot(p, vec2(0.06711056, 0.00583715)))); }
void main() {
  vec2 q = uv - 0.5; float edge = dot(q, q);
  vec3 c = texture(uTex, uv).rgb;
  if (uPaper > 0.5) { // light look: the same light, taken away from white paper
    c = (c + texture(uGlow, uv).rgb * 1.1 * uBloom) * uExpo;
    float line = step(0.5, fract(gl_FragCoord.y / (3.0 * uPitch)));
    float l = max(c.r, max(c.g, c.b)); vec3 hue = c / max(l, 0.001);
    vec2 wall = (uv - uRoomAt.xy) * uRoomAt.zw;
    vec3 paper = uBg - (vec3(max(uRoom.r, max(uRoom.g, uRoom.b))) - uRoom) * 0.7 * uKeep * exp(-dot(wall, wall) * 1.2);
    vec3 ink = paper * exp(-(vec3(1.12) - hue * 0.55) * l * 1.5); float lum = dot(ink, vec3(0.30, 0.55, 0.15));
    ink = mix(vec3(lum), ink, uKeep) * mix(vec3(1.0), uHigh / max(uHigh.r, max(uHigh.g, uHigh.b)), 0.4) + (uLow - 1.0) * 0.1 * (1.0 - lum);
    o = vec4(ink * (1.0 - 0.07 * uScan * line) + (grain(gl_FragCoord.xy) - 0.5) / 255.0, 1.0); return;
  }
  // Glass at the edge of a lens bends red and blue apart, by a pixel or two.
  if (uFx > 0.5) { vec2 off = q * edge * 0.0065; c.r = texture(uTex, uv - off).r; c.b = texture(uTex, uv + off).b; }
  c += texture(uGlow, uv).rgb * mix(1.55, 0.85, uCalm) * uBloom;
  if (uFx > 0.5) {
    vec3 haze = texture(uHaze, uv).rgb;
    vec2 ripple = vec2(sin(uv.y * 190.0 + uClock * 0.7), cos(uv.y * 120.0 + uv.x * 16.0 - uClock * 0.5)) * vec2(0.0013, 0.0008);
    c += texture(uFloor, uv + ripple).rgb;
    c += haze * uMist * uBloom;
    c += texture(uStreak, uv).rgb * vec3(0.9, 0.55, 1.0) * mix(0.30, 0.10, uCalm) * uBloom * uRays;
    c += texture(uBeam, uv).rgb * mix(0.7, 0.35, uCalm) * uBloom * uRays;
    c += max(vec3(0.0), texture(uTrail, uv).rgb - texture(uNowSoft, uv).rgb) * uLong;
  }
  c *= 1.35 * uExpo * vOpen;
  vec3 lit = 1.0 - exp(-c);
  // Calm: a bright place stays in its colour and stops short of white, instead of burning out channel by channel.
  if (uCalm > 0.0) { float top = max(c.r, max(c.g, c.b)); vec3 hue = c / max(top, 1e-4) * (1.0 - exp(-top)); lit = mix(lit, hue * (1.0 - 0.22 * smoothstep(0.6, 1.0, 1.0 - exp(-top))), 0.72 * uCalm); }
  // The colours of a film: the dark parts and the bright ones each take a tint, and as much of the own colour stays as the light allows.
  float lum = dot(lit, vec3(0.30, 0.55, 0.15));
  lit = clamp(mix(vec3(lum), lit, uKeep) * mix(uLow, uHigh, smoothstep(0.03, 0.75, lum)), 0.0, 1.0);
  float vig = 1.0 - edge * 0.75;
  // The wall of the room behind the shape, lit in the colour of whoever the scene is about. It is out of focus and says nothing.
  vec2 wall = (uv - uRoomAt.xy) * uRoomAt.zw; float far = dot(wall, wall);
  vec3 back = uRoom * (0.75 * exp(-far * 2.1) + 0.45 * exp(-far * 0.55)) * (1.0 - 0.5 * edge);
  back = mix(vec3(dot(back, vec3(0.30, 0.55, 0.15))), back, mix(uKeep, 1.0, 0.15)) * mix(uLow, vec3(1.0), 0.35);
  if (uFx > 0.5) back *= 0.72 + 1.1 * min(0.6, dot(texture(uHaze, uv).rgb, vec3(1.4)));
  float line = step(0.5, fract(gl_FragCoord.y / (3.0 * uPitch)));
  o = vec4((uBg * vig + back * (1.0 - lit) + lit * (1.0 - uBg) * mix(1.0, vig, 0.35)) * (1.0 - 0.45 * uScan * line) + (grain(gl_FragCoord.xy + fract(uClock) * 61.0) - 0.5) * 2.2 / 255.0, 1.0);
}`;

/** The land of the Earth as dots on a ball around the middle. */
const landAt = () => landDots().flatMap(([lon, lat]) => {
  const [a, b] = [(lon * Math.PI) / 180, (lat * Math.PI) / 180];
  return [Math.cos(b) * Math.sin(a), Math.sin(b), Math.cos(b) * Math.cos(a)];
});

type Mat = Float32Array;
const mul = (a: Mat, b: Mat): Mat => {
  const o = new Float32Array(16);
  for (let c = 0; c < 4; c++) for (let r = 0; r < 4; r++) o[c * 4 + r] = a[r] * b[c * 4] + a[4 + r] * b[c * 4 + 1] + a[8 + r] * b[c * 4 + 2] + a[12 + r] * b[c * 4 + 3];
  return o;
};

export type Camera = { yaw: number; pitch: number; dist: number; target: [number, number, number] };
/** How large something of this width is drawn at the home distance of a shape, as a share of the height of a wide window. */
export const drawnWidth = (id: FormationId, width: number) => (width / HOME[id].dist / Math.tan(FOV / 2)) * 0.5;
export const HOME: Record<FormationId, Camera> = {
  reactor: { yaw: 0.5, pitch: -0.36, dist: 4.9, target: [0, 0, 0] },
  vortex: { yaw: 0.4, pitch: -0.2, dist: 5.4, target: [0, 0, 0] },
  cortex: { yaw: 0.2, pitch: 0.18, dist: 4.1, target: [0, 0, 0] },
  helix: { yaw: 0.6, pitch: -0.14, dist: 5.4, target: [0, 0, 0] },
  globe: { yaw: 0.25, pitch: -0.5, dist: 5, target: [0, 0, 0] },
  wall: { yaw: 0, pitch: 0, dist: 5.2, target: [-0.06, 0, 0] },
  city: { yaw: 0.6, pitch: -0.42, dist: 5.3, target: [0, -0.2, 0] },
  dial: { yaw: 0, pitch: -1.2, dist: 6.2, target: [0, 0, 0] },
  ridge: { yaw: 0.36, pitch: -0.52, dist: 5.4, target: [0.12, -0.2, 0.16] },
  space: { yaw: 0.62, pitch: -0.28, dist: 5.8, target: [0, -0.05, 0] },
  collider: { yaw: 0.72, pitch: -0.24, dist: 6.2, target: [0, 0, 0] },
  crown: { yaw: 0.5, pitch: -0.3, dist: 5.2, target: [0, -0.05, 0] },
  tree: { yaw: 0.35, pitch: -0.14, dist: 5, target: [0, -0.1, 0] },
  orbits: { yaw: 0.4, pitch: -0.7, dist: 5.1, target: [0, 0, 0] },
  hourglass: { yaw: 0.3, pitch: -0.2, dist: 5, target: [0, 0, 0] },
  tracks: { yaw: 0.2, pitch: -0.92, dist: 5.4, target: [0, 0, 0.08] },
  galaxy: { yaw: 0.4, pitch: -0.56, dist: 5, target: [0, 0, 0] },
  tunnel: { yaw: 0.2, pitch: -0.1, dist: 4.5, target: [0, 0, 0] },
  bloom: { yaw: 0.3, pitch: -0.72, dist: 3.9, target: [0, -0.3, 0] },
  aurora: { yaw: 0.34, pitch: -0.16, dist: 5.2, target: [0, 0, 0] },
  nova: { yaw: 0.5, pitch: -0.24, dist: 5.4, target: [0, 0, 0] },
  knot: { yaw: 0.4, pitch: -0.62, dist: 5.6, target: [0, 0, 0] },
  fountain: { yaw: 0.4, pitch: -0.4, dist: 5.9, target: [0, -0.1, 0] },
  pyramid: { yaw: 0.62, pitch: -0.34, dist: 5.3, target: [0, 0.05, 0] },
  ladder: { yaw: 0.26, pitch: -0.12, dist: 5.4, target: [0, -0.02, 0] },
  web: { yaw: 0.4, pitch: -0.62, dist: 5.6, target: [0, 0, 0] },
  sun: { yaw: 0, pitch: -1.02, dist: 5.4, target: [0, 0, 0] },
  funnel: { yaw: 0.5, pitch: -0.3, dist: 5.6, target: [0, 0, 0] },
  balance: { yaw: 0.2, pitch: -0.1, dist: 5.6, target: [0, 0, 0] },
  lattice: { yaw: 0.42, pitch: -0.42, dist: 5.6, target: [0, -0.05, 0] },
  pulse: { yaw: 0.34, pitch: -0.24, dist: 5.2, target: [0, 0, 0] },
  shell: { yaw: 0.3, pitch: -0.1, dist: 5.9, target: [0.12, 0.2, 0] },
  wings: { yaw: 0.16, pitch: -0.06, dist: 5.5, target: [0, 0.2, 0] },
  colosseum: { yaw: 0.5, pitch: -0.52, dist: 5.6, target: [0, -0.1, 0] },
  eight: { yaw: 0.3, pitch: -0.62, dist: 5.6, target: [0, 0, 0] },
  medusa: { yaw: 0.4, pitch: -0.1, dist: 5.5, target: [0, 0, 0] },
  rosette: { yaw: 0, pitch: -1.04, dist: 5.6, target: [0, 0, 0] },
  hive: { yaw: 0.4, pitch: -0.66, dist: 5.9, target: [0, 0, 0] },
  cascade: { yaw: 0.26, pitch: -0.1, dist: 5.4, target: [0, 0, 0] },
  abacus: { yaw: 0.62, pitch: -0.5, dist: 5.6, target: [0, -0.2, 0] },
  sheets: { yaw: 0.62, pitch: -0.2, dist: 6.4, target: [0.25, 0, 0] },
  comets: { yaw: 0.2, pitch: -0.86, dist: 6.2, target: [0, 0, 0] },
  river: { yaw: 0.2, pitch: -0.08, dist: 5.4, target: [0, 0, 0] },
  ropes: { yaw: 0.16, pitch: -0.12, dist: 5.2, target: [0, 0, 0] },
  arch: { yaw: 0.24, pitch: -0.14, dist: 5.6, target: [0, 0, 0] },
  fan: { yaw: 0.24, pitch: -0.12, dist: 5.5, target: [0, 0, 0] },
  harp: { yaw: 0.2, pitch: -0.12, dist: 5.2, target: [0, 0.05, 0] },
  tide: { yaw: 0.4, pitch: -0.26, dist: 5.6, target: [0, 0, 0] },
  atom: { yaw: 0.3, pitch: -0.1, dist: 6.1, target: [0, 0, 0] },
  archive: { yaw: 0, pitch: 0.2, dist: 4.2, target: [0, 0, 0] },
};
/** Shapes that are read from one side: they are turned to it and do not turn on their own. */
export const FRONT: ReadonlySet<FormationId> = new Set(["wall", "dial", "ridge", "tunnel", "aurora", "ladder", "sun", "balance", "lattice", "pulse", "shell", "wings", "rosette", "cascade", "abacus", "sheets", "river", "ropes", "arch", "fan", "harp", "tide"]);
/** Light of points and lines, so that a thin drawing is as bright to the eye as a dense one. */
const GAIN: Partial<Record<FormationId, [points: number, lines: number]>> = { globe: [1.25, 0.2], vortex: [1.5, 1.4], wall: [3.3, 2.8], dial: [3.4, 3], ridge: [2.6, 2.2], space: [3.6, 2.6], city: [1.25, 1], cortex: [1.3, 0.8], helix: [2, 2.2], crown: [1.25, 1.3], orbits: [2.3, 2], hourglass: [1.1, 0.4], tracks: [2.2, 3.4], galaxy: [1.7, 1.1], tunnel: [1.6, 1.2], bloom: [1.6, 1], aurora: [1.5, 0.15], nova: [1.3, 0.15], knot: [1.2, 0.75], fountain: [1.4, 0.26], pyramid: [2.3, 1], ladder: [1.6, 1.3], web: [2.2, 0.6], sun: [1.5, 0.2], funnel: [2.6, 1.1], shell: [1.4, 1], wings: [1.9, 0.6], colosseum: [3.2, 0.35], eight: [2.4, 1.2], medusa: [1.9, 1], rosette: [2.6, 0.4], hive: [2, 1.5], cascade: [1.7, 1.2], abacus: [2.4, 1], sheets: [2.2, 0.8], comets: [2.6, 0.8], river: [1.8, 0.8], ropes: [2, 1.4], arch: [2.2, 1], fan: [1.8, 1.3], harp: [2.4, 1], tide: [2, 1], atom: [2.4, 0.8], balance: [2.9, 0.8], lattice: [1.4, 0.16], pulse: [1.8, 0.8], archive: [2.4, 1], tree: [2, 1.8], collider: [1.9, 1.05] };
const ONE: [number, number] = [1, 1];
/** Shapes that are read like a table: a lens that blurs would take away what they say. */
const FLAT: ReadonlySet<FormationId> = new Set(["wall", "dial", "ridge", "space", "tracks", "archive", "ladder", "sun", "balance", "lattice", "rosette", "cascade", "abacus", "sheets", "river", "ropes", "fan", "tide"]);
/** Shapes that stand on something, so that it can mirror them. The others hang in the room or are looked at from above. */
const STANDS: ReadonlySet<FormationId> = new Set(["reactor", "vortex", "helix", "globe", "wall", "city", "ridge", "space", "collider", "crown", "hourglass", "bloom", "aurora", "fountain", "pyramid", "ladder", "lattice", "colosseum", "hive", "cascade", "shell", "abacus", "sheets", "arch", "fan", "harp"]);
/** Shapes that are much wider than high: how far they are turned onto their side on a phone, and how much larger they fit then. Those that are read from left to right stay level and get smaller, so that both ends are seen. */
const ROLL: Partial<Record<FormationId, [angle: number, larger: number]>> = { reactor: [1.36, 1.32], galaxy: [1.3, 1.24], knot: [1.2, 1.2], collider: [1.36, 1.24], orbits: [1.36, 1.16], ladder: [0, 0.72], cascade: [0, 0.74], abacus: [0, 0.8], sheets: [0, 0.74], river: [0, 0.74], ropes: [0, 0.74], arch: [0, 0.8], fan: [0, 0.74], harp: [0, 0.8], tide: [0, 0.76], wings: [0, 0.76], eight: [1.3, 1.16], tracks: [0, 0.8], lattice: [0, 0.8], pulse: [0, 0.76], aurora: [0, 0.74], ridge: [0, 0.82], balance: [0, 0.82] };
/** The floor of a shape: just below all but its last few points. */
function floorOf(p: Float32Array, count: number): number {
  const y = Float32Array.from({ length: count }, (_, i) => p[i * 3 + 1]).sort();
  return (y[Math.floor(count * 0.006)] ?? -1) - 0.03;
}
/** The place of the archive in FAMILY_ORDER; written out, so that the drawing does not load the placing of all shapes. */
const ARCHIVE = 4;
const FOV = 0.72;
/** A computer with a mouse: the picture is finer than the screen where the device can do it, and it is kept at sixty pictures a second. */
const FINE = typeof matchMedia === "function" && matchMedia("(pointer: fine)").matches;
/** More points than this in one picture cannot be told apart, not even on a 4K screen. */
const MOST = FINE ? 7_000_000 : 4_000_000;
/** How strong the lines are drawn where they would cover the points. */
const FADE: Partial<Record<FormationId, number>> = { archive: 0, cortex: 0.4, space: 0.75, ridge: 1.7 };
/** How many times closer than usual the camera may come: further in there is nothing left between the points. */
const CLOSEST = 10;
/** Growth is over once the last point has landed. */
const GROWN = 1.2;
/** What the user sets by hand; 1 is the usual strength. */
export type Tuning = { glow: number; size: number; lines: number; turn: number; /** Lines of a screen over the picture; none at 0. */ scan: number };

/** Light adds up, so a hundred points on one spot would be a white blot. Each keeps the share that leaves the spot bright and its points visible. */
function crowd(p: Float32Array, count: number): Float32Array {
  const CELL = 0.07;
  const ENOUGH = 5;
  const at = (i: number) => (Math.round(p[i * 3] / CELL) + 512) * 1048576 + (Math.round(p[i * 3 + 1] / CELL) + 512) * 1024 + Math.round(p[i * 3 + 2] / CELL) + 512;
  const n = new Map<number, number>();
  for (let i = 0; i < count; i++) n.set(at(i), (n.get(at(i)) ?? 0) + 1);
  return Float32Array.from({ length: count }, (_, i) => Math.max(0.12, Math.min(1, (ENOUGH / n.get(at(i))!) ** 0.7)));
}

/** How much of the silk between the lines of a constructor is seen in a shape. Where the lines are bars or towers it would fill them in. */
const VEIL: Partial<Record<FormationId, number>> = { reactor: 1.5, collider: 0.7, crown: 1, tree: 1, orbits: 1, galaxy: 1.3, tunnel: 0.5, aurora: 0.5, nova: 0.3, knot: 0.9, vortex: 1, helix: 1, shell: 1.1, wings: 1.1, medusa: 1.2, eight: 0.6, river: 1.1, atom: 0.5 };
/** Triangles between neighbouring lines of the same constructor. A line begins where the time jumps back; two of the same length that follow one another are neighbours. */
export function weave(t: Pick<Layout["threads"], "count" | "driver" | "team" | "time">): Uint32Array {
  const lines: { from: number; pieces: number; team: number }[] = [];
  for (let i = 0; i + 1 < t.count; i += 2) {
    if (t.driver[i] >= 0) continue;
    const last = lines.at(-1);
    if (last && last.from + last.pieces * 2 === i && last.team === t.team[i] && t.time[i] >= t.time[i - 1] - 1e-6) last.pieces++;
    else lines.push({ from: i, pieces: 1, team: t.team[i] });
  }
  const out: number[] = [];
  for (const [k, a] of lines.entries()) {
    const b = lines[k + 1];
    if (!b || b.team !== a.team || b.pieces !== a.pieces || b.from !== a.from + a.pieces * 2 || Math.abs(t.time[a.from] - t.time[b.from]) > 1e-6) continue;
    // Four pieces of a line are one of the cloth, as for a line seen from further away.
    for (let p = 0; p + 3 < a.pieces; p += 4) {
      const [a0, a1, b0, b1] = [a.from + p * 2, a.from + p * 2 + 7, b.from + p * 2, b.from + p * 2 + 7];
      out.push(a0, b0, a1, a1, b0, b1);
    }
  }
  return Uint32Array.from(out);
}

export type Renderer = ReturnType<typeof createRenderer>;

/** Null when the browser has no WebGL 2; the panels then work without the picture. */
export function createRenderer(canvas: HTMLCanvasElement, layout: Layout, start: FormationId, theme: CoreTheme, hooks: { frame: () => void; quality?: (q: Quality) => void; /** The camera flies in. Without it only the light comes up. */ fly?: boolean; /** The graphics card could not build what draws the Core. */ broken?: () => void }) {
  const gl = canvas.getContext("webgl2", { antialias: false, alpha: false, powerPreference: "high-performance" });
  if (!gl) return null;
  /** What is only glow needs half of the memory. */
  const small = !!gl.getExtension("EXT_color_buffer_float");
  const floats = small || !!gl.getExtension("EXT_color_buffer_half_float");
  // Everything that is to be compiled is handed over at once and nobody asks how far it is: a browser then compiles side by side, away from the page.
  const beside = gl.getExtension("KHR_parallel_shader_compile");
  const built: WebGLProgram[] = [];
  const program = (vs: string, fs: string) => {
    const p = gl.createProgram()!;
    for (const [type, src] of [[gl.VERTEX_SHADER, vs], [gl.FRAGMENT_SHADER, fs]] as const) {
      const s = gl.createShader(type)!;
      gl.shaderSource(s, src);
      gl.compileShader(s);
      gl.attachShader(p, s);
      gl.deleteShader(s);
    }
    gl.linkProgram(p);
    built.push(p);
    const at = new Map<string, WebGLUniformLocation | null>();
    return { p, u: (n: string) => at.get(n) ?? (at.set(n, gl.getUniformLocation(p, n)), at.get(n)!) };
  };
  const points = program(POINT_VS, POINT_FS);
  const lines = program(LINE_VS, LINE_FS);
  const veil = program(VEIL_VS, VEIL_FS);
  const down = program(QUAD_VS, DOWN_FS);
  const up = program(QUAD_VS, UP_FS);
  const haze = program(QUAD_VS, HAZE_FS);
  const streak = program(QUAD_VS, STREAK_FS);
  const ground = program(LAND_VS, LAND_FS);
  const air = program(QUAD_VS, AIR_FS);
  const beam = program(QUAD_VS, BEAM_FS);
  const trail = program(QUAD_VS, TRAIL_FS);
  const final = program(FINAL_VS, FINAL_FS);
  const sound = () => gl.isContextLost() || built.every((p) => {
    if (gl.getProgramParameter(p, gl.LINK_STATUS)) return true;
    if (process.env.NODE_ENV !== "production") console.error(gl.getProgramInfoLog(p), ...(gl.getAttachedShaders(p) ?? []).map((s) => gl.getShaderInfoLog(s)));
    return false;
  });
  let compiled = !beside;
  if (compiled && !sound()) throw new Error("shader");

  const { count, threads } = layout;
  const cluster = new Float32Array(count * 3);
  for (let i = 0; i < count * 3; i++) cluster[i] = Math.sin(i * 12.9898) * 0.04;
  let origin: Float32Array = cluster;
  let to = layout.positions[start];
  let mix = 0;
  const colors = new Float32Array(count * 3).fill(1);
  const info = new Float32Array(count * 4);
  /** What each point is told to be, and what it is drawn as while something near is in focus. */
  const told = new Float32Array(count).fill(1);
  const goal = new Float32Array(count).fill(1);
  let lean: { points: Float32Array; threads: Float32Array } | null = null;
  const lineColors = new Float32Array(threads.count * 3).fill(1);
  const lineInfo = new Float32Array(threads.count * 2);
  const lineTold = new Float32Array(threads.count).fill(1);
  const lineGoal = new Float32Array(threads.count).fill(1);
  const aimLight = () => {
    for (let i = 0; i < count; i++) goal[i] = lean ? told[i] * lean.points[i] : told[i];
    for (let i = 0; i < threads.count; i++) lineGoal[i] = lean ? lineTold[i] * lean.threads[i] : lineTold[i];
  };
  for (let i = 0; i < count; i++) {
    info[i * 4 + 2] = layout.time[i];
    info[i * 4 + 3] = (Math.sin(i * 78.233) * 43758.5453) % 1;
    if (info[i * 4 + 3] < 0) info[i * 4 + 3] += 1;
  }
  for (let i = 0; i < threads.count; i++) lineInfo.set([1, threads.time[i]], i * 2);

  const buffer = (data: Float32Array, usage: number = gl.DYNAMIC_DRAW) => {
    const b = gl.createBuffer()!;
    gl.bindBuffer(gl.ARRAY_BUFFER, b);
    gl.bufferData(gl.ARRAY_BUFFER, data, usage);
    return b;
  };
  const write = (b: WebGLBuffer, data: Float32Array) => {
    gl.bindBuffer(gl.ARRAY_BUFFER, b);
    gl.bufferSubData(gl.ARRAY_BUFFER, 0, data);
  };
  const vao = (parts: [WebGLBuffer, number][]) => {
    const v = gl.createVertexArray()!;
    gl.bindVertexArray(v);
    parts.forEach(([b, size], i) => {
      gl.bindBuffer(gl.ARRAY_BUFFER, b);
      gl.enableVertexAttribArray(i);
      gl.vertexAttribPointer(i, size, gl.FLOAT, false, 0, 0);
    });
    return v;
  };
  const crowds = new Map<FormationId, Float32Array>();
  const crowdOf = (id: FormationId) => crowds.get(id) ?? (crowds.set(id, crowd(layout.positions[id], count)), crowds.get(id)!);
  const share = new Float32Array(count * 3);
  crowdOf(start).forEach((v, i) => share.set([v, v, layout.heat[i]], i * 3));
  const b = { from: buffer(origin), to: buffer(to), color: buffer(colors), info: buffer(info), share: buffer(share) };
  const zero = new Float32Array(threads.count * 3);
  let lineFrom: Float32Array = zero;
  let lineTo = threads.positions[start];
  const lb = { from: buffer(lineFrom), to: buffer(lineTo), color: buffer(lineColors), info: buffer(lineInfo) };
  const pointVao = vao([[b.from, 3], [b.to, 3], [b.color, 3], [b.info, 4], [b.share, 3]]);
  /** Two neighbouring ends of the same buffer are one ribbon; from further away two or four pieces that follow one another are one. */
  const lineVaos = new Map(([1, 2, 4] as const).map((every) => {
    const lineVao = gl.createVertexArray()!;
    gl.bindVertexArray(lineVao);
    ([[lb.from, 3], [lb.to, 3], [lb.color, 3], [lb.info, 2]] as const).forEach(([data, size], i) => {
      gl.bindBuffer(gl.ARRAY_BUFFER, data);
      for (const end of [0, 1]) {
        const at = i * 2 + end;
        gl.enableVertexAttribArray(at);
        gl.vertexAttribPointer(at, size, gl.FLOAT, false, size * 8 * every, end * size * 4 * (every * 2 - 1));
        gl.vertexAttribDivisor(at, 1);
      }
    });
    return [every, lineVao] as const;
  }));
  const veilVao = vao([[lb.from, 3], [lb.to, 3], [lb.color, 3], [lb.info, 2]]);
  const cloth = weave(threads);
  gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, gl.createBuffer());
  gl.bufferData(gl.ELEMENT_ARRAY_BUFFER, cloth, gl.STATIC_DRAW);
  const quadVao = gl.createVertexArray()!;

  /** The long exposure holds a frame of this size. */
  let exposed = false, pooled = false, odd = false;
  /** Seconds the last frame took. */
  let passed = 0.016;
  type Target = { tex: WebGLTexture; fb: WebGLFramebuffer; w: number; h: number };
  let targets: Target[] = [];
  const target = (w: number, h: number, kind: "light" | "glow" = "light"): Target => {
    const tex = gl.createTexture()!;
    gl.bindTexture(gl.TEXTURE_2D, tex);
    const [inside, parts, type] = !floats ? [gl.RGBA8, gl.RGBA, gl.UNSIGNED_BYTE] : kind === "glow" && small ? [gl.R11F_G11F_B10F, gl.RGB, gl.HALF_FLOAT] : [gl.RGBA16F, gl.RGBA, gl.HALF_FLOAT];
    gl.texImage2D(gl.TEXTURE_2D, 0, inside, w, h, 0, parts, type, null);
    for (const [k, v] of [[gl.TEXTURE_MIN_FILTER, gl.LINEAR], [gl.TEXTURE_MAG_FILTER, gl.LINEAR], [gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE], [gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE]]) gl.texParameteri(gl.TEXTURE_2D, k, v);
    const fb = gl.createFramebuffer()!;
    gl.bindFramebuffer(gl.FRAMEBUFFER, fb);
    gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, tex, 0);
    return { tex, fb, w, h };
  };

  const drop = () => {
    for (const t of targets) {
      gl.deleteTexture(t.tex);
      gl.deleteFramebuffer(t.fb);
    }
    targets = [];
  };

  let width = 1;
  let height = 1;
  const sharpest = Math.min(2, Math.max(FINE ? 1.5 : 1, window.devicePixelRatio || 1));
  /**
   * From the best picture to the cheapest: pixels beyond one per point of the window go first, then smoke and floor, then sharpness,
   * then the glow. `every`: how many pieces of a line are drawn as one; `every` is 1, 2 or 4, as each line is cut into fours.
   */
  const LEVELS: { scale: number; bloom: boolean; fx: boolean; every: 1 | 2 | 4 }[] = [
    { scale: sharpest, bloom: true, fx: true, every: 1 },
    ...(sharpest > 1 ? ([{ scale: Math.max(1, sharpest * 0.7), bloom: true, fx: true, every: 1 }, { scale: 1, bloom: true, fx: true, every: 2 }] as const) : []),
    { scale: Math.min(1, sharpest), bloom: true, fx: false, every: 2 },
    { scale: Math.min(1, sharpest) * 0.75, bloom: true, fx: false, every: 4 },
    { scale: Math.min(1, sharpest) * 0.6, bloom: false, fx: false, every: 4 },
  ];
  let level = Math.min(LEVELS.length - 1, lastLevel());
  let { scale, bloom, fx } = LEVELS[level];
  /** While the Core sits for a picture it has the size of the picture, not of the window. It keeps its light then, and gives up sharpness alone. */
  let posed: { width: number; height: number; sharp: number } | null = null;
  let full = scale;
  const takeLevel = (l: number) => {
    ({ scale, bloom, fx } = LEVELS[l]);
    if (posed) [scale, bloom, fx] = [posed.sharp * (LEVELS[l].scale / LEVELS[0].scale), true, true];
    full = scale;
  };
  const setLevel = (to: number) => {
    level = Math.min(LEVELS.length - 1, Math.max(0, to));
    takeLevel(level);
    fit();
  };
  /** Makes the canvas and everything that is drawn into as large as the window asks for. */
  const fit = () => {
    const r = posed ?? canvas.getBoundingClientRect();
    width = Math.max(1, r.width);
    height = Math.max(1, r.height);
    scale = posed ? full : Math.min(full, Math.sqrt(MOST / (width * height)));
    const w = Math.max(2, Math.round(width * scale));
    const h = Math.max(2, Math.round(height * scale));
    canvas.width = w;
    canvas.height = h;
    drop();
    const part = (n: number) => target(Math.max(2, Math.round(w / n)), Math.max(2, Math.round(h / n)), "glow");
    // The scene; five steps down; four back up; smoke, floor (twice, for its blur), streaks, beams and the long exposure (the last two frames of it).
    targets = [target(w, h), ...[2, 4, 8, 16, 32].map(part), ...[16, 8, 4, 2].map(part), part(8), part(2), part(2), part(8), part(8), part(4), part(4), part(4)];
    exposed = pooled = false;
  };

  // --- camera -----------------------------------------------------------------------------------------------
  const cam: Camera = { ...HOME[start], target: [0, 0, 0] };
  const want: Camera = { ...HOME[start], target: [0, 0, 0] };
  if (hooks.fly) Object.assign(cam, { yaw: cam.yaw - 1.15, pitch: cam.pitch * 0.35, dist: cam.dist * 1.55 });
  /** Share of the width and height that panels leave free, so the Core sits in the middle of it. */
  let shift: [number, number] = [0, 0];
  let room = 1;
  const stand = { x: 0, y: 0, room: 1 };
  let view: Mat = new Float32Array(16);
  let proj: Mat = new Float32Array(16);
  let both: Mat = new Float32Array(16);
  /** On a window that is higher than wide a shape that is wider than high stands on its side: how far it is turned for that, and how much larger it may be then. */
  let roll = 0;
  let fits = 1;
  /** The light the pointer carries through the Core: where it is, where the pointer is, how strong, and when it last moved. */
  const torch = { x: 0, y: 0, toX: 0, toY: 0, power: 0, at: -1e9 };
  let upright = false;
  const rolled = (): [number, number] => (upright && !posed && width / height < 0.8 && ROLL[current]) || [0, 1];
  /** The device in the hand: the camera leans with it. */
  const lean3: [number, number] = [0, 0];
  let leanTo: readonly [number, number] = [0, 0];
  let axes: number[][] = [[1, 0, 0], [0, 1, 0], [0, 0, 1]];
  /** The lens: 1 is the usual one, more is wider. The camera stands as much closer or further away as keeps the shape the same size. */
  let open = 1;
  let openTo = 1;
  const reach = () => Math.tan(FOV / 2) / Math.tan(Math.min(1.35, (FOV * open)) / 2);
  const away = () => cam.dist * reach();
  /** The colours of the film, and the light on the wall behind the shape. Both glide. */
  const tone = { keep: 1, low: [1, 1, 1], high: [1, 1, 1], room: [0, 0, 0] };
  const toneTo = { keep: 1, low: [1, 1, 1], high: [1, 1, 1], room: [0, 0, 0] };
  /** Seconds a change of shape takes. */
  let glide = 1.5;
  /** 1 while the camera goes round by itself, 0 when it is held. */
  let breath = 0;
  const floors = new Map<FormationId, number>();
  const floorAt = (id: FormationId) => floors.get(id) ?? (floors.set(id, floorOf(layout.positions[id], count)), floors.get(id)!);
  let floor = 0;
  let shine = 0;
  /** 1 while the globe is shown. */
  let ball = 0;
  const gain: [number, number] = [...(GAIN[start] ?? ONE)];
  /** From the middle of the scene to the camera, and to the light on the globe, which stands above the left shoulder. */
  let eye = [0, 0, 1];
  let sun = [0, 0, 1];
  const matrices = () => {
    // Left alone, the camera breathes a little.
    const sway = breath * Math.sin(clock * 0.21) * 0.035;
    const [cy, sy, cp, sp] = [Math.cos(cam.yaw + lean3[0]), Math.sin(cam.yaw + lean3[0]), Math.cos(cam.pitch + sway + lean3[1]), Math.sin(cam.pitch + sway + lean3[1])];
    const [tx, ty, tz] = cam.target;
    // Rows of the rotation: yaw about y, then pitch about x.
    const [X0, Y0] = [[cy, 0, -sy], [sp * sy, cp, sp * cy]];
    const [cr, sr] = [Math.cos(roll), Math.sin(roll)];
    const X = X0.map((v, i) => cr * v + sr * Y0[i]);
    const Y = Y0.map((v, i) => cr * v - sr * X0[i]);
    const Z = [cp * sy, -sp, cp * cy];
    axes = [X, Y, Z];
    const stands = away();
    eye = Z.map((z, i) => cam.target[i] + z * stands);
    sun = Z.map((z, i) => z * 0.42 + Y[i] * 0.5 - X[i] * 0.76);
    const dot = (a: number[]) => a[0] * tx + a[1] * ty + a[2] * tz;
    view = new Float32Array([X[0], Y[0], Z[0], 0, X[1], Y[1], Z[1], 0, X[2], Y[2], Z[2], 0, -dot(X), -dot(Y), -dot(Z) - stands, 1]);
    const aspect = width / height;
    // On a narrow window the width decides how far the view reaches.
    const f = (1 / Math.tan(Math.min(1.35, FOV * open) / 2)) * Math.min(1, aspect / 0.95) * room * fits;
    proj = new Float32Array([f / aspect, 0, 0, 0, 0, f, 0, 0, -shift[0], -shift[1], -1.002, -1, 0, 0, -0.2002, 0]);
    both = mul(proj, view);
  };

  // --- loop -------------------------------------------------------------------------------------------------
  let now = 2;
  let from = 0;
  /** Where the light through what is chosen stands when somebody leads it, and how short its tail is. Without one it runs by itself. */
  let lead: { t: number; tail: number } | null = null;
  /** A moment of more light, which goes out by itself. */
  let flare = 0;
  let grow = GROWN;
  let growTo = GROWN;
  /** Share of the growth per second. */
  let growing = 1;
  let tuning: Tuning = { glow: 1, size: 1, lines: 1, turn: 1, scan: 0 };
  let live = true;
  let spin = true;
  /** Paused by the user: nothing moves on its own, changes still glide, and nothing is drawn in between. */
  let calm = false;
  let raf = 0;
  let last = 0;
  let clock = 0;
  let settle = 0;
  /** How long after a change of light each point waits, so that an answer can come on in the order of its dates. */
  let waits: Float32Array | null = null;
  let since = 0;
  /** The clock of a scene, when points come on by it: they wait while it waits. And the last second at which one of them comes on. */
  let watch: (() => number) | null = null;
  let longest = 0;
  let slow = 0;
  let quick = 0;
  /** Frames and milliseconds since they were last weighed. */
  let frames = 0;
  let weighed = 0;
  let settled = false;
  /** Something was drawn. */
  let begun = false;
  /** Seconds of good frames before a better picture is tried again; longer each time it did not last. */
  let patience = 5;
  let raised = -1e9;
  let resting: ReturnType<typeof setTimeout> | undefined;
  /** The picture stands still and was drawn once as sharp as it can be. */
  let held = false;
  let waveAt: [number, number, number] = [0, 0, 0];
  let waveR = 9;
  let waveA = 0;
  let hover = -1;
  /** The first seconds: the light comes up while the camera arrives. */
  let arrive = 0;
  let threadFade = FADE[start] ?? 1;
  let look = theme;
  let current = start;
  let alive = true;
  const wake = () => {
    if (alive && !raf && !document.hidden) {
      last = 0;
      clearTimeout(resting);
      if (held) {
        held = false;
        setLevel(level);
      }
      raf ||= requestAnimationFrame(tick);
    }
  };
  /** What stands still can take its time: one frame at full sharpness. */
  const rest = () => {
    clearTimeout(resting);
    if (level > 0 && !held) resting = setTimeout(() => {
      if (!alive || raf || gl!.isContextLost()) return;
      held = true;
      takeLevel(0);
      fit();
      draw();
      hooks.frame();
    }, 260);
  };
  const near = (a: number, z: number) => Math.abs(a - z) < 0.0005;
  /** From this moment on nobody sees the Core. */
  let unseen = Infinity;

  function tick(at: number) {
    raf = 0;
    if (!alive || gl!.isContextLost()) return;
    if (!compiled) {
      if (!built.every((p) => gl!.getProgramParameter(p, beside!.COMPLETION_STATUS_KHR))) { raf = requestAnimationFrame(tick); return; }
      compiled = true;
      if (!sound()) { alive = false; hooks.broken?.(); return; }
    }
    // A picture that only turns by itself needs no more than about eighty pictures a second, however fast the screen is.
    if (last && at - last < 9.5 && mix >= 1 && Math.abs(want.yaw - cam.yaw) < 0.03 && Math.abs(want.dist - cam.dist) < 0.02 && Math.abs(want.pitch - cam.pitch) < 0.02) {
      raf = requestAnimationFrame(tick);
      return;
    }
    const dt = last ? Math.min(0.1, (at - last) / 1000) : 0.016;
    if (last) {
      // The time of the frames is weighed about twice a second. The slower they are, the more levels the picture goes down at once;
      // seconds of good ones bring it back up, one level at a time. Where it ends is where the next visit begins.
      const took = at - last;
      if (at < unseen && took < 1500) { weighed += took; frames++; }
      if (weighed > 450 && frames > 3) {
        const [each, n] = [weighed / frames, frames];
        weighed = frames = 0;
        const most = FINE ? 21 : 34;
        slow = each > most ? slow + 1 : 0;
        quick = each > (FINE ? 18 : 34) ? 0 : quick + (each * n) / 1000;
        const down = !settled ? 0 : each > 140 ? 3 : each > 70 ? 2 : slow > 1 ? 1 : 0;
        // The first half second belongs to the page that is being built.
        settled = true;
        if (down && level < LEVELS.length - 1 && !posed) {
          if (at - raised < 8000) patience = Math.min(240, patience * 3);
          slow = quick = 0;
          setLevel(level + down);
          keepLevel(level);
          hooks.quality?.("reduced");
        }
      }
      if (level > 0 && quick > patience) {
        slow = quick = 0;
        raised = at;
        setLevel(level - 1);
        keepLevel(level);
        if (!level) hooks.quality?.("full");
      }
    }
    last = at;
    passed = dt;
    begun = true;
    clock += live && !calm ? dt : 0;
    // Close to something the turning would carry it out of view.
    if (live && spin && !calm) want.yaw += dt * 0.045 * tuning.turn * Math.min(1, Math.max(0, want.dist / HOME[current].dist - 0.69) / 0.2);
    flare = flare > 0.004 ? flare * Math.exp(-dt * 3.2) : 0;
    if (arrive < 1) arrive = live ? Math.min(1, arrive + dt / 2.4) : 1;
    const k = live ? 1 - Math.exp(-dt * (1.7 + 4.3 * arrive * arrive)) : 1;
    breath += ((live && spin && !calm ? 1 : 0) - breath) * (live ? 1 - Math.exp(-dt * 1.2) : 1);
    const [side, larger] = rolled();
    fits += (larger - fits) * (live ? 1 - Math.exp(-dt * 2.4) : 1);
    const lit = live && at - torch.at < 2200 ? 1 : 0;
    torch.power += (lit - torch.power) * (live ? 1 - Math.exp(-dt * (lit ? 5 : 1.6)) : 1);
    // It follows with a little weight, so that a quick hand draws it along.
    for (const [a, b] of [["x", "toX"], ["y", "toY"]] as const) torch[a] += (torch[b] - torch[a]) * (1 - Math.exp(-dt * 13));
    roll += (side - roll) * (live ? 1 - Math.exp(-dt * 2.4) : 1);
    for (const i of [0, 1] as const) lean3[i] += ((live ? leanTo[i] : 0) - lean3[i]) * (live ? 1 - Math.exp(-dt * 6) : 1);
    // A floor at the side would be a wall.
    const stands = STANDS.has(current) && !side ? 1 : 0;
    shine += (stands - shine) * (live ? 1 - Math.exp(-dt * 2.5) : 1);
    if (stands) floor = shine < 0.05 || !live ? floorAt(current) : floor + (floorAt(current) - floor) * k;
    shift = [shift[0] + (stand.x - shift[0]) * k, shift[1] + (stand.y - shift[1]) * k];
    room += (stand.room - room) * k;
    if (waveR <= 6) waveR = live ? waveR + dt * (1.5 + waveR * 0.5) : 9;
    cam.yaw += (want.yaw - cam.yaw) * k;
    cam.pitch += (want.pitch - cam.pitch) * k;
    cam.dist += (want.dist - cam.dist) * k;
    for (const i of [0, 1, 2]) cam.target[i] += (want.target[i] - cam.target[i]) * k;
    mix = live ? Math.min(1, mix + dt / glide) : 1;
    const soft = live ? 1 - Math.exp(-dt * 1.8) : 1;
    open += (openTo - open) * soft;
    if (Math.abs(open - openTo) < 0.002) open = openTo;
    tone.keep += (toneTo.keep - tone.keep) * soft;
    let off = Math.abs(toneTo.keep - tone.keep);
    for (const k of ["low", "high", "room"] as const) for (const i of [0, 1, 2]) { tone[k][i] += (toneTo[k][i] - tone[k][i]) * soft; off = Math.max(off, Math.abs(toneTo[k][i] - tone[k][i])); }
    const toned = open === openTo && off < 0.003;
    if (grow < growTo) grow = live ? Math.min(growTo, grow + dt * growing) : growTo;
    const fadeTo = FADE[current] ?? 1;
    threadFade += (fadeTo - threadFade) * k;
    if (settle > 0) {
      const was = since;
      since = watch ? watch() : since + dt;
      settle = !live ? 0 : watch && since < longest ? settle : Math.max(0, settle - dt);
      const e = settle > 0 ? 1 - Math.exp(-dt * 9) : 1;
      // By the clock of a scene a point is struck at its second: it flares up and falls back to the light it keeps.
      const fall = watch ? 1 - Math.exp(-dt * 3.2) : e;
      for (let i = 0; i < count; i++) {
        const [at, now] = [waits ? waits[i] : 0, info[i * 4 + 1]];
        if (at > since && e < 1) { if (watch) info[i * 4 + 1] += (goal[i] * 0.14 - now) * e; continue; }
        if (watch && live && at > was && at <= since) { info[i * 4 + 1] = goal[i] * 2.6; continue; }
        info[i * 4 + 1] = now + (goal[i] - now) * (e === 1 ? 1 : now > goal[i] ? fall : e);
      }
      for (let i = 0; i < threads.count; i++) lineInfo[i * 2] += (lineGoal[i] - lineInfo[i * 2]) * e;
      write(b.info, info);
      if (threads.count) write(lb.info, lineInfo);
    }
    const round = current === "globe" ? 1 : 0;
    ball += (round - ball) * (live ? 1 - Math.exp(-dt * 2.5) : 1);
    if (Math.abs(ball - round) < 0.004) ball = round;
    (GAIN[current] ?? ONE).forEach((g, i) => { gain[i] += (g - gain[i]) * (live ? 1 - Math.exp(-dt * 3) : 1); });
    // Behind something that covers it, the scene moves on without being painted.
    if (at < unseen) {
      draw();
      hooks.frame();
    }
    const still = toned && near(roll, side) && near(fits, larger) && (!live || (near(lean3[0], leanTo[0]) && near(lean3[1], leanTo[1]))) && !flare && ball === round && arrive >= 1 && near(shine, stands) && (live || breath < 0.001) && mix >= 1 && grow >= growTo && settle <= 0 && (waveR > 6 || !live) && near(shift[0], stand.x) && near(shift[1], stand.y) && near(room, stand.room) && near(cam.yaw, want.yaw) && near(cam.pitch, want.pitch) && near(cam.dist, want.dist) && near(cam.target[0], want.target[0]) && near(cam.target[1], want.target[1]) && near(cam.target[2], want.target[2]);
    if ((live && !calm) || !still) raf ||= requestAnimationFrame(tick);
    else {
      last = 0;
      rest();
    }
  }

  const common = (p: ReturnType<typeof program>) => {
    gl.useProgram(p.p);
    gl.uniformMatrix4fv(p.u("uView"), false, view);
    gl.uniformMatrix4fv(p.u("uProj"), false, proj);
    gl.uniform1f(p.u("uMix"), mix);
    gl.uniform1f(p.u("uClock"), clock);
    // A window that ends today still has an end, so that its beginning counts.
    gl.uniform1f(p.u("uNow"), from > 0 ? Math.min(1, now) : now);
    gl.uniform1f(p.u("uFrom"), from);
    gl.uniform3f(p.u("uComet"), lead ? lead.t : ((clock * 0.1) % 1) * 1.3 - 0.1, lead ? lead.tail : 26, lead ? 1.15 : 1);
    gl.uniform1f(p.u("uGrow"), grow);
    gl.uniform1f(p.u("uLive"), live && !calm ? 1 : 0);
    gl.uniform4f(p.u("uPing"), ...waveAt, waveR);
    gl.uniform1f(p.u("uPingA"), waveA * Math.max(0, 1 - waveR / 5));
    gl.uniform1f(p.u("uNear"), nearness());
    gl.uniform1f(p.u("uPlane"), away());
    gl.uniform1f(p.u("uLens"), reach());
    gl.uniform1f(p.u("uBall"), ball);
    gl.uniform3f(p.u("uEye"), eye[0], eye[1], eye[2]);
    gl.uniform1f(p.u("uReach"), HOME[current].dist * reach());
    gl.uniform1f(p.u("uPitchV"), scale);
    gl.uniform4f(p.u("uTorch"), torch.x, torch.y, width / Math.max(1, height), posed ? 0 : torch.power);
  };
  const pass = (p: ReturnType<typeof program>, out: Target | null, tex: WebGLTexture, step?: [number, number]) => {
    gl.bindFramebuffer(gl.FRAMEBUFFER, out?.fb ?? null);
    gl.viewport(0, 0, out?.w ?? canvas.width, out?.h ?? canvas.height);
    gl.useProgram(p.p);
    gl.activeTexture(gl.TEXTURE0);
    gl.bindTexture(gl.TEXTURE_2D, tex);
    gl.uniform1i(p.u("uTex"), 0);
    if (step) gl.uniform2f(p.u("uStep"), ...step);
  };
  const also = (p: ReturnType<typeof program>, name: string, unit: number, tex: WebGLTexture) => {
    gl.activeTexture(gl.TEXTURE0 + unit);
    gl.bindTexture(gl.TEXTURE_2D, tex);
    gl.uniform1i(p.u(name), unit);
  };
  /** Directions in the room through the middle of the window and its edges. */
  const rays = (p: ReturnType<typeof program>) => {
    const [X, Y, Z] = axes;
    const v = 1 / proj[5];
    const h = (width / height) * v;
    gl.uniform3f(p.u("uRight"), X[0] * h, X[1] * h, X[2] * h);
    gl.uniform3f(p.u("uUp"), Y[0] * v, Y[1] * v, Y[2] * v);
    const ahead = [0, 1, 2].map((i) => -Z[i] - shift[0] * h * X[i] - shift[1] * v * Y[i]);
    gl.uniform3f(p.u("uAhead"), ahead[0], ahead[1], ahead[2]);
  };
  let landVao: WebGLVertexArrayObject | null = null;
  let landPoints: WebGLBuffer | null = null;
  let landDrawn = 0;
  /** Lines and points into what is bound. `mirror`: strength of the picture in the floor; 0 draws the scene itself. */
  const everything = (mirror: number, w: number, h: number, share: number) => {
    gl.enable(gl.BLEND);
    gl.blendFunc(gl.ONE, gl.ONE);
    if (ball > 0) {
      if (!mirror) {
        gl.useProgram(air.p);
        rays(air);
        gl.uniform3f(air.u("uEye"), eye[0], eye[1], eye[2]);
        gl.uniform3f(air.u("uSun"), sun[0], sun[1], sun[2]);
        gl.uniform1f(air.u("uBall"), ball * (1 - nearness() * 0.6));
        gl.bindVertexArray(quadVao);
        gl.drawArrays(gl.TRIANGLES, 0, 3);
      }
      if (!landVao) {
        const at = Float32Array.from(landAt());
        landPoints = buffer(at, gl.STATIC_DRAW);
        landVao = vao([[landPoints, 3]]);
        landDrawn = at.length / 3;
      }
      gl.useProgram(ground.p);
      gl.uniformMatrix4fv(ground.u("uView"), false, view);
      gl.uniformMatrix4fv(ground.u("uProj"), false, proj);
      gl.uniform3f(ground.u("uEye"), eye[0], eye[1], eye[2]);
      gl.uniform3f(ground.u("uSun"), sun[0], sun[1], sun[2]);
      gl.uniform2f(ground.u("uMirror"), floor, mirror);
      gl.uniform1f(ground.u("uPitchV"), scale * share * Math.max(1, HOME.globe.dist / cam.dist) ** 0.5);
      gl.uniform1f(ground.u("uBall"), ball);
      gl.bindVertexArray(landVao);
      gl.drawArrays(gl.POINTS, 0, landDrawn);
    }
    // A line is never thinner than a pixel, so on a small window the same lines lie closer and would add up to a blot.
    const thin = 0.25 + 0.75 * compact();
    const silk = mirror || !fx || look.light ? 0 : (VEIL[current] ?? 0) * tuning.lines;
    if (silk && cloth.length) {
      common(veil);
      gl.uniform1f(veil.u("uFade"), threadFade * silk * thin);
      gl.uniform1f(veil.u("uGain"), 1);
      gl.bindVertexArray(veilVao);
      gl.drawElements(gl.TRIANGLES, cloth.length, gl.UNSIGNED_INT, 0);
    }
    if (threads.count) {
      common(lines);
      gl.uniform1f(lines.u("uFade"), threadFade * tuning.lines * thin);
      gl.uniform1f(lines.u("uGain"), gain[1]);
      gl.uniform2f(lines.u("uMirror"), floor, mirror);
      gl.uniform2f(lines.u("uWindow"), w / 2, h / 2);
      gl.uniform1f(lines.u("uPitchV"), scale * share);
      gl.uniform1f(lines.u("uTube"), fx && !mirror && !look.light ? 1 : 0);
      // In the floor nobody sees the difference.
      const every = held ? 1 : mirror ? Math.max(2, LEVELS[level].every) : LEVELS[level].every;
      gl.bindVertexArray(lineVaos.get(every as 1 | 2 | 4)!);
      gl.drawArraysInstanced(gl.TRIANGLE_STRIP, 0, 4, Math.floor(threads.count / 2 / every));
    }
    common(points);
    gl.uniform1f(points.u("uPitch"), scale);
    gl.uniform1f(points.u("uPitchV"), scale * share);
    gl.uniform1f(points.u("uGain"), gain[0]);
    gl.uniform1f(points.u("uDof"), fx && !mirror && !FLAT.has(current) ? 0.45 + 0.55 * nearness() : 0);
    gl.uniform2f(points.u("uMirror"), floor, mirror);
    gl.uniform1i(points.u("uNodes"), layout.nodeCount);
    gl.uniform1i(points.u("uHover"), hover);
    gl.uniform1f(points.u("uScale"), (Math.min(width, height * 1.4) / 900) * scale * share * 4 * tuning.size);
    gl.bindVertexArray(pointVao);
    gl.drawArrays(gl.POINTS, 0, count);
    gl.disable(gl.BLEND);
  };
  function draw() {
    if (!targets.length) return;
    matrices();
    const [scene, d1, d2, d3, d4, d5, u4, u3, u2, u1, smoke, pool, pool2, long, long2, shaft, was, is] = targets;
    gl!.bindFramebuffer(gl!.FRAMEBUFFER, scene.fb);
    gl!.viewport(0, 0, scene.w, scene.h);
    gl!.clearColor(0, 0, 0, 1);
    gl!.clear(gl!.COLOR_BUFFER_BIT);
    everything(0, scene.w, scene.h, 1);
    const n = nearness();
    const rich = fx && !look.light;
    // The floor is seen from above only, and close by there is something else to look at.
    const mirror = rich ? shine * 0.42 * Math.min(1, Math.max(0, (eye[1] - floor) / 0.6)) * (1 - n) : 0;
    const tri = () => gl!.drawArrays(gl!.TRIANGLES, 0, 3);
    // The floor is dull, so its picture may be one frame old: half of its cost goes.
    odd = !odd;
    const floors = mirror > 0.004 && (odd || !pooled || held || !!posed || !live);
    pooled = mirror > 0.004;
    if (floors) {
      gl!.bindFramebuffer(gl!.FRAMEBUFFER, pool.fb);
      gl!.viewport(0, 0, pool.w, pool.h);
      gl!.clear(gl!.COLOR_BUFFER_BIT);
      everything(mirror, pool.w, pool.h, 0.5);
    } else if (rich && !pooled) {
      gl!.bindFramebuffer(gl!.FRAMEBUFFER, pool2.fb);
      gl!.clear(gl!.COLOR_BUFFER_BIT);
    }
    gl!.bindVertexArray(quadVao);
    if (floors) {
      // Glass that is a little dull.
      pass(down, pool2, pool.tex, [1.6 / pool.w, 1.6 / pool.h]);
      gl!.uniform1f(down.u("uFirst"), 0);
      tri();
    }
    if (bloom) {
      let from = scene;
      for (const to of [d1, d2, d3, d4, d5]) {
        pass(down, to, from.tex, [1 / from.w, 1 / from.h]);
        gl!.uniform1f(down.u("uFirst"), from === scene ? 1 : 0);
        tri();
        from = to;
      }
      let wide = d5;
      for (const [to, tight, share] of [[u4, d4, 0.62], [u3, d3, 0.6], [u2, d2, 0.55], [u1, d1, 0.5]] as const) {
        pass(up, to, tight.tex, [1 / wide.w, 1 / wide.h]);
        also(up, "uWide", 1, wide.tex);
        gl!.uniform1f(up.u("uShare"), share);
        tri();
        wide = to;
      }
      if (rich) {
        pass(haze, smoke, u4.tex, [1 / u4.w, 1 / u4.h]);
        rays(haze);
        gl!.uniform1f(haze.u("uClock"), clock);
        tri();
        pass(streak, long, d3.tex, [2.2 / d3.w, 0]);
        gl!.uniform1f(streak.u("uFirst"), 1);
        tri();
        pass(streak, long2, long.tex, [7 / d3.w, 0]);
        gl!.uniform1f(streak.u("uFirst"), 0);
        tri();
      }
    }
    const moves = rich && bloom && live && !held && !posed;
    if (rich && bloom) {
      const mid = projectAt(cam.target[0] * 0.5, cam.target[1] * 0.5, cam.target[2] * 0.5);
      pass(beam, shaft, u3.tex);
      gl!.uniform2f(beam.u("uFrom"), mid ? mid[0] / width : 0.5, mid ? 1 - mid[1] / height : 0.5);
      gl!.uniform1f(beam.u("uSize"), 0.62);
      tri();
    }
    if (moves) {
      pass(trail, is, u2.tex);
      also(trail, "uWas", 1, exposed ? was.tex : u2.tex);
      gl!.uniform1f(trail.u("uStay"), Math.exp(-passed * 4.2));
      tri();
      // The one just painted is what the next frame remembers.
      targets.splice(targets.length - 2, 2, is, was);
      exposed = true;
    }
    pass(final, null, scene.tex);
    also(final, "uBeam", 5, shaft.tex);
    also(final, "uTrail", 6, moves ? is.tex : u2.tex);
    also(final, "uNowSoft", 7, u2.tex);
    gl!.uniform1f(final.u("uLong"), moves ? 0.9 : 0);
    also(final, "uGlow", 1, u1.tex);
    also(final, "uHaze", 2, smoke.tex);
    also(final, "uFloor", 3, pool2.tex);
    also(final, "uStreak", 4, long2.tex);
    // Closer in, the spread light would lie over the edges like fog.
    gl!.uniform1f(final.u("uBloom"), bloom ? tuning.glow * (1 - 0.72 * n) * (0.45 + 0.55 * compact()) : 0);
    gl!.uniform1f(final.u("uRays"), compact());
    gl!.uniform1f(final.u("uCalm"), shinesFull() ? 0 : 1);
    gl!.uniform1f(final.u("uAuto"), bloom ? 1 : 0);
    also(final, "uMean", 8, d3.tex);
    gl!.uniform1f(final.u("uMist"), 1 - 0.5 * n);
    gl!.uniform1f(final.u("uFx"), rich && bloom ? 1 : 0);
    gl!.uniform1f(final.u("uExpo"), arrive * arrive * (3 - 2 * arrive) * (1 + flare));
    gl!.uniform1f(final.u("uClock"), clock);
    gl!.uniform1f(final.u("uPaper"), look.light ? 1 : 0);
    gl!.uniform1f(final.u("uScan"), tuning.scan);
    gl!.uniform1f(final.u("uPitch"), scale);
    gl!.uniform3f(final.u("uBg"), ...look.bg);
    gl!.uniform1f(final.u("uKeep"), tone.keep);
    gl!.uniform3f(final.u("uLow"), tone.low[0], tone.low[1], tone.low[2]);
    gl!.uniform3f(final.u("uHigh"), tone.high[0], tone.high[1], tone.high[2]);
    gl!.uniform3f(final.u("uRoom"), tone.room[0], tone.room[1], tone.room[2]);
    gl!.uniform4f(final.u("uRoomAt"), 0.5 + shift[0] / 2, 0.5 + shift[1] / 2, 2 * (width / Math.max(height, 1)), 2);
    tri();
  }

  /** 1 on the window of a computer, less the smaller the picture is drawn. */
  function compact() { return Math.min(1, Math.max(0.35, Math.min(width, height * 1.4) / 900)); }
  /** 0 at the usual distance of a shape, 1 when the camera is three times as close. */
  function nearness() {
    const n = Math.min(1, Math.max(0, HOME[current].dist / cam.dist - 1.15) / 1.85);
    return n * (2 - n);
  }

  const onVisible = () => wake();
  document.addEventListener("visibilitychange", onVisible);
  const onLost = (e: Event) => e.preventDefault();
  canvas.addEventListener("webglcontextlost", onLost);
  const resize = () => {
    fit();
    wake();
  };
  const observer = new ResizeObserver(resize);
  observer.observe(canvas);
  resize();

  /** A place in the scene on the window, in CSS pixels of the canvas. Null behind the camera. */
  const projectAt = (x: number, y: number, z: number): [number, number, number] | null => {
    const w = both[3] * x + both[7] * y + both[11] * z + both[15];
    if (w <= 0.05) return null;
    return [((both[0] * x + both[4] * y + both[8] * z + both[12]) / w + 1) * 0.5 * width, (1 - (both[1] * x + both[5] * y + both[9] * z + both[13]) / w) * 0.5 * height, w];
  };
  const place = (i: number): [number, number, number] => {
    const m = mix >= 1 ? 1 : mix * mix * (3 - 2 * mix);
    const j = i * 3;
    return [origin[j] + (to[j] - origin[j]) * m, origin[j + 1] + (to[j + 1] - origin[j + 1]) * m, origin[j + 2] + (to[j + 2] - origin[j + 2]) * m];
  };

  const wave = (at: [number, number, number], strength: number) => {
    if (!live) return;
    [waveAt, waveR, waveA] = [at, 0, strength];
    wake();
  };
  /** What the wheel comes closer to: the point nearest to the pointer, kept for as long as the wheel keeps turning. */
  let aim: { p: [number, number, number]; t: number; x: number; y: number } | null = null;
  const aimAt = (x: number, y: number): [number, number, number] => {
    const now = performance.now();
    if (aim && now - aim.t < 700 && Math.hypot(aim.x - x, aim.y - y) < 40) {
      aim.t = now;
      return aim.p;
    }
    let [best, score] = [-1, 90];
    for (let i = 0; i < count; i++) {
      if (told[i] < 0.05 || !inTime(i)) continue;
      const s = projectAt(to[i * 3], to[i * 3 + 1], to[i * 3 + 2]);
      if (!s || s[2] < 0.12) continue;
      const d = Math.hypot(s[0] - x, s[1] - y) * (i < layout.nodeCount ? 0.6 : 1) * (told[i] > 1 ? 0.5 : 1) + s[2] * 4;
      if (d < score) [best, score] = [i, d];
    }
    let p: [number, number, number];
    if (best >= 0) p = [to[best * 3], to[best * 3 + 1], to[best * 3 + 2]];
    else {
      // Nothing there: the place in the plane of the middle of the view.
      const f = proj[5];
      const [X, Y] = axes;
      const [h, v] = [(((x / width) * 2 - 1 - shift[0]) * away() * (width / height)) / f, ((1 - (y / height) * 2 - shift[1]) * away()) / f];
      p = [0, 1, 2].map((i) => cam.target[i] + h * X[i] + v * Y[i]) as [number, number, number];
    }
    aim = { p, t: now, x, y };
    return p;
  };

  const inTime = (i: number) => layout.time[i] < 0 || ((now > 1 || layout.time[i] <= now) && layout.time[i] >= from);

  return {
    wake,
    camera: want,
    size: () => ({ width, height }),
    project: (i: number) => projectAt(...place(i)),
    projectAt,
    place,
    morphing: () => mix < 1 || grow < GROWN,
    /** How much of the career has come in, 0 to 1. */
    grown: () => Math.min(1, grow),
    /** Works out a shape before it is needed, so that the way into it begins at once. */
    ready(id: FormationId) { crowdOf(id); return layout.threads.positions[id].length; },
    /** Glides into a shape. `anew`: the places of the shape have changed since it was drawn. */
    formation(id: FormationId, anew = false) {
      const same = id === current;
      if (anew) crowds.delete(id);
      if (same !== anew) return;
      current = id;
      // The next shape starts from where every point is now, also in the middle of a change.
      const at = new Float32Array(count * 3);
      for (let i = 0; i < count; i++) at.set(place(i), i * 3);
      const next = crowdOf(id);
      for (let i = 0; i < count; i++) {
        share[i * 3] += (share[i * 3 + 1] - share[i * 3]) * mix;
        share[i * 3 + 1] = next[i];
      }
      write(b.share, share);
      origin = at;
      to = layout.positions[id];
      const m = mix;
      const lineAt = lineFrom.map((v, i) => v + (lineTo[i] - v) * m);
      lineFrom = lineAt;
      lineTo = threads.positions[id];
      write(b.from, origin);
      write(b.to, to);
      write(lb.from, lineFrom);
      write(lb.to, lineTo);
      mix = 0;
      if (!same) {
        Object.assign(want, { pitch: HOME[id].pitch, dist: HOME[id].dist });
        if (FRONT.has(id) || id === "city" || id === "space" || id === "tracks" || id === "bloom") want.yaw = Math.round((want.yaw - HOME[id].yaw) / (2 * Math.PI)) * 2 * Math.PI + HOME[id].yaw;
        want.target = [...HOME[id].target];
      }
      wake();
    },
    /** Colours as r, g, b per point and per thread vertex; sizes per point. */
    paint(rgb: Float32Array, size: Float32Array, thread: Float32Array) {
      colors.set(rgb);
      for (let i = 0; i < count; i++) info[i * 4] = size[i];
      lineColors.set(thread);
      write(b.color, colors);
      write(b.info, info);
      write(lb.color, lineColors);
      wake();
    },
    /** How bright each point and thread is: 0 hidden, about 0.1 in the background, 1 as it is, 2 lit. `wait`: seconds before each point follows, by `clock` when a scene has one. */
    light(state: Float32Array, thread: Float32Array, wait: Float32Array | null = null, clock: (() => number) | null = null) {
      told.set(state);
      lineTold.set(thread.subarray(0, threads.count));
      aimLight();
      waits = live ? wait : null;
      since = 0;
      longest = waits ? waits.reduce((a, x) => Math.max(a, x), 0) : 0;
      watch = waits ? clock : null;
      settle = watch ? 1.6 : 0.7 + longest;
      wake();
    },
    /** From close up one thing is in focus: each point and thread keeps this share of its light. Null: all of it. */
    lean(to: { points: Float32Array; threads: Float32Array } | null) {
      if (!to && !lean) return;
      lean = to;
      aimLight();
      waits = null;
      watch = null;
      since = 0;
      settle = 0.7;
      wake();
    },
    /** 0 to 1: hides what happened later, and what happened before `since`. Above 1: everything. */
    until(t: number, since = 0) {
      now = t;
      from = since;
      wake();
    },
    /** Leads the light through what is chosen: to a moment on the axis of time, with a tail of this length on it. Null: it runs by itself again. */
    comet(t: number | null, tail = 0.04) {
      lead = t == null ? null : { t, tail: 1 / Math.max(0.002, tail) };
      wake();
    },
    /** More light for a moment: the whole picture answers to something that has just happened. */
    flare(strength: number) {
      if (live) flare = Math.max(flare, strength);
      wake();
    },
    /** Lets the career come in record by record. `to` below the end waits there for the next call. */
    grow(seconds: number, to = 1, again = false) {
      if (again) grow = 0;
      growTo = Math.max(grow, to >= 1 ? GROWN : to);
      growing = GROWN / Math.max(0.1, seconds);
      // The shape stands from the first moment; only its points are still on the way.
      mix = 1;
      wake();
    },
    tune(t: Tuning) {
      tuning = t;
      wake();
    },
    /** The colours of the film. */
    grade(g: Grade) {
      Object.assign(toneTo, { keep: g.keep, low: [...g.low], high: [...g.high] });
      wake();
    },
    /** Something else stands in front of the Core: it fades, and is not painted until it is seen again. */
    cover(on: boolean) {
      unseen = on ? Math.min(unseen, performance.now() + 900) : Infinity;
      wake();
    },
    /** A light on the wall behind the shape, as red, green and blue; none at 0. */
    room(rgb: readonly [number, number, number]) {
      toneTo.room = [...rgb];
      wake();
    },
    /** Another lens, against the usual angle. */
    lens(to: number) {
      openTo = to;
      wake();
    },
    /** How long a change of shape takes from now on, in seconds. */
    pace(seconds: number) { glide = seconds; },
    /** Draws one frame at a given sharpness and hands the canvas over while it still holds it. */
    still(sharpness: number, take: (c: HTMLCanvasElement) => void) {
      const was = [scale, bloom, held, fx, arrive] as const;
      [scale, bloom, held, fx, arrive] = [sharpness, true, true, true, 1];
      fit();
      draw();
      take(canvas);
      [scale, bloom, held, fx, arrive] = was;
      fit();
      draw();
    },
    /** Turns with the hand that drags it, in radians. */
    turn(yaw: number, pitch: number) {
      const [c, s] = [Math.cos(roll), Math.sin(roll)];
      want.yaw += yaw * c + pitch * s;
      want.pitch = Math.min(1.5, Math.max(-1.5, want.pitch + pitch * c - yaw * s));
      wake();
    },
    /** Moves the middle of the view with the hand that drags it, in pixels. */
    drag(dx: number, dy: number) {
      const k = (cam.dist / height) * 0.75;
      for (const i of [0, 1, 2]) want.target[i] += (axes[1][i] * dy - axes[0][i] * dx) * k;
      wake();
    },
    /** Whether a shape that is wider than high may stand on its side on a window that is higher than wide. */
    upright(on: boolean) { if (upright !== on) { upright = on; wake(); } },
    /** The pointer moves over the picture and carries a light with it. Out of it, or on a finger, there is none. */
    torch(x: number, y: number, on = true) {
      if (!on) { torch.at = -1e9; return; }
      [torch.toX, torch.toY, torch.at] = [(x / width) * 2 - 1, 1 - (y / height) * 2, performance.now()];
      if (torch.power < 0.02) [torch.x, torch.y] = [torch.toX, torch.toY];
    },
    /** The device was tilted: the camera leans with it, by these angles. */
    tilt(yaw: number, pitch: number) { leanTo = [yaw, pitch]; wake(); },
    /** Sits for a picture of this size, `sharp` pixels to a unit, until it is let go with null. */
    pose(p: { width: number; height: number; sharp: number } | null) {
      posed = p;
      setLevel(p ? 0 : level);
      wake();
    },
    /** Comes closer (below 1) or steps back. Under a pointer the place it points at stays where it is; stepping back leads to the middle again. */
    zoom(f: number, x?: number, y?: number) {
      const far = HOME[current];
      const dist = Math.min(far.dist * 1.7, Math.max(far.dist / CLOSEST, want.dist * f));
      const g = dist / want.dist;
      if (g < 1 && x != null && y != null) {
        const p = aimAt(x, y);
        for (const i of [0, 1, 2]) want.target[i] = p[i] + (want.target[i] - p[i]) * g;
      } else if (g > 1) {
        const part = want.dist >= far.dist ? 1 : Math.min(1, (dist - want.dist) / (far.dist - want.dist));
        for (const i of [0, 1, 2]) want.target[i] += (far.target[i] - want.target[i]) * part;
      }
      want.dist = dist;
      wake();
    },
    /** How many times closer than usual the camera stands. */
    closeness: () => HOME[current].dist / cam.dist,
    /** The middle of the free part of the window. */
    middle: (): [number, number] => [((1 + shift[0]) / 2) * width, ((1 - shift[1]) / 2) * height],
    /** A wave of light from a point through the whole Core. */
    /** The heartbeat: a faint wave from one race. It waits its turn: a wave with a meaning, a still picture and a picture at rest are left alone. */
    beat: (i: number) => { if (live && !calm && spin && waveR > 4.5) wave([to[i * 3], to[i * 3 + 1], to[i * 3 + 2]], 0.28); },
    wave: (i: number, strength = 1) => wave(i < 0 ? [0, 0, 0] : [to[i * 3], to[i * 3 + 1], to[i * 3 + 2]], strength),
    /** The point under the pointer or named by a list, drawn larger. */
    hover(i: number) {
      if (i === hover) return;
      hover = i;
      wake();
    },
    /** Those of a list that stand nearest to a place in the window, and near the plane the camera looks at. */
    nearest(x: number, y: number, among: Iterable<number>, most: number, covered: readonly [number, number, number, number][] = []): { i: number; d: number }[] {
      const out: { i: number; d: number }[] = [];
      for (const i of among) {
        if (told[i] < 0.3 || !inTime(i)) continue;
        const s = projectAt(to[i * 3], to[i * 3 + 1], to[i * 3 + 2]);
        if (!s || s[0] < 8 || s[1] < 8 || s[0] > width - 8 || s[1] > height - 8) continue;
        if (covered.some((c) => s[0] > c[0] && s[0] < c[0] + c[2] && s[1] > c[1] && s[1] < c[1] + c[3])) continue;
        const plane = s[2] / away();
        if (plane < 0.35 || plane > 2.1) continue;
        out.push({ i, d: Math.hypot(s[0] - x, s[1] - y) + Math.abs(plane - 1) * 170 });
      }
      return out.sort((a, b) => a.d - b.d).slice(0, most);
    },
    /** What stands in the window: how many points, from when to when, and those nearest to a place, things first. */
    sight(x: number, y: number, most: number): { seen: number; from: number; to: number; near: number[] } {
      let [seen, lo, hi] = [0, 2, -1];
      const best: [number, number][] = [];
      const deep = away() * 1.9;
      for (let i = 0; i < count; i++) {
        if (told[i] < 0.3 || !inTime(i)) continue;
        const j = i * 3;
        const s = projectAt(to[j], to[j + 1], to[j + 2]);
        if (!s || s[0] < 0 || s[1] < 0 || s[0] > width || s[1] > height) continue;
        seen++;
        const t = layout.time[i];
        if (t >= 0) [lo, hi] = [Math.min(lo, t), Math.max(hi, t)];
        if (!most || s[2] < 0.1 || s[2] > deep) continue;
        const d = (Math.hypot(s[0] - x, s[1] - y) + s[2] * 60) * (i < layout.nodeCount ? 0.55 : 1) - Math.min(1, told[i] - 1) * 60;
        if (best.length < most || d < best[best.length - 1][0]) {
          let at = best.length;
          while (at > 0 && best[at - 1][0] > d) at--;
          best.splice(at, 0, [d, i]);
          if (best.length > most) best.pop();
        }
      }
      return { seen, from: lo, to: hi, near: best.map((b) => b[1]) };
    },
    motion(on: boolean) {
      live = on;
      wake();
    },
    calm(on: boolean) {
      calm = on;
      wake();
    },
    spin(on: boolean) {
      spin = on;
      wake();
    },
    theme(t: CoreTheme) {
      look = t;
      wake();
    },
    /** Where the middle of the picture stands and how much of the window it may use. Later changes glide. */
    shift(x: number, y: number, scale = 1) {
      Object.assign(stand, { x, y, room: scale });
      if (!begun) [shift, room] = [[x, y], scale];
      wake();
    },
    visible: (i: number) => told[i] > 0.05 && inTime(i),
    lit: (i: number) => told[i],
    /** The point under the pointer: nodes win over records that are as close. */
    pick(x: number, y: number, reach = 11): number {
      let best = -1;
      let score = reach * reach;
      const close = nearness() > 0.3;
      for (let i = 0; i < count; i++) {
        // While something is chosen the rest is dark: things can still be reached there, records cannot.
        if (told[i] < (i < layout.nodeCount ? 0.05 : 0.3) || !inTime(i)) continue;
        // The fields of the save lie far outside of every shape but their own: a touch there means the empty room.
        if (current !== "archive" && layout.family[i] === ARCHIVE && told[i] <= 1) continue;
        const j = i * 3;
        const s = projectAt(to[j], to[j + 1], to[j + 2]);
        // What hangs in front of the place looked at is not drawn, so it is not in the way of the pointer either.
        if (!s || (close && s[2] < away() * 0.4 && told[i] <= 1)) continue;
        const d = ((s[0] - x) ** 2 + (s[1] - y) ** 2) * (i < layout.nodeCount ? 0.25 : 1) + s[2] * 0.8 - (goal[i] > 1 ? 12 : 0) + (told[i] < 0.3 ? 30 : 0);
        if (d < score) {
          score = d;
          best = i;
        }
      }
      return best;
    },
    /** Every point that is seen inside a frame on the window. */
    within(x0: number, y0: number, x1: number, y1: number): number[] {
      const out: number[] = [];
      for (let i = 0; i < count; i++) {
        if (told[i] < 0.3 || !inTime(i)) continue;
        const s = projectAt(to[i * 3], to[i * 3 + 1], to[i * 3 + 2]);
        if (s && s[0] >= x0 && s[0] <= x1 && s[1] >= y0 && s[1] <= y1) out.push(i);
      }
      return out;
    },
    destroy() {
      alive = false;
      cancelAnimationFrame(raf);
      clearTimeout(resting);
      observer.disconnect();
      document.removeEventListener("visibilitychange", onVisible);
      canvas.removeEventListener("webglcontextlost", onLost);
      drop();
      for (const x of [...Object.values(b), ...Object.values(lb)]) gl.deleteBuffer(x);
      gl.deleteBuffer(landPoints);
      for (const v of [pointVao, ...lineVaos.values(), quadVao, landVao]) gl.deleteVertexArray(v);
      for (const p of [points, lines, veil, down, up, haze, streak, ground, air, beam, trail, final]) gl.deleteProgram(p.p);
    },
  };
}
