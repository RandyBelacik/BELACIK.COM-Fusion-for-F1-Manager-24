import type { FormationId, Layout } from "@/lib/core/layout";

/**
 * Draws the Core with plain WebGL 2: one glowing point per record, threads for the seasons of the drivers, light added up
 * and spread by a blur, so dense places burn brighter. No library. Everything a point means (place, colour, size) is
 * decided outside; this file only moves and lights it.
 */
export type CoreTheme = { light: boolean; bg: [number, number, number] };
export type Quality = "full" | "reduced";

const POINT_VS = `#version 300 es
layout(location=0) in vec3 aFrom; layout(location=1) in vec3 aTo; layout(location=2) in vec3 aColor;
layout(location=3) in vec4 aInfo; // size, state, time, seed
layout(location=4) in vec2 aCrowd; // how much light a point keeps among its neighbours, in the last shape and in this one
uniform mat4 uView; uniform mat4 uProj; uniform float uMix, uClock, uNow, uFrom, uGrow, uScale, uLive;
out vec3 vColor; out float vGlow;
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
  p += vec3(sin(uClock * 0.6 + aInfo.w * 40.0), cos(uClock * 0.5 + aInfo.w * 70.0), sin(uClock * 0.4 + aInfo.w * 90.0)) * 0.004 * uLive;
  vec4 v = uView * vec4(p, 1.0);
  gl_Position = uProj * v;
  float shown = aInfo.y;
  float flash = 0.0;
  if (uNow <= 1.0 && aInfo.z >= 0.0) {
    float d = uNow - aInfo.z;
    if (d < 0.0 || aInfo.z < uFrom) shown *= 0.0; else if (uNow < 1.0) flash = exp(-d * 60.0);
  }
  if (uGrow < 1.2) { float d = uGrow - (aInfo.z >= 0.0 ? aInfo.z : aInfo.w); shown *= born; flash = max(flash, d > 0.1 ? exp(-(d - 0.1) * 26.0) : 0.35 * born); }
  float depth = clamp(1.6 - (-v.z) * 0.22, 0.35, 1.25);
  shown *= mix(mix(aCrowd.x, aCrowd.y, m), 1.0, clamp(shown - 1.0, 0.0, 1.0));
  vGlow = shown * depth * (1.0 + flash * 2.5);
  vColor = mix(aColor, vec3(1.0), flash * 0.6);
  gl_PointSize = max(1.0, aInfo.x * (1.0 + flash * 1.4 + max(0.0, shown - 1.0) * 0.45) * uScale / max(0.2, -v.z));
  if (shown <= 0.002) gl_Position = vec4(2.0, 2.0, 2.0, 1.0);
}`;
const POINT_FS = `#version 300 es
precision highp float; in vec3 vColor; in float vGlow; out vec4 o;
void main() {
  vec2 q = gl_PointCoord * 2.0 - 1.0; float d = dot(q, q); if (d > 1.0) discard;
  float body = smoothstep(0.32, 0.05, d) + 0.35 * exp(-d * 4.5) * (1.0 - d);
  o = vec4(vColor * vGlow * body, 1.0);
}`;
const LINE_VS = `#version 300 es
layout(location=0) in vec3 aFrom; layout(location=1) in vec3 aTo; layout(location=2) in vec3 aColor;
layout(location=3) in vec2 aInfo; // state, time
uniform mat4 uView; uniform mat4 uProj; uniform float uMix, uClock, uNow, uFrom, uGrow, uLive, uFade; out vec3 vColor;
void main() {
  float m = uMix * uMix * (3.0 - 2.0 * uMix);
  vec4 v = uView * vec4(mix(aFrom, aTo, m), 1.0); gl_Position = uProj * v;
  float pulse = exp(-pow((fract(aInfo.y - uClock * 0.045) - 0.5) * 22.0, 2.0)) * uLive;
  float on = uNow <= 1.0 && (aInfo.y > uNow || aInfo.y < uFrom) ? 0.0 : 1.0;
  float d = uGrow - 0.12 - aInfo.y;
  if (uGrow < 1.2) on *= d < 0.0 ? 0.0 : 1.0 + 5.0 * exp(-d * 30.0);
  vColor = aColor * aInfo.x * on * uFade * (0.20 + pulse * 0.9) * clamp(1.6 - (-v.z) * 0.22, 0.3, 1.2);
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
  archive: { yaw: 0, pitch: 0.2, dist: 4.2, target: [0, 0, 0] },
};
/** Shapes that are read from one side: they are turned to it and do not turn on their own. */
export const FRONT: ReadonlySet<FormationId> = new Set(["wall", "dial", "ridge"]);
/** Shapes in which the lines of the constructors mean something. */
export const FIELD_LINES: ReadonlySet<FormationId> = new Set(["reactor", "city"]);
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
  const share = new Float32Array(count * 2);
  crowdOf(start).forEach((v, i) => share.fill(v, i * 2, i * 2 + 2));
  const b = { from: buffer(origin), to: buffer(to), color: buffer(colors), info: buffer(info), share: buffer(share) };
  const zero = new Float32Array(threads.count * 3);
  let lineFrom: Float32Array = zero;
  let lineTo = threads.positions[start];
  const lb = { from: buffer(lineFrom), to: buffer(lineTo), color: buffer(lineColors), info: buffer(lineInfo) };
  const pointVao = vao([[b.from, 3], [b.to, 3], [b.color, 3], [b.info, 4], [b.share, 2]]);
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

  let width = 1;
  let height = 1;
  let scale = Math.min(2, window.devicePixelRatio || 1);
  let bloom = true;
  const resize = () => {
    const r = canvas.getBoundingClientRect();
    width = Math.max(1, r.width);
    height = Math.max(1, r.height);
    const w = Math.max(2, Math.round(width * scale));
    const h = Math.max(2, Math.round(height * scale));
    canvas.width = w;
    canvas.height = h;
    for (const t of targets) {
      gl.deleteTexture(t.tex);
      gl.deleteFramebuffer(t.fb);
    }
    const [hw, hh, qw, qh] = [w >> 1, h >> 1, w >> 3, h >> 3].map((x) => Math.max(1, x));
    targets = [target(w, h), target(hw, hh), target(hw, hh), target(qw, qh), target(qw, qh)];
    wake();
  };

  // --- camera -----------------------------------------------------------------------------------------------
  const cam: Camera = { ...HOME[start], target: [0, 0, 0] };
  const want: Camera = { ...HOME[start], target: [0, 0, 0] };
  /** Share of the width and height that panels leave free, so the Core sits in the middle of it. */
  let shift: [number, number] = [0, 0];
  let room = 1;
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
  let slow = 0;
  let frames = 0;
  let threadFade = FADE[start] ?? 1;
  let look = theme;
  let current = start;
  let alive = true;
  const wake = () => {
    if (alive && !raf && !document.hidden) {
      last = 0;
      raf = requestAnimationFrame(tick);
    }
  };
  const near = (a: number, z: number) => Math.abs(a - z) < 0.0005;

  function tick(at: number) {
    raf = 0;
    if (!alive || gl!.isContextLost()) return;
    const dt = last ? Math.min(0.1, (at - last) / 1000) : 0.016;
    if (last) {
      // Slow frames in a row: draw fewer pixels first, then without the spread light.
      slow = at - last > 34 ? slow + 1 : Math.max(0, slow - 1);
      if (++frames > 20 && slow > 24) {
        slow = 0;
        if (scale > 1) scale = Math.max(1, scale - 0.5);
        else if (bloom) bloom = false;
        else if (scale > 0.6) scale = 0.6;
        hooks.quality?.("reduced");
        resize();
      }
    }
    last = at;
    clock += live && !calm ? dt : 0;
    if (live && spin && !calm) want.yaw += dt * 0.045 * tuning.turn;
    const k = live ? 1 - Math.exp(-dt * 6) : 1;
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
      const e = settle > 0 ? 1 - Math.exp(-dt * 9) : 1;
      for (let i = 0; i < count; i++) info[i * 4 + 1] += (goal[i] - info[i * 4 + 1]) * e;
      write(b.info, info);
    }
    draw();
    hooks.frame();
    const still = mix >= 1 && grow >= growTo && settle <= 0 && near(cam.yaw, want.yaw) && near(cam.pitch, want.pitch) && near(cam.dist, want.dist) && near(cam.target[0], want.target[0]) && near(cam.target[1], want.target[1]) && near(cam.target[2], want.target[2]);
    if ((live && !calm) || !still) raf ||= requestAnimationFrame(tick);
    else last = 0;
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
    gl!.bindFramebuffer(gl!.FRAMEBUFFER, scene.fb);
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
    gl!.uniform1f(points.u("uScale"), (Math.min(width, height * 1.4) / 900) * scale * 4 * tuning.size);
    gl!.bindVertexArray(pointVao);
    gl!.drawArrays(gl!.POINTS, 0, count);
    gl!.disable(gl!.BLEND);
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
    gl!.uniform1f(final.u("uBloom"), bloom ? tuning.glow : 0);
    gl!.uniform1f(final.u("uPaper"), look.light ? 1 : 0);
    gl!.uniform1f(final.u("uScan"), tuning.scan);
    gl!.uniform1f(final.u("uPitch"), scale);
    gl!.uniform3f(final.u("uBg"), ...look.bg);
    tri();
  }

  const onVisible = () => wake();
  document.addEventListener("visibilitychange", onVisible);
  const onLost = (e: Event) => e.preventDefault();
  canvas.addEventListener("webglcontextlost", onLost);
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
        share[i * 2] += (share[i * 2 + 1] - share[i * 2]) * mix;
        share[i * 2 + 1] = next[i];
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
    /** How bright each point and thread is: 0 hidden, about 0.1 in the background, 1 as it is, 2 lit. */
    light(state: Float32Array, thread: Float32Array) {
      goal.set(state);
      settle = 0.7;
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
      const was = [scale, bloom] as const;
      [scale, bloom] = [sharpness, true];
      resize();
      draw();
      take(canvas);
      [scale, bloom] = was;
      resize();
      draw();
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
    shift(x: number, y: number, scale = 1) {
      shift = [x, y];
      room = scale;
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
      observer.disconnect();
      document.removeEventListener("visibilitychange", onVisible);
      canvas.removeEventListener("webglcontextlost", onLost);
      for (const t of targets) {
        gl.deleteTexture(t.tex);
        gl.deleteFramebuffer(t.fb);
      }
      for (const x of [...Object.values(b), ...Object.values(lb)]) gl.deleteBuffer(x);
      for (const v of [pointVao, lineVao, quadVao]) gl.deleteVertexArray(v);
      for (const p of [points, lines, blur, final]) gl.deleteProgram(p.p);
    },
  };
}
