import type { ReactNode } from "react";

/** Documentation building blocks: a page title and numbered-free sections with readable line length. */
export function DocTitle({ eyebrow = "Documentation", title, lead }: { eyebrow?: string; title: string; lead?: ReactNode }) {
  return (
    <header className="border-b border-line pb-5">
      <p className="text-xs font-medium text-fg-3">{eyebrow}</p>
      <h1 className="display mt-1 text-[36px] font-extrabold leading-10">{title}</h1>
      {lead && <p className="mt-2 max-w-2xl text-[15px] leading-6 text-fg-2">{lead}</p>}
    </header>
  );
}

export function DocSection({ id, title, children }: { id?: string; title: string; children: ReactNode }) {
  return (
    <section id={id} className="scroll-mt-6 border-b border-line py-6 last:border-b-0">
      <h2 className="text-[17px] font-semibold">{title}</h2>
      <div className="mt-3 max-w-3xl space-y-3 text-[14px] leading-6 text-fg-2 [&_code]:rounded-sm [&_code]:bg-elevated [&_code]:px-1 [&_code]:font-mono [&_code]:text-[12.5px] [&_p_a]:underline">
        {children}
      </div>
    </section>
  );
}
