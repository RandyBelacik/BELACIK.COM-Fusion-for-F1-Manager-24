import type { FormationId, Layout } from "@/lib/core/layout";

/**
 * Draws the Core with plain WebGL 2: one glowing point per record, threads for the seasons of the drivers, light added up
 * and spread by a blur, so dense places burn brighter. No library. Everything a point means (place, colour, size) is
 * decided outside; this file only moves and lights it.
 */
export type CoreTheme = { light: boolean; bg: [number, number, number] };
export type Quality = "full" | "reduced";

/** Where the light that runs through what is chosen stands, on the axis of time. */
const COMET = "#define COMET (fract(uClock * 0.1) * 1.3 - 0.1)";
const POINT_VS = `#version 300 es
${COMET}
layout(location=0) in vec3 aFrom; layout(location=1) in vec3 aTo; layout(location=2) in vec3 aColor;
layout(location=3) in vec4 aInfo; // size, state, time, seed
layout(location=4) in vec3 aCrowd; // how much light a point keeps among its neighbours, in the last shape and in this one; its value, 0 to 1
uniform mat4 uView; uniform mat4 uProj; uniform float uMix, uClock, uNow, uFrom, uGrow, uScale, uLive, uReach, uPingA; uniform vec4 uPing; uniform int uNodes, uHover;
out vec3 vColor; out float vGlow; flat out vec3 vForm; // radius in pixels, value, whether it is a thing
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
  p += vec3(cos(a), sin(a * 1.7), sin(a)) * mid * 0.22;
  p += vec3(sin(uClock * 0.6 + aInfo.w * 40.0), cos(uClock * 0.5 + aInfo.w * 70.0), sin(uClock * 0.4 + aInfo.w * 90.0)) * 0.004 * uLive * min(1.0, -(uView * vec4(p, 1.0)).z / uReach);
  vec4 v = uView * vec4(p, 1.0);
  gl_Position = uProj * v;
  float z = max(0.05, -v.z);
  float close = uReach / z; // 1 at the usual distance, more when the camera has come closer
  float shown = aInfo.y;
  float flash = 0.0;
  if (uNow <= 1.0 && aInfo.z >= 0.0) {
    float d = uNow - aInfo.z;
    if (d < 0.0 || aInfo.z < uFrom) shown *= 0.0; else if (uNow < 1.0) flash = exp(-d * 60.0);
  }
  // Something is chosen: a light runs through its records in the order of their dates, again and again.
  if (uLive > 0.5 && uGrow >= 1.2 && shown > 2.0 && aInfo.z >= 0.0) { float d = COMET - aInfo.z; if (d > 0.0) flash += 0.55 * exp(-d * 60.0); }
  if (uGrow < 1.2) { float d = uGrow - (aInfo.z >= 0.0 ? aInfo.z : aInfo.w); shown *= born; flash = max(flash, d > 0.1 ? exp(-(d - 0.1) * 26.0) : 0.35 * born); }
  float depth = clamp(1.6 - z * 0.22, 0.35, 1.25) * smoothstep(0.05, 0.3, z);
  // Closer, the neighbours stand apart, and each point gets its own light back.
  shown *= mix(pow(mix(aCrowd.x, aCrowd.y, m), 1.0 / max(1.0, close * 0.8)), 1.0, clamp(shown - 1.0, 0.0, 1.0));
  // A wave that runs out from one place lights what it passes.
  float wave = (distance(p, uPing.xyz) - uPing.w) / 0.17;
  wave = exp(-wave * wave) * uPingA * step(0.002, shown);
  shown += wave * 0.8;
  if (gl_VertexID == uHover) { shown = max(shown, 0.9) + 0.8; flash += 0.35; }
  vGlow = shown * depth * (1.0 + flash * 2.5);
  vColor = mix(aColor, vec3(1.0), min(1.0, flash * 0.6 + wave * 0.25));
  // Twice as close is not twice as large: the points come apart instead of melting into each other.
  float grown = close <= 1.0 ? close : pow(close, 0.5);
  gl_PointSize = max(1.0, aInfo.x * (1.0 + flash * 1.4 + min(1.4, max(0.0, shown - 1.0) * 0.45)) * uScale / uReach * grown);
  vForm = vec3(gl_PointSize * 0.5, aCrowd.z, gl_VertexID < uNodes ? 1.0 : 0.0);
  if (shown <= 0.002) gl_Position = vec4(2.0, 2.0, 2.0, 1.0);
}`;
const POINT_FS = `#version 300 es
precision highp float; in vec3 vColor; in float vGlow; flat in vec3 vForm; uniform float uPitch; out vec4 o;
void main() {
  vec2 q = gl_PointCoord * 2.0 - 1.0; float d = dot(q, q); if (d > 1.0) discard;
  float body = smoothstep(0.32, 0.05, d) + 0.35 * exp(-d * 4.5) * (1.0 - d);
  // Large enough to have a form: a disc with an edge one pixel wide, and around it a ring that is closed as far as the value goes.
  float wide = vForm.x / uPitch;
  float form = smoothstep(4.0, 8.0, wide);
  if (form > 0.0) {
    float r = sqrt(d) * vForm.x;
    float disc = 1.0 - smoothstep(-0.6, 0.6, r - vForm.x * 0.34);
    float line = 1.0 - smoothstep(0.0, 0.75, abs(r - vForm.x * 0.72) - 0.4 * uPitch);
    float turn = atan(q.x, -q.y) / 6.28319; turn += step(turn, 0.0);
    float ring = line * mix(turn < vForm.y ? 0.85 : 0.13, 0.55, vForm.z) * smoothstep(7.0, 11.0, wide);
    body = mix(body, disc * 0.95 + ring + 0.1 * exp(-d * 5.0) * (1.0 - d), form);
  }
  o = vec4(vColor * vGlow * body, 1.0);
}`;
const LINE_VS = `#version 300 es
${COMET}
layout(location=0) in vec3 aFrom; layout(location=1) in vec3 aTo; layout(location=2) in vec3 aColor;
layout(location=3) in vec2 aInfo; // state, time
uniform mat4 uView; uniform mat4 uProj; uniform float uMix, uClock, uNow, uFrom, uGrow, uLive, uFade, uPingA; uniform vec4 uPing; out vec3 vColor;
void main() {
  float m = uMix * uMix * (3.0 - 2.0 * uMix);
  vec3 p = mix(aFrom, aTo, m); vec4 v = uView * vec4(p, 1.0); gl_Position = uProj * v;
  float wave = (distance(p, uPing.xyz) - uPing.w) / 0.17; wave = exp(-wave * wave) * uPingA;
  float pulse = exp(-pow((fract(aInfo.y - uClock * 0.045) - 0.5) * 22.0, 2.0)) * uLive;
  // Along the line of a chosen driver: a head with a tail, once through the career.
  float behind = COMET - aInfo.y;
  float comet = step(1.8, aInfo.x) * uLive * (behind >= 0.0 ? exp(-behind * 26.0) : exp(behind * 500.0));
  float on = uNow <= 1.0 && (aInfo.y > uNow || aInfo.y < uFrom) ? 0.0 : 1.0;
  float d = uGrow - 0.12 - aInfo.y;
  if (uGrow < 1.2) on *= d < 0.0 ? 0.0 : 1.0 + 5.0 * exp(-d * 30.0);
  vColor = aColor * aInfo.x * on * uFade * (0.20 + pulse * 0.9 + wave * 0.7 + comet * 2.4) * clamp(1.6 - (-v.z) * 0.22, 0.3, 1.2) * smoothstep(0.05, 0.5, -v.z);
}`;
const LINE_FS = `#version 300 es
precision highp float; in vec3 vColor; out vec4 o; void main() { o = vec4(vColor, 1.0); }`;
const QUAD_VS = `#version 300 es
out vec2 uv; void main() { uv = vec2((gl_VertexID << 1) & 2, gl_VertexID & 2); gl_Position = vec4(uv * 2.0 - 1.0, 0.0, 1.0); }`;
const BLUR_FS = `#version 300 es
precision highp float; in vec2 uv; uniform sampler2D uTex; uniform vec2 uStep; out vec4 o;
void main() {
  vec3 c = texture(uTex, uv).rgb * 0.227;
  c += (texture(uTex, uv + uStep * 1.385).rgb + texture(uTex, uv - uStep * 1.385).rgb) * 0.316;
  c += (texture(uTex, uv + uStep * 3.231).rgb + texture(uTex, uv - uStep * 3.231).rgb) * 0.0703;
  o = vec4(c, 1.0);
}`;
const FINAL_FS = `#version 300 es
precision highp float; in vec2 uv; uniform sampler2D uTex, uBloomA, uBloomB; uniform vec3 uBg; uniform float uBloom, uPaper, uScan, uPitch; out vec4 o;
void main() {
  vec3 c = texture(uTex, uv).rgb;
  c += (texture(uBloomA, uv).rgb * 0.75 + texture(uBloomB, uv).rgb * 1.1) * uBloom;
  float line = step(0.5, fract(gl_FragCoord.y / (3.0 * uPitch)));
  if (uPaper > 0.5) { // light look: the same light, taken away from white paper
    float l = max(c.r, max(c.g, c.b)); vec3 hue = c / max(l, 0.001);
    o = vec4(uBg * exp(-(vec3(1.12) - hue * 0.55) * l * 1.5) * (1.0 - 0.07 * uScan * line), 1.0); return;
  }
  vec3 lit = 1.0 - exp(-c * 1.35);
  vec2 q = uv - 0.5; float vig = 1.0 - dot(q, q) * 0.55;
  o = vec4((uBg * vig + lit * (1.0 - uBg)) * (1.0 - 0.45 * uScan * line), 1.0);
}`;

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
  reactor: { yaw: 0.5, pitch: 0.42, dist: 4.9, target: [0, 0, 0] },
  vortex: { yaw: 0.4, pitch: -0.2, dist: 5.4, target: [0, 0, 0] },
  cortex: { yaw: 0.2, pitch: 0.18, dist: 4.1, target: [0, 0, 0] },
  helix: { yaw: 0.6, pitch: 0.12, dist: 4.7, target: [0, 0, 0] },
  globe: { yaw: 0.25, pitch: -0.5, dist: 5, target: [0, 0, 0] },
  wall: { yaw: 0, pitch: 0, dist: 5.4, target: [-0.06, 0, 0] },
  city: { yaw: 0.6, pitch: -0.42, dist: 5.3, target: [0, -0.2, 0] },
  dial: { yaw: 0, pitch: -1.2, dist: 6.7, target: [0, 0, 0] },
  ridge: { yaw: 0.36, pitch: -0.52, dist: 5.4, target: [0.12, -0.2, 0.16] },
  space: { yaw: 0.62, pitch: -0.28, dist: 6.3, target: [0, -0.05, 0] },
  collider: { yaw: 0.72, pitch: -0.24, dist: 6.2, target: [0, 0, 0] },
  archive: { yaw: 0, pitch: 0.2, dist: 4.2, target: [0, 0, 0] },
};
/** Shapes that are read from one side: they are turned to it and do not turn on their own. */
export const FRONT: ReadonlySet<FormationId> = new Set(["wall", "dial", "ridge"]);
/** Shapes in which the lines of the constructors mean something. */
export const FIELD_LINES: ReadonlySet<FormationId> = new Set(["reactor", "city", "collider"]);
const FOV = 0.72;
/** How strong the lines are drawn where they would cover the points. */
const FADE: Partial<Record<FormationId, number>> = { archive: 0, cortex: 0.4, globe: 0.7, space: 0.75, ridge: 1.7 };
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

export type Renderer = ReturnType<typeof createRenderer>;

/** Null when the browser has no WebGL 2; the panels then work without the picture. */
export function createRenderer(canvas: HTMLCanvasElement, layout: Layout, start: FormationId, theme: CoreTheme, hooks: { frame: () => void; quality?: (q: Quality) => void }) {
  const gl = canvas.getContext("webgl2", { antialias: false, alpha: false, powerPreference: "high-performance" });
  if (!gl) return null;
  const floats = !!gl.getExtension("EXT_color_buffer_float") || !!gl.getExtension("EXT_color_buffer_half_float");
  const program = (vs: string, fs: string) => {
    const p = gl.createProgram()!;
    for (const [type, src] of [[gl.VERTEX_SHADER, vs], [gl.FRAGMENT_SHADER, fs]] as const) {
      const s = gl.createShader(type)!;
      gl.shaderSource(s, src);
      gl.compileShader(s);
      if (!gl.getShaderParameter(s, gl.COMPILE_STATUS) && !gl.isContextLost()) throw new Error(gl.getShaderInfoLog(s) ?? "shader");
      gl.attachShader(p, s);
      gl.deleteShader(s);
    }
    gl.linkProgram(p);
    const at = new Map<string, WebGLUniformLocation | null>();
    return { p, u: (n: string) => at.get(n) ?? (at.set(n, gl.getUniformLocation(p, n)), at.get(n)!) };
  };
  const points = program(POINT_VS, POINT_FS);
  const lines = program(LINE_VS, LINE_FS);
  const blur = program(QUAD_VS, BLUR_FS);
  const final = program(QUAD_VS, FINAL_FS);

  const { count, threads } = layout;
  const cluster = new Float32Array(count * 3);
  for (let i = 0; i < count * 3; i++) cluster[i] = Math.sin(i * 12.9898) * 0.04;
  let origin: Float32Array = cluster;
  let to = layout.positions[start];
  let mix = 0;
  const colors = new Float32Array(count * 3).fill(1);
  const info = new Float32Array(count * 4);
  const goal = new Float32Array(count).fill(1);
  const lineColors = new Float32Array(threads.count * 3).fill(1);
  const lineInfo = new Float32Array(threads.count * 2);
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
  const lineVao = vao([[lb.from, 3], [lb.to, 3], [lb.color, 3], [lb.info, 2]]);
  const quadVao = gl.createVertexArray()!;

  type Target = { tex: WebGLTexture; fb: WebGLFramebuffer; w: number; h: number };
  let targets: Target[] = [];
  const target = (w: number, h: number): Target => {
    const tex = gl.createTexture()!;
    gl.bindTexture(gl.TEXTURE_2D, tex);
    gl.texImage2D(gl.TEXTURE_2D, 0, floats ? gl.RGBA16F : gl.RGBA8, w, h, 0, gl.RGBA, floats ? gl.HALF_FLOAT : gl.UNSIGNED_BYTE, null);
    for (const [k, v] of [[gl.TEXTURE_MIN_FILTER, gl.LINEAR], [gl.TEXTURE_MAG_FILTER, gl.LINEAR], [gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE], [gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE]]) gl.texParameteri(gl.TEXTURE_2D, k, v);
    const fb = gl.createFramebuffer()!;
    gl.bindFramebuffer(gl.FRAMEBUFFER, fb);
    gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, tex, 0);
    return { tex, fb, w, h };
  };

  /** The scene is drawn with four samples per pixel, so that a thin line is a line and not a stair. */
  const samples = floats ? Math.min(4, Math.max(0, ...(gl.getInternalformatParameter(gl.RENDERBUFFER, gl.RGBA16F, gl.SAMPLES) as Int32Array | null ?? []))) : 0;
  type Smooth = { rb: WebGLRenderbuffer; fb: WebGLFramebuffer };
  let smooth: Smooth | null = null;
  const smoothTarget = (w: number, h: number): Smooth | null => {
    if (samples < 2) return null;
    const rb = gl.createRenderbuffer()!;
    gl.bindRenderbuffer(gl.RENDERBUFFER, rb);
    gl.renderbufferStorageMultisample(gl.RENDERBUFFER, samples, gl.RGBA16F, w, h);
    const fb = gl.createFramebuffer()!;
    gl.bindFramebuffer(gl.FRAMEBUFFER, fb);
    gl.framebufferRenderbuffer(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.RENDERBUFFER, rb);
    if (gl.checkFramebufferStatus(gl.FRAMEBUFFER) === gl.FRAMEBUFFER_COMPLETE) return { rb, fb };
    gl.deleteRenderbuffer(rb);
    gl.deleteFramebuffer(fb);
    return null;
  };
  const drop = () => {
    for (const t of targets) {
      gl.deleteTexture(t.tex);
      gl.deleteFramebuffer(t.fb);
    }
    if (smooth) {
      gl.deleteRenderbuffer(smooth.rb);
      gl.deleteFramebuffer(smooth.fb);
    }
    [targets, smooth] = [[], null];
  };

  let width = 1;
  let height = 1;
  const sharpest = Math.min(2, window.devicePixelRatio || 1);
  /** From the best picture to the cheapest: smooth lines go first, then pixels beyond one per point of the window, then the spread light. */
  const LEVELS: { scale: number; smooth: boolean; bloom: boolean }[] = [
    { scale: sharpest, smooth: true, bloom: true },
    { scale: sharpest, smooth: false, bloom: true },
    ...(sharpest > 1 ? [{ scale: Math.max(1, sharpest * 0.7), smooth: false, bloom: true }, { scale: 1, smooth: false, bloom: true }] : []),
    { scale: Math.min(1, sharpest), smooth: false, bloom: false },
    { scale: Math.min(1, sharpest) * 0.7, smooth: false, bloom: false },
  ];
  let level = 0;
  let { scale, bloom } = LEVELS[0];
  const setLevel = (to: number) => {
    level = Math.min(LEVELS.length - 1, Math.max(0, to));
    ({ scale, bloom } = LEVELS[level]);
    fit();
  };
  /** Makes the canvas and everything that is drawn into as large as the window asks for. */
  const fit = () => {
    const r = canvas.getBoundingClientRect();
    width = Math.max(1, r.width);
    height = Math.max(1, r.height);
    const w = Math.max(2, Math.round(width * scale));
    const h = Math.max(2, Math.round(height * scale));
    canvas.width = w;
    canvas.height = h;
    drop();
    const [hw, hh, qw, qh] = [w >> 1, h >> 1, w >> 3, h >> 3].map((x) => Math.max(1, x));
    targets = [target(w, h), target(hw, hh), target(hw, hh), target(qw, qh), target(qw, qh)];
    if (LEVELS[level].smooth || held) smooth = smoothTarget(w, h);
  };

  // --- camera -----------------------------------------------------------------------------------------------
  const cam: Camera = { ...HOME[start], target: [0, 0, 0] };
  const want: Camera = { ...HOME[start], target: [0, 0, 0] };
  /** Share of the width and height that panels leave free, so the Core sits in the middle of it. */
  let shift: [number, number] = [0, 0];
  let room = 1;
  const stand = { x: 0, y: 0, room: 1 };
  let view: Mat = new Float32Array(16);
  let proj: Mat = new Float32Array(16);
  let both: Mat = new Float32Array(16);
  const matrices = () => {
    const [cy, sy, cp, sp] = [Math.cos(cam.yaw), Math.sin(cam.yaw), Math.cos(cam.pitch), Math.sin(cam.pitch)];
    const [tx, ty, tz] = cam.target;
    // Rows of the rotation: yaw about y, then pitch about x.
    const X = [cy, 0, -sy];
    const Y = [sp * sy, cp, sp * cy];
    const Z = [cp * sy, -sp, cp * cy];
    const dot = (a: number[]) => a[0] * tx + a[1] * ty + a[2] * tz;
    view = new Float32Array([X[0], Y[0], Z[0], 0, X[1], Y[1], Z[1], 0, X[2], Y[2], Z[2], 0, -dot(X), -dot(Y), -dot(Z) - cam.dist, 1]);
    const aspect = width / height;
    // On a narrow window the width decides how far the view reaches.
    const f = (1 / Math.tan(FOV / 2)) * Math.min(1, aspect / 0.95) * room;
    proj = new Float32Array([f / aspect, 0, 0, 0, 0, f, 0, 0, -shift[0], -shift[1], -1.002, -1, 0, 0, -0.2002, 0]);
    both = mul(proj, view);
  };

  // --- loop -------------------------------------------------------------------------------------------------
  let now = 2;
  let from = 0;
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
  let slow = 0;
  let quick = 0;
  let frames = 0;
  /** Seconds of good frames before a better picture is tried again; longer each time it did not last. */
  let patience = 5;
  let raised = -1e9;
  let resting: ReturnType<typeof setTimeout> | undefined;
  /** The picture stands still and was drawn once as sharp as it can be. */
  let held = false;
  let waveAt: [number, number, number] = [0, 0, 0];
  let waveR = 9;
  let waveA = 0;
  let beat = 0;
  let hover = -1;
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
      ({ scale, bloom } = LEVELS[0]);
      fit();
      draw();
      hooks.frame();
    }, 260);
  };
  const near = (a: number, z: number) => Math.abs(a - z) < 0.0005;

  function tick(at: number) {
    raf = 0;
    if (!alive || gl!.isContextLost()) return;
    const dt = last ? Math.min(0.1, (at - last) / 1000) : 0.016;
    if (last) {
      // Slow frames in a row take the picture down a level; seconds of good ones bring it back up.
      const long = at - last > 34;
      slow = long ? slow + 1 : Math.max(0, slow - 1);
      quick = long ? 0 : quick + (at - last) / 1000;
      if (++frames > 20 && slow > 24 && level < LEVELS.length - 1) {
        if (at - raised < 8000) patience = Math.min(240, patience * 3);
        slow = quick = 0;
        setLevel(level + 1);
        hooks.quality?.("reduced");
      } else if (level > 0 && quick > patience) {
        slow = quick = 0;
        raised = at;
        setLevel(level - 1);
        if (!level) hooks.quality?.("full");
      }
    }
    last = at;
    clock += live && !calm ? dt : 0;
    // Close to something the turning would carry it out of view.
    if (live && spin && !calm) want.yaw += dt * 0.045 * tuning.turn * Math.min(1, Math.max(0, want.dist / HOME[current].dist - 0.35) / 0.4);
    const k = live ? 1 - Math.exp(-dt * 6) : 1;
    shift = [shift[0] + (stand.x - shift[0]) * k, shift[1] + (stand.y - shift[1]) * k];
    room += (stand.room - room) * k;
    // Now and then a faint wave leaves the middle, as long as nothing is chosen.
    if (live && !calm && waveR > 6 && spin && (beat += dt) > 7) [waveAt, waveR, waveA, beat] = [[0, 0, 0], 0, 0.3, 0];
    if (waveR <= 6) waveR = live ? waveR + dt * (1.5 + waveR * 0.5) : 9;
    cam.yaw += (want.yaw - cam.yaw) * k;
    cam.pitch += (want.pitch - cam.pitch) * k;
    cam.dist += (want.dist - cam.dist) * k;
    for (const i of [0, 1, 2]) cam.target[i] += (want.target[i] - cam.target[i]) * k;
    mix = live ? Math.min(1, mix + dt / 1.5) : 1;
    if (grow < growTo) grow = live ? Math.min(growTo, grow + dt * growing) : growTo;
    const fadeTo = FADE[current] ?? 1;
    threadFade += (fadeTo - threadFade) * k;
    if (settle > 0) {
      settle = live ? Math.max(0, settle - dt) : 0;
      since += dt;
      const e = settle > 0 ? 1 - Math.exp(-dt * 9) : 1;
      for (let i = 0; i < count; i++) if (!waits || waits[i] <= since || e === 1) info[i * 4 + 1] += (goal[i] - info[i * 4 + 1]) * e;
      write(b.info, info);
    }
    draw();
    hooks.frame();
    const still = mix >= 1 && grow >= growTo && settle <= 0 && (waveR > 6 || !live) && near(shift[0], stand.x) && near(shift[1], stand.y) && near(room, stand.room) && near(cam.yaw, want.yaw) && near(cam.pitch, want.pitch) && near(cam.dist, want.dist) && near(cam.target[0], want.target[0]) && near(cam.target[1], want.target[1]) && near(cam.target[2], want.target[2]);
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
    gl.uniform1f(p.u("uGrow"), grow);
    gl.uniform1f(p.u("uLive"), live && !calm ? 1 : 0);
    gl.uniform4f(p.u("uPing"), ...waveAt, waveR);
    gl.uniform1f(p.u("uPingA"), waveA * Math.max(0, 1 - waveR / 5));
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
  function draw() {
    if (!targets.length) return;
    matrices();
    const [scene, a1, a2, b1, b2] = targets;
    gl!.bindFramebuffer(gl!.FRAMEBUFFER, smooth?.fb ?? scene.fb);
    gl!.viewport(0, 0, scene.w, scene.h);
    gl!.clearColor(0, 0, 0, 1);
    gl!.clear(gl!.COLOR_BUFFER_BIT);
    gl!.enable(gl!.BLEND);
    gl!.blendFunc(gl!.ONE, gl!.ONE);
    if (threads.count) {
      common(lines);
      gl!.uniform1f(lines.u("uFade"), threadFade * tuning.lines);
      gl!.bindVertexArray(lineVao);
      gl!.drawArrays(gl!.LINES, 0, threads.count);
    }
    common(points);
    gl!.uniform1f(points.u("uReach"), HOME[current].dist);
    gl!.uniform1f(points.u("uPitch"), scale);
    gl!.uniform1i(points.u("uNodes"), layout.nodeCount);
    gl!.uniform1i(points.u("uHover"), hover);
    gl!.uniform1f(points.u("uScale"), (Math.min(width, height * 1.4) / 900) * scale * 4 * tuning.size);
    gl!.bindVertexArray(pointVao);
    gl!.drawArrays(gl!.POINTS, 0, count);
    gl!.disable(gl!.BLEND);
    if (smooth) {
      gl!.bindFramebuffer(gl!.READ_FRAMEBUFFER, smooth.fb);
      gl!.bindFramebuffer(gl!.DRAW_FRAMEBUFFER, scene.fb);
      gl!.blitFramebuffer(0, 0, scene.w, scene.h, 0, 0, scene.w, scene.h, gl!.COLOR_BUFFER_BIT, gl!.NEAREST);
    }
    gl!.bindVertexArray(quadVao);
    const tri = () => gl!.drawArrays(gl!.TRIANGLES, 0, 3);
    if (bloom) {
      pass(blur, a1, scene.tex, [1 / a1.w, 0]); tri();
      pass(blur, a2, a1.tex, [0, 1 / a1.h]); tri();
      pass(blur, b1, a2.tex, [1 / b1.w, 0]); tri();
      pass(blur, b2, b1.tex, [0, 1 / b1.h]); tri();
      pass(blur, b1, b2.tex, [2 / b1.w, 0]); tri();
      pass(blur, b2, b1.tex, [0, 2 / b1.h]); tri();
    }
    pass(final, null, scene.tex);
    gl!.activeTexture(gl!.TEXTURE1);
    gl!.bindTexture(gl!.TEXTURE_2D, a2.tex);
    gl!.uniform1i(final.u("uBloomA"), 1);
    gl!.activeTexture(gl!.TEXTURE2);
    gl!.bindTexture(gl!.TEXTURE_2D, b2.tex);
    gl!.uniform1i(final.u("uBloomB"), 2);
    // Closer in, the spread light would lie over the edges like fog.
    gl!.uniform1f(final.u("uBloom"), bloom ? tuning.glow * (1 - 0.6 * nearness()) : 0);
    gl!.uniform1f(final.u("uPaper"), look.light ? 1 : 0);
    gl!.uniform1f(final.u("uScan"), tuning.scan);
    gl!.uniform1f(final.u("uPitch"), scale);
    gl!.uniform3f(final.u("uBg"), ...look.bg);
    tri();
  }

  /** 0 at the usual distance of a shape, 1 when the camera is five times as close. */
  function nearness() {
    return Math.min(1, Math.max(0, HOME[current].dist / cam.dist - 1.2) / 3.8);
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
    [waveAt, waveR, waveA, beat] = [at, 0, strength, 0];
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
      if (goal[i] < 0.05 || !inTime(i)) continue;
      const s = projectAt(to[i * 3], to[i * 3 + 1], to[i * 3 + 2]);
      if (!s || s[2] < 0.12) continue;
      const d = Math.hypot(s[0] - x, s[1] - y) * (i < layout.nodeCount ? 0.6 : 1) * (goal[i] > 1 ? 0.5 : 1) + s[2] * 4;
      if (d < score) [best, score] = [i, d];
    }
    let p: [number, number, number];
    if (best >= 0) p = [to[best * 3], to[best * 3 + 1], to[best * 3 + 2]];
    else {
      // Nothing there: the place in the plane of the middle of the view.
      const f = proj[5];
      const [cy, sy, cp, sp] = [Math.cos(cam.yaw), Math.sin(cam.yaw), Math.cos(cam.pitch), Math.sin(cam.pitch)];
      const [h, v] = [(((x / width) * 2 - 1 - shift[0]) * cam.dist * (width / height)) / f, ((1 - (y / height) * 2 - shift[1]) * cam.dist) / f];
      p = [cam.target[0] + h * cy + v * sp * sy, cam.target[1] + v * cp, cam.target[2] - h * sy + v * sp * cy];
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
        if (FRONT.has(id) || id === "city" || id === "space") want.yaw = Math.round((want.yaw - HOME[id].yaw) / (2 * Math.PI)) * 2 * Math.PI + HOME[id].yaw;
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
    /** How bright each point and thread is: 0 hidden, about 0.1 in the background, 1 as it is, 2 lit. `wait`: seconds before each point follows. */
    light(state: Float32Array, thread: Float32Array, wait: Float32Array | null = null) {
      goal.set(state);
      waits = live ? wait : null;
      since = 0;
      settle = 0.7 + (waits ? waits.reduce((a, x) => Math.max(a, x), 0) : 0);
      for (let i = 0; i < threads.count; i++) lineInfo[i * 2] = thread[i];
      write(lb.info, lineInfo);
      wake();
    },
    /** 0 to 1: hides what happened later, and what happened before `since`. Above 1: everything. */
    until(t: number, since = 0) {
      now = t;
      from = since;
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
    /** Draws one frame at a given sharpness and hands the canvas over while it still holds it. */
    still(sharpness: number, take: (c: HTMLCanvasElement) => void) {
      const was = [scale, bloom, held] as const;
      [scale, bloom, held] = [sharpness, true, true];
      fit();
      draw();
      take(canvas);
      [scale, bloom, held] = was;
      fit();
      draw();
    },
    /** Comes closer (below 1) or steps back. Under a pointer the place it points at stays where it is; stepping back leads to the middle again. */
    zoom(f: number, x?: number, y?: number) {
      const far = HOME[current];
      const dist = Math.min(far.dist * 1.7, Math.max(0.24, want.dist * f));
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
    wave: (i: number, strength = 1) => wave(i < 0 ? [0, 0, 0] : [to[i * 3], to[i * 3 + 1], to[i * 3 + 2]], strength),
    /** The point under the pointer or named by a list, drawn larger. */
    hover(i: number) {
      if (i === hover) return;
      hover = i;
      wake();
    },
    /** What stands in the window: how many points, from when to when, and those nearest to a place, things first. */
    sight(x: number, y: number, most: number): { seen: number; from: number; to: number; near: number[] } {
      let [seen, lo, hi] = [0, 2, -1];
      const best: [number, number][] = [];
      const reach = cam.dist * 1.9;
      for (let i = 0; i < count; i++) {
        if (goal[i] < 0.3 || !inTime(i)) continue;
        const j = i * 3;
        const s = projectAt(to[j], to[j + 1], to[j + 2]);
        if (!s || s[0] < 0 || s[1] < 0 || s[0] > width || s[1] > height) continue;
        seen++;
        const t = layout.time[i];
        if (t >= 0) [lo, hi] = [Math.min(lo, t), Math.max(hi, t)];
        if (s[2] < 0.1 || s[2] > reach) continue;
        const d = (Math.hypot(s[0] - x, s[1] - y) + s[2] * 60) * (i < layout.nodeCount ? 0.55 : 1) - Math.min(1, goal[i] - 1) * 60;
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
      if (!frames) [shift, room] = [[x, y], scale];
      wake();
    },
    visible: (i: number) => goal[i] > 0.05 && inTime(i),
    lit: (i: number) => goal[i],
    /** The point under the pointer: nodes win over records that are as close. */
    pick(x: number, y: number, reach = 11): number {
      let best = -1;
      let score = reach * reach;
      for (let i = 0; i < count; i++) {
        // While something is chosen the rest is dark: things can still be reached there, records cannot.
        if (goal[i] < (i < layout.nodeCount ? 0.05 : 0.3) || !inTime(i)) continue;
        const j = i * 3;
        const s = projectAt(to[j], to[j + 1], to[j + 2]);
        if (!s) continue;
        const d = ((s[0] - x) ** 2 + (s[1] - y) ** 2) * (i < layout.nodeCount ? 0.25 : 1) + s[2] * 0.8 - (goal[i] > 1 ? 12 : 0) + (goal[i] < 0.3 ? 30 : 0);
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
        if (goal[i] < 0.3 || !inTime(i)) continue;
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
      for (const v of [pointVao, lineVao, quadVao]) gl.deleteVertexArray(v);
      for (const p of [points, lines, blur, final]) gl.deleteProgram(p.p);
    },
  };
}
