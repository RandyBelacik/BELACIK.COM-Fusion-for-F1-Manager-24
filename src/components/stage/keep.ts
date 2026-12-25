/** The picture of a page as a file: as it stands now, with the name of the page and what is read in it. Made in the browser, sent nowhere. */
export function keep(el: HTMLCanvasElement) {
  const text = (q: string) => document.querySelector(q)?.textContent?.trim() ?? "";
  const title = text("main h1") || document.title;
  const s = getComputedStyle(document.documentElement);
  const v = (k: string, d: string) => getComputedStyle(el).getPropertyValue(k).trim() || s.getPropertyValue(k).trim() || d;
  const out = document.createElement("canvas");
  const u = el.width / 100;
  const foot = Math.round(Math.max(9 * u, el.height * 0.1));
  [out.width, out.height] = [el.width, el.height + foot];
  const c = out.getContext("2d")!;
  c.fillStyle = v("--color-bg", "#07060a");
  c.fillRect(0, 0, out.width, out.height);
  c.drawImage(el, 0, 0);
  c.textBaseline = "middle";
  c.fillStyle = v("--color-fg", "#f5eff6");
  const sans = `${v("--font-ui", "Archivo")}, sans-serif`;
  const y = el.height + foot / 2;
  const right = "BELACIK.COM Fusion";
  c.font = `600 ${1.5 * u}px ${sans}`;
  c.textAlign = "right";
  c.globalAlpha = 0.7;
  c.fillText(right, out.width - 3 * u, y);
  const free = out.width - 9 * u - c.measureText(right).width;
  c.globalAlpha = 1;
  c.textAlign = "left";
  // The name of the page as large as fits beside the name of the site.
  const size = (px: number) => { c.font = `850 ${px}px ${sans}`; if ("fontStretch" in c) (c as unknown as { fontStretch: string }).fontStretch = "expanded"; return c.measureText(title).width; };
  size(Math.min(foot * 0.42, (foot * 0.42 * free) / Math.max(1, size(foot * 0.42))));
  c.fillText(title, 3 * u, y, free);
  out.toBlob((b) => {
    if (!b) return;
    const a = document.createElement("a");
    a.href = URL.createObjectURL(b);
    a.download = `fusion-${title.toLowerCase().normalize("NFKD").replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "") || "picture"}.png`;
    a.click();
    setTimeout(() => URL.revokeObjectURL(a.href), 10_000);
  });
}
