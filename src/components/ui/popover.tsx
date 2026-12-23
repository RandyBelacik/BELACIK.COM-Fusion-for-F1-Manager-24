"use client";

import { useEffect, useId, useRef, useState, type ReactNode } from "react";
import clsx from "clsx";

/** A small panel under a button. Closes with Escape (focus returns to the button), a click outside, or the button. */
export function Popover({ label, icon, children, className, align = "right", disabled }: { label: string; icon: ReactNode; children: ReactNode; className?: string; align?: "left" | "right"; disabled?: boolean }) {
  const [open, setOpen] = useState(false);
  const root = useRef<HTMLSpanElement>(null);
  const button = useRef<HTMLButtonElement>(null);
  const panel = useRef<HTMLDivElement>(null);
  const id = useId();
  useEffect(() => {
    if (!open) return;
    panel.current?.focus();
    const down = (e: PointerEvent) => !root.current?.contains(e.target as Node) && setOpen(false);
    const key = (e: KeyboardEvent) => {
      if (e.key !== "Escape") return;
      e.stopPropagation();
      setOpen(false);
      button.current?.focus();
    };
    document.addEventListener("pointerdown", down);
    document.addEventListener("keydown", key, true);
    return () => {
      document.removeEventListener("pointerdown", down);
      document.removeEventListener("keydown", key, true);
    };
  }, [open]);
  return (
    <span ref={root} className="relative inline-flex">
      <button ref={button} type="button" className={clsx("icon-btn", open && "is-on")} aria-expanded={open} aria-controls={open ? id : undefined} title={label} aria-label={label} disabled={disabled} onClick={() => setOpen(!open)}>
        {icon}
      </button>
      {open && (
        <div
          ref={panel}
          id={id}
          role="dialog"
          aria-label={label}
          tabIndex={-1}
          className={clsx("menu-pop absolute top-full z-40 mt-1.5 w-72 max-w-[calc(100vw-2rem)] rounded-sm border border-line-strong bg-panel p-3 text-left shadow-raised outline-none", align === "right" ? "right-0" : "left-0", className)}
        >
          {children}
        </div>
      )}
    </span>
  );
}

/** One choice out of a few, as a row of buttons. */
export function Segmented<T extends string>({ label, value, options, onChange, className }: { label: string; value: T; options: { id: T; label: ReactNode; title?: string; disabled?: boolean }[]; onChange: (v: T) => void; className?: string }) {
  return (
    <div role="group" aria-label={label} className={clsx("seg no-print", className)}>
      {options.map((o) => (
        <button key={o.id} type="button" aria-pressed={o.id === value} title={o.title} disabled={o.disabled} onClick={() => onChange(o.id)}>
          {o.label}
        </button>
      ))}
    </div>
  );
}
