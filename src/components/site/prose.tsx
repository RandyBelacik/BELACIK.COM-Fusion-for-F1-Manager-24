import type { ReactNode } from "react";

/** Documentation building blocks: a page title and numbered-free sections with readable line length. */
export function DocTitle({ eyebrow = "Documentation", title, lead }: { eyebrow?: string; title: string; lead?: ReactNode }) {
  return (
    <header className="land pb-12! pt-0!">
      <p className="text-[0.8125rem] text-fg-3">{eyebrow}</p>
      <h1 className="land-title is-page mt-3">{title}</h1>
      {lead && <p className="land-lead">{lead}</p>}
    </header>
  );
}

export function DocSection({ id, title, children }: { id?: string; title: string; children: ReactNode }) {
  return (
    <section id={id} className="scroll-mt-6 border-t border-line py-10">
      <h2 className="display text-[1.625rem] font-extrabold leading-8">{title}</h2>
      <div className="mt-4 max-w-3xl space-y-3.5 text-[0.9375rem] leading-7 text-fg-2 [&_code]:rounded-sm [&_code]:bg-elevated [&_code]:px-1 [&_code]:font-mono [&_code]:text-[0.78125rem] [&_p_a]:underline">
        {children}
      </div>
    </section>
  );
}
