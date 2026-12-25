"use client";

import { FileUp } from "lucide-react";
import { useRouter } from "next/navigation";
import { DropSave } from "@/components/layout/drop-save";
import { buttonClass } from "@/components/ui/misc";
import { drop } from "@/lib/dropped";

/** Chooses a save right on the home page. The file is handed to the import page within the browser; nothing starts by itself. */
export function ChooseSave({ anywhere }: { /** Also takes a save that is dropped anywhere on the page. */ anywhere?: boolean }) {
  const router = useRouter();
  return (
    <>
      <label className={`${buttonClass("primary")} h-12 cursor-pointer px-6 text-[0.9375rem] focus-within:outline-2 focus-within:outline-offset-2 focus-within:outline-accent`}>
        <FileUp aria-hidden className="size-4" /> Choose a save
        <input
          type="file"
          multiple
          accept=".sav,.db,.sqlite"
          className="sr-only"
          onChange={(e) => {
            const files = [...(e.target.files ?? [])];
            e.target.value = "";
            if (!files.length) return;
            drop(files);
            router.push("/data/import");
          }}
        />
      </label>
      {anywhere && <DropSave />}
    </>
  );
}
