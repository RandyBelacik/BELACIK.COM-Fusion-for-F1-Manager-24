/**
 * Takes every picture of the public site and the README from a running instance that holds the demo career, so
 * that captures are never edited by hand and never show a real save.
 *
 *   npm run build && npm run db:seed-fixture && npm start
 *   npx tsx scripts/capture-screens.ts http://localhost:3000 <private link id> [file,globe]
 *
 * The last part names single captures to take again; the rest stays as it is.
 *
 * Needs Playwright with Chromium installed globally or in node_modules; it is not a dependency of the project.
 */
import { mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { createRequire } from "node:module";
import { tmpdir } from "node:os";
import { join } from "node:path";
import sharp from "sharp";
import { buildSyntheticDb, wrapAsGvas } from "../tests/helpers/synthetic-save";
import { VIEW_COOKIE } from "../src/lib/context";
import { resolveBuildInfo } from "./build-number.mjs";

type Shot = { path: string; size: [number, number]; phone: [number, number]; clip?: string; phoneClip?: boolean; readme?: string; /** Not shown on the site. */ readmeOnly?: boolean; /** Scrolled to this part of the page. */ from?: string; explorer?: boolean; /** A key pressed once the page stands. */ key?: string; /** The Core: wait until the shape stands. */ core?: boolean };
const SHOTS: Record<string, Shot> = {
  core: { path: "/core", size: [1440, 900], phone: [390, 700], readme: "core", readmeOnly: true, core: true },
  cortex: { path: "/core?form=cortex&node=driver", size: [1440, 900], phone: [390, 700], readme: "cortex", readmeOnly: true, core: true },
  vortex: { path: "/core?form=vortex&ask=most%20wins", size: [1440, 900], phone: [390, 700], readme: "vortex", readmeOnly: true, core: true },
  globe: { path: "/core?form=globe", size: [1440, 900], phone: [390, 700], readme: "globe", core: true },
  windows: { path: "/core?open=race%20control", size: [1440, 900], phone: [390, 700], readme: "windows", core: true },
  city: { path: "/core?form=city", size: [1440, 900], phone: [390, 700], readme: "city", readmeOnly: true, core: true },
  collider: { path: "/core?form=collider", size: [1440, 900], phone: [390, 700], readme: "collider", readmeOnly: true, core: true },
  crown: { path: "/core?form=crown", size: [1440, 900], phone: [390, 700], readme: "crown", readmeOnly: true, core: true },
  galaxy: { path: "/core?form=galaxy", size: [1440, 900], phone: [390, 700], readme: "galaxy", readmeOnly: true, core: true },
  bloom: { path: "/core?form=bloom", size: [1440, 900], phone: [390, 700], readme: "bloom", readmeOnly: true, core: true },
  sun: { path: "/core?form=sun", size: [1440, 900], phone: [390, 700], readme: "sun", readmeOnly: true, core: true },
  pyramid: { path: "/core?form=pyramid", size: [1440, 900], phone: [390, 700], readme: "pyramid", readmeOnly: true, core: true },
  shapes: { path: "/core", key: "v", size: [1440, 900], phone: [390, 700], readme: "shapes", readmeOnly: true, core: true },
  file: { path: "/core?form=wall&node=driver", size: [1440, 900], phone: [390, 700], readme: "file", core: true },
  arena: { path: "/core?duel=driver:leader,driver:rival", size: [1440, 900], phone: [390, 700], readme: "arena", readmeOnly: true, core: true },
  "poster-driver": { path: "/poster?of=driver:leader&design=city", size: [1440, 1040], phone: [390, 700], readme: "poster-driver", readmeOnly: true, from: ".core-poster" },
  driver: { path: "/drivers/leader", size: [1440, 1270], phone: [390, 700], readme: "driver" },
  poster: { path: "/poster", size: [1440, 1040], phone: [390, 700], readme: "poster", from: ".core-poster" },
  dashboard: { path: "/dashboard", size: [1440, 1200], phone: [390, 700], readme: "overview" },
  car: { path: "/car?part=floor", size: [1440, 900], phone: [390, 700], readme: "car" },
  workspace: { path: "/analysis", size: [1440, 860], phone: [390, 660], readme: "analysis" },
  patterns: { path: "/patterns?show=head+to+head", size: [1440, 1500], phone: [390, 700], readme: "patterns" },
  seasons: { path: "/compare/seasons", size: [1440, 1200], phone: [390, 700], readme: "seasons" },
  states: { path: "/career", size: [1100, 700], phone: [390, 620] },
  explorer: { path: "/data/explorer", size: [1180, 720], phone: [390, 620], explorer: true, readme: "explorer" },
  "results-grid": { path: "season?tab=results", size: [1440, 1300], phone: [390, 620], clip: "main .panel-primary" },
  classification: { path: "race", size: [1440, 1000], phone: [390, 660], readme: "race", readmeOnly: true },
  gap: { path: "team?tab=season", size: [1440, 1800], phone: [390, 1800], clip: "#points-gap", phoneClip: true, readme: "gap" },
};
const OUT = "src/app/(site)/screens";
const [base, openId, only] = process.argv.slice(2);
if (!base || !openId) throw new Error("Usage: tsx scripts/capture-screens.ts <base url> <private link id>");
// The parts used here; the package is resolved at run time, so its types are not available to the project.
type Page = {
  goto(url: string): Promise<unknown>;
  evaluate<T>(js: string): Promise<T>;
  setViewportSize(s: { width: number; height: number }): Promise<void>;
  waitForTimeout(ms: number): Promise<void>;
  waitForSelector(s: string): Promise<unknown>;
  setInputFiles(s: string, f: string): Promise<void>;
  click(s: string): Promise<void>;
  setContent(html: string): Promise<void>;
  getAttribute(s: string, a: string): Promise<string | null>;
  screenshot(o?: object): Promise<Buffer>;
  locator(s: string): { first(): { screenshot(): Promise<Buffer> } };
  waitForEvent(e: "download"): Promise<{ path(): Promise<string> }>;
  keyboard: { press(k: string): Promise<void> };
};
type Playwright = { chromium: { launch(o?: object): Promise<{ newContext(o: object): Promise<{ newPage(): Promise<Page>; clearCookies(o: { name: string }): Promise<void> }>; close(): Promise<void> }> } };
const { chromium } = createRequire(import.meta.url)("playwright") as Playwright;

const small = (b: Buffer) => sharp(b).png({ palette: true, quality: 92, effort: 8 }).toBuffer();
const browser = await chromium.launch({ args: ["--use-gl=angle", "--use-angle=swiftshader", "--enable-unsafe-swiftshader", "--ignore-gpu-blocklist"] });
const context = await browser.newContext({ deviceScaleFactor: 2, reducedMotion: "reduce" });
const page = await context.newPage();
await page.goto(`${base}/open/${openId}`);
/** The addresses of one kind that a page links to, in its order. */
const links = async (path: string, kind: string) => {
  await page.goto(base + path);
  await page.waitForSelector(`main a[href^="/${kind}/"]`);
  return page.evaluate<string[]>(`[...new Set([...document.querySelectorAll('main a[href^="/${kind}/"]')].map((a) => a.getAttribute("href").split("?")[0]))]`);
};

// The reactor of the landing page is the graph of the demo career. A real career must never be written here.
const career = await page.evaluate<string>(`fetch("/api/core?part=career").then((r) => r.text())`);
if ((JSON.parse(career) as { career?: { demo?: boolean } }).career?.demo !== true) throw new Error("This workspace does not show the demo career");
mkdirSync("public/demo", { recursive: true });
writeFileSync("public/demo/core.json", career);

// The newest season, the last race of it, and the two drivers at the top of the table.
const [season] = await links("/seasons", "seasons");
let race = "";
for (const r of (await links(`${season}?tab=results`, "races")).reverse()) {
  await page.goto(base + r);
  await page.waitForSelector("main h1");
  await page.waitForTimeout(800);
  // Only a race that has been run has an order to play.
  if (await page.evaluate<boolean>(`!!document.querySelector(".replay-bar")`)) { race = r; break; }
}
if (!race) throw new Error("No race of the newest season has been run");
const [leader, rival] = (await links(season, "drivers")).map((d) => d.split("/").at(-1)!);
// The constructor in the middle of the table: its gap has more to show than the leader's.
const team = (await links(`${season}?tab=constructors`, "teams"))[2];

const save = join(tmpdir(), "fusion-test-career.sav");
writeFileSync(save, wrapAsGvas(await buildSyntheticDb({ withSprint: true })));

mkdirSync(OUT, { recursive: true });
for (const [name, s] of Object.entries(SHOTS).filter(([n]) => !only || only.split(",").includes(n))) {
  const url = base + s.path.replace(/^season/, season).replace(/^race$/, race).replace(/^team(?=\?|$)/, team).replace(/node=driver$/, `node=driver:${leader}`).replace("rival", rival).replace(/leader(?=[?&,]|$)/, leader);
  const take = async ([width, height]: [number, number], clip?: string) => {
    await page.setViewportSize({ width, height });
    // Windows and colours of the picture before are kept in the browser and must not show in this one.
    await page.evaluate("localStorage.clear()");
    // A page about one season is remembered; every picture starts with the entire career unless its address says otherwise.
    await context.clearCookies({ name: VIEW_COOKIE });
    await page.goto(url);
    if (s.explorer) {
      await page.waitForSelector("text=Choose a save file");
      await page.setInputFiles("input[type=file]", save);
      await page.waitForSelector("text=What this save holds");
      await page.click("text=Start with race results");
      await page.waitForSelector(".raw-table tbody tr");
      if (width > 1000) await page.click(".raw-table tbody tr:nth-child(3)");
    }
    // The Core behind a page is drawn on wide windows only, and after the page itself.
    await page.waitForTimeout(s.core ? 6000 : width >= 1024 && !clip ? 5000 : 1500);
    if (s.key) { await page.keyboard.press(s.key); await page.waitForTimeout(3500); }
    if (s.from) { await page.evaluate(`(() => { const e = document.querySelector(${JSON.stringify(s.from)}); window.scrollBy({ top: e.getBoundingClientRect().top - 60, behavior: "instant" }); })()`); await page.waitForTimeout(1200); }
    // A part of a page is shown without the bar that stands over the foot of the window.
    if (clip) await page.evaluate(`document.head.append(Object.assign(document.createElement("style"), { textContent: ".foot { display: none !important; }" }))`);
    return clip ? page.locator(clip).first().screenshot() : page.screenshot();
  };
  const desktop = await take(s.size, s.clip);
  if (!s.readmeOnly) {
    const phone = await take(s.phone, s.phoneClip ? s.clip : undefined);
    writeFileSync(`${OUT}/${name}.png`, await small(desktop));
    writeFileSync(`${OUT}/${name}-m.png`, await small(phone));
  }
  if (s.readme) writeFileSync(`docs/screenshots/${s.readme}.png`, await small(desktop));
}

// Two files made by the export of the application itself.
await page.setViewportSize({ width: 1440, height: 1000 });
await page.goto(`${base}/dashboard`);
await page.waitForTimeout(1500);
await page.click('.chart-frame button[aria-label="Export chart"]');
for (const look of ["Dark", "Light"]) {
  await page.click(`[role=dialog] label:has-text("${look}") >> nth=0`);
  const [file] = await Promise.all([page.waitForEvent("download"), page.click("text=Download PNG")]);
  writeFileSync(`${OUT}/export-${look.toLowerCase()}.png`, await small(readFileSync(await file.path())));
}

// Link preview: the supplied lockup, uncropped, over the Core.
const data = (f: string) => `data:image/png;base64,${readFileSync(f).toString("base64")}`;
await page.setViewportSize({ width: 1200, height: 630 });
await page.setContent(`<body style="margin:0;box-sizing:border-box;padding-top:48px;background:#07060a;height:630px;overflow:hidden">
<img src="${data("public/brand/belacik-com-fusion-light.png")}" style="display:block;width:470px;margin:0 0 0 72px">
<div style="margin:36px 0 0 72px;width:1120px;border:1px solid #453a53"><img src="${data("docs/screenshots/core.png")}" style="display:block;width:1120px"></div></body>`);
await page.waitForTimeout(500);
writeFileSync("src/app/opengraph-image.png", await small(await sharp(await page.screenshot()).resize(1200, 630).toBuffer()));
writeFileSync("src/app/opengraph-image.alt.txt", "BELACIK.COM Fusion for F1 Manager 24: a career as a reactor of its records\n");

const { version } = (await resolveBuildInfo()) as { version: string };
writeFileSync(`${OUT}/manifest.json`, `${JSON.stringify({ build: version })}\n`);
await browser.close();
