"use client";

import { useState } from "react";
import clsx from "clsx";
import { buttonClass } from "@/components/ui/misc";
import { Segmented } from "@/components/ui/popover";
import { downloadCsv } from "@/lib/csv";
import type { ExportProps } from "./export-menu";
import { fileName, pageSubject, fits, GROUNDS, saveBlob, toPng, toTsv, type Ground } from "./export";

const SCALES = [
  { id: "1", label: "Standard", scale: 1 },
  { id: "2", label: "High", scale: 2 },
  { id: "4", label: "Print", scale: 4 },
] as const;

/** Save the chart as a picture or its values as text. Says what happened, also when it fails. */
export function ExportBody({ title, draw, table, defaultGround }: ExportProps) {
  const [scale, setScale] = useState<(typeof SCALES)[number]["id"]>("2");
  const [ground, setGround] = useState<Ground | null>(null);
  const [withTitle, setWithTitle] = useState(true);
  const [withLegend, setWithLegend] = useState(true);
  const [busy, setBusy] = useState(false);
  const [said, setSaid] = useState<{ ok: boolean; text: string } | null>(null);
  const picked = ground ?? defaultGround;

  const run = async (what: "file" | "clipboard") => {
    setBusy(true);
    setSaid(null);
    try {
      const make = async () => {
        const sheet = await draw(picked, { title: withTitle, legend: withLegend });
        const s = SCALES.find((x) => x.id === scale)!.scale;
        if (!fits(sheet, s)) throw new Error("Too large at this size. Choose a smaller one.");
        return { blob: await toPng(sheet, s), w: Math.round(sheet.width * s), h: Math.round(sheet.height * s) };
      };
      if (what === "file") {
        const { blob, w, h } = await make();
        saveBlob(blob, `${fileName([title, pageSubject(title)].filter(Boolean).join(" "))}.png`);
        setSaid({ ok: true, text: `Saved ${fileName([title, pageSubject(title)].filter(Boolean).join(" "))}.png, ${w} × ${h} pixels` });
      } else {
        // The promise goes into the clipboard item, because Safari allows writing only within the click.
        await navigator.clipboard.write([new ClipboardItem({ "image/png": make().then((r) => r.blob) })]);
        setSaid({ ok: true, text: "Picture copied" });
      }
    } catch (e) {
      setSaid({ ok: false, text: e instanceof Error && e.message ? `Not saved. ${e.message}` : "The picture could not be made." });
    } finally {
      setBusy(false);
    }
  };
  const copyTable = () =>
    navigator.clipboard?.writeText(toTsv(table!())).then(
      () => setSaid({ ok: true, text: "Values copied, ready for a spreadsheet" }),
      () => setSaid({ ok: false, text: "The browser did not allow copying. Download the CSV instead." }),
    );

  return (
        <div className="space-y-3 text-[0.8125rem]">
          <div>
            <p className="mb-1 text-xs text-fg-3">Size</p>
            <Segmented label="Size" value={scale} onChange={setScale} options={SCALES.map((s) => ({ id: s.id, label: s.label, title: `${s.scale} × the size on screen` }))} className="w-full" />
          </div>
          <fieldset>
            <legend className="mb-1 text-xs text-fg-3">Background</legend>
            <div className="grid gap-0.5">
              {GROUNDS.map((g) => (
                <label key={g.id} className={clsx("flex cursor-pointer items-center gap-2 rounded-sm px-1.5 py-1 hover:bg-elevated", picked === g.id && "bg-elevated")}>
                  <input type="radio" name={`ground-${title}`} checked={picked === g.id} onChange={() => setGround(g.id)} className="size-3.5 accent-accent" />
                  <span aria-hidden className={clsx("size-4 rounded-sm border border-line-strong", g.id.startsWith("clear") && "checker")} style={g.id === "dark" ? { background: "#07060a" } : g.id === "light" ? { background: "#fff" } : undefined} />
                  {g.label}
                </label>
              ))}
            </div>
          </fieldset>
          <div className="flex gap-4">
            <label className="flex items-center gap-2">
              <input type="checkbox" checked={withTitle} onChange={(e) => setWithTitle(e.target.checked)} className="size-3.5 accent-accent" /> Title
            </label>
            <label className="flex items-center gap-2">
              <input type="checkbox" checked={withLegend} onChange={(e) => setWithLegend(e.target.checked)} className="size-3.5 accent-accent" /> Legend
            </label>
          </div>
          <div className="grid grid-cols-2 gap-2">
            <button type="button" className={clsx(buttonClass("primary"), "col-span-2")} disabled={busy} onClick={() => run("file")}>
              {busy ? "Drawing the picture…" : "Download PNG"}
            </button>
            <button type="button" className={buttonClass("secondary", "sm")} disabled={busy} onClick={() => run("clipboard")}>
              Copy picture
            </button>
            {table && (
              <button type="button" className={buttonClass("secondary", "sm")} onClick={copyTable}>
                Copy values
              </button>
            )}
            {table && (
              <button
                type="button"
                className={clsx(buttonClass("ghost", "sm"), "col-span-2")}
                onClick={() => {
                  const t = table();
                  downloadCsv(fileName([title, pageSubject(title)].filter(Boolean).join(" ")), t.head, t.rows);
                  setSaid({ ok: true, text: `Saved ${fileName([title, pageSubject(title)].filter(Boolean).join(" "))}.csv` });
                }}
              >
                Download values as CSV
              </button>
            )}
          </div>
          <p role="status" className={clsx("min-h-4 text-xs", said?.ok ? "text-pos" : "text-neg")}>
            {said?.text}
          </p>
        </div>
  );
}
