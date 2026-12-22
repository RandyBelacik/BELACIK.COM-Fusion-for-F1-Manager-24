"use client";

import { useRef, useState } from "react";
import { FolderOpen, Trash2 } from "lucide-react";
import { buttonClass } from "@/components/ui/misc";
import { fmtBytes } from "@/lib/format";
import type { Explorer } from "./use-explorer";

/** Opens a save for exploring: a copy kept on this device, or a file chosen now. Nothing is uploaded. */
export function SavePicker({ x, onClose }: { x: Explorer; onClose?: () => void }) {
  const input = useRef<HTMLInputElement>(null);
  const [file, setFile] = useState<File | null>(null);
  const choose = async (f: File) => {
    setFile(f);
    await x.open(f, f.name, false);
  };
  return (
    <div className="mx-auto w-full max-w-2xl px-4 py-10">
      <h2 className="text-[15px] font-semibold">{x.save ? "Open another save" : "Open a save to explore"}</h2>
      <p className="mt-1 text-[13px] leading-5 text-fg-2">
        The explorer shows every table and field of an F1 Manager 24 save as the game stored it. The file is read in this browser and is not uploaded.
      </p>
      <div className="mt-4 flex flex-wrap items-center gap-2">
        <button type="button" className={buttonClass("primary")} disabled={!!x.busy} onClick={() => input.current?.click()}>
          <FolderOpen className="size-4" /> {x.busy ?? "Choose a save file"}
        </button>
        {onClose && x.save && (
          <button type="button" className={buttonClass("ghost")} onClick={onClose}>
            Back to {x.save.filename}
          </button>
        )}
        <input
          ref={input}
          type="file"
          className="sr-only"
          tabIndex={-1}
          aria-label="Save file"
          onChange={(e) => {
            const f = e.target.files?.[0];
            e.target.value = "";
            if (f) void choose(f).then(onClose);
          }}
        />
      </div>
      {x.error && (
        <p role="alert" className="mt-3 text-[13px] text-neg">
          {x.error}
        </p>
      )}
      {file && x.save && !x.save.stored && (
        <button type="button" className={`${buttonClass("secondary")} mt-3`} onClick={() => void x.keep(file)}>
          Keep a copy in this browser
        </button>
      )}
      {!!x.local?.length && (
        <section className="mt-8">
          <h3 className="text-xs font-medium text-fg-3">Kept in this browser</h3>
          <ul className="mt-1 border-t border-line">
            {x.local.map((s) => (
              <li key={s.sha256} className="flex items-center gap-3 border-b border-line py-1.5 text-[13px]">
                <button type="button" onClick={() => void x.openLocal(s).then(onClose)} className="min-w-0 flex-1 truncate text-left text-accent hover:underline">
                  {s.filename}
                </button>
                <span className="num text-xs text-fg-3">
                  {fmtBytes(s.bytes)}, {new Date(s.storedAt).toLocaleDateString("en-GB", { day: "2-digit", month: "short", year: "numeric" })}
                </span>
                <button type="button" className="icon-btn" aria-label={`Delete the copy of ${s.filename} from this browser`} title="Delete this copy" onClick={() => void x.forget(s.sha256)}>
                  <Trash2 className="size-4" />
                </button>
              </li>
            ))}
          </ul>
        </section>
      )}
    </div>
  );
}
