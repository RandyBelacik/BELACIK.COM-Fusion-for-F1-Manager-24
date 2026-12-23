import type { Renderer } from "./gl";

/** Words that stand on a saved picture or video. */
export type Caption = { head: string; title: string; figure?: string; foot: string };

function words(ctx: CanvasRenderingContext2D, w: number, h: number, k: number, c: Caption, ink: { fg: string; mute: string; accent: string }) {
  const pad = 28 * k;
  ctx.textBaseline = "alphabetic";
  ctx.textAlign = "left";
  ctx.fillStyle = ink.mute;
  ctx.font = `${12 * k}px "JetBrains Mono", monospace`;
  ctx.fillText(c.foot, pad, h - pad);
  ctx.textAlign = "right";
  ctx.fillText("BELACIK.COM Fusion", w - pad, h - pad);
  ctx.textAlign = "left";
  let y = h - pad - 28 * k;
  if (c.figure) {
    ctx.fillStyle = ink.accent;
    ctx.font = `800 ${40 * k}px Archivo, sans-serif`;
    ctx.fillText(c.figure, pad, y, w - 2 * pad);
    y -= 46 * k;
  }
  ctx.fillStyle = ink.fg;
  ctx.font = `800 ${28 * k}px Archivo, sans-serif`;
  ctx.fillText(c.title, pad, y, w - 2 * pad);
  ctx.fillStyle = ink.accent;
  ctx.font = `${12 * k}px "JetBrains Mono", monospace`;
  ctx.fillText(c.head, pad, y - 34 * k, w - 2 * pad);
}

export const inkOf = (el: Element) => {
  const v = (k: string) => getComputedStyle(el).getPropertyValue(k).trim();
  return { fg: v("--color-fg"), mute: v("--color-fg-3"), accent: v("--color-accent"), bg: v("--color-bg") };
};

export function save(blob: Blob, name: string) {
  const a = document.createElement("a");
  a.href = URL.createObjectURL(blob);
  a.download = name;
  a.click();
  setTimeout(() => URL.revokeObjectURL(a.href), 10_000);
}

/** The picture without the panels, twice as sharp as the screen shows it, with its words. */
export function picture(r: NonNullable<Renderer>, caption: Caption, ink: ReturnType<typeof inkOf>, marks: (ctx: CanvasRenderingContext2D) => void): Promise<Blob | null> {
  const out = document.createElement("canvas");
  const { width } = r.size();
  // A graphics card limits how wide a picture may be.
  const k = Math.min(3, Math.max(2, 2880 / width), 8000 / width);
  r.still(k, (c) => {
    [out.width, out.height] = [c.width, c.height];
    const ctx = out.getContext("2d")!;
    ctx.drawImage(c, 0, 0);
    const over = document.createElement("canvas");
    [over.width, over.height] = [c.width, c.height];
    marks(over.getContext("2d")!);
    ctx.drawImage(over, 0, 0);
    words(ctx, c.width, c.height, k, caption, ink);
  });
  return new Promise((done) => out.toBlob(done, "image/png"));
}

const TYPES = ["video/mp4;codecs=avc1.42E01E", "video/webm;codecs=vp9", "video/webm;codecs=vp8", "video/webm"];
export const canRecord = () => typeof MediaRecorder !== "undefined" && typeof HTMLCanvasElement.prototype.captureStream === "function";
export type Recording = { frame: (gl: HTMLCanvasElement, marks: HTMLCanvasElement, caption: Caption) => void; stop: () => void };

/** Films the picture as it is drawn, with its words. The file never leaves the browser. */
export function film(size: { width: number; height: number }, ink: ReturnType<typeof inkOf>, done: (blob: Blob, end: string) => void): Recording | null {
  const type = TYPES.find((t) => MediaRecorder.isTypeSupported(t));
  if (!type) return null;
  const k = Math.min(1.5, 1920 / size.width);
  const out = document.createElement("canvas");
  // Encoders want even sides.
  [out.width, out.height] = [size.width, size.height].map((v) => Math.round((v * k) / 2) * 2);
  const ctx = out.getContext("2d")!;
  const rec = new MediaRecorder(out.captureStream(30), { mimeType: type, videoBitsPerSecond: 12_000_000 });
  const parts: Blob[] = [];
  rec.ondataavailable = (e) => void (e.data.size && parts.push(e.data));
  // A picture that is held still draws no frames of its own; the film still has to last as long as it was recorded.
  const beat = setInterval(() => ctx.drawImage(out, 0, 0), 100);
  rec.onstop = () => {
    clearInterval(beat);
    done(new Blob(parts, { type: type.split(";")[0] }), type.includes("mp4") ? "mp4" : "webm");
  };
  rec.start(500);
  return {
    frame(gl, marks, caption) {
      // The window may change while it is filmed: the picture keeps its proportions inside the frame.
      const z = Math.min(out.width / gl.width, out.height / gl.height);
      const [w, h] = [gl.width * z, gl.height * z];
      const [x, y] = [(out.width - w) / 2, (out.height - h) / 2];
      ctx.fillStyle = ink.bg;
      ctx.fillRect(0, 0, out.width, out.height);
      ctx.drawImage(gl, x, y, w, h);
      ctx.drawImage(marks, x, y, w, h);
      words(ctx, out.width, out.height, k, caption, ink);
    },
    stop: () => void (rec.state !== "inactive" && rec.stop()),
  };
}
