"use client";

import { Upload } from "lucide-react";
import { usePathname, useRouter } from "next/navigation";
import { useEffect, useRef, useState } from "react";
import { drop, isSave } from "@/lib/dropped";

const holdsFiles = (e: DragEvent) => !!e.dataTransfer && [...e.dataTransfer.types].includes("Files");

/** A save can be dropped on any page. It only travels to the import page, where the choices are made; nothing starts by itself. */
export function DropSave() {
  const router = useRouter();
  const pathname = usePathname();
  const [over, setOver] = useState(false);
  const [no, setNo] = useState(false);
  const depth = useRef(0);
  useEffect(() => {
    // Pages with a field for files of their own keep it.
    const own = pathname.startsWith("/data/import") || pathname.startsWith("/data/explorer") || pathname === "/compare/saves";
    if (own) return;
    const enter = (e: DragEvent) => { if (holdsFiles(e)) { depth.current++; setOver(true); } };
    const leave = (e: DragEvent) => { if (holdsFiles(e) && --depth.current <= 0) { depth.current = 0; setOver(false); } };
    const hold = (e: DragEvent) => { if (holdsFiles(e)) e.preventDefault(); };
    const land = (e: DragEvent) => {
      if (!holdsFiles(e)) return;
      e.preventDefault();
      depth.current = 0;
      setOver(false);
      const files = [...e.dataTransfer!.files].filter(isSave);
      if (!files.length) return setNo(true);
      drop(files);
      router.push("/data/import");
    };
    window.addEventListener("dragenter", enter);
    window.addEventListener("dragleave", leave);
    window.addEventListener("dragover", hold);
    window.addEventListener("drop", land);
    return () => {
      window.removeEventListener("dragenter", enter);
      window.removeEventListener("dragleave", leave);
      window.removeEventListener("dragover", hold);
      window.removeEventListener("drop", land);
    };
  }, [pathname, router]);
  useEffect(() => {
    if (!no) return;
    const t = setTimeout(() => setNo(false), 5000);
    return () => clearTimeout(t);
  }, [no]);
  return (
    <>
      {over && (
        <div className="drop-anywhere" aria-hidden>
          <p><Upload className="size-5" strokeWidth={1.75} /> Drop the save to import it</p>
        </div>
      )}
      <p role="status" className={no ? "drop-no" : "sr-only"}>{no ? "That is not a save. Fusion reads .sav files of F1 Manager 24." : ""}</p>
    </>
  );
}
