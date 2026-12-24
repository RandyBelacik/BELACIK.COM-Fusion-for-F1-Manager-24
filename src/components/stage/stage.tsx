import clsx from "clsx";
import type { CSSProperties, ReactNode } from "react";
import { Figures, type MetaItem } from "@/components/layout/page-header";
import { teamColor } from "@/lib/color";

/** The longest word decides how large a title can be set. */
const widest = (s: string) => Math.max(4, ...s.split(/\s+/).map((w) => w.length));

/**
 * The opening of a page: a picture from edge to edge, painted from what the page is about, with the title set into it as large as its
 * words allow. `art` is a <Light/>; `reads` says in one line what in the picture means what. Everything it shows is on the page as text.
 */
export function Stage({ title, size, kicker, description, meta, actions, badge, art, reads, color, tall, children }: {
  title: string;
  /** Text the size of the title is worked out from, when the title is not alone in it. */
  size?: string;
  /** The line above the title: what kind of thing this is, and when. */
  kicker?: ReactNode;
  description?: ReactNode;
  meta?: MetaItem[];
  actions?: ReactNode;
  badge?: ReactNode;
  art?: ReactNode;
  reads?: ReactNode;
  /** Team colour as stored: the light at the edge of the words. */
  color?: string | null;
  /** The picture is the point of the page. */
  tall?: boolean;
  children?: ReactNode;
}) {
  return (
    <header className={clsx("stage", tall && "is-tall", !art && "is-bare")} style={{ "--slab": color ? teamColor(color) : "var(--color-accent)", "--n": widest(size ?? title), "--words": title.length } as CSSProperties}>
      {art}
      <div className="stage-copy">
        {kicker && <p className="stage-kicker">{kicker}</p>}
        <h1 className="stage-title"><span>{title}</span>{badge && <small>{badge}</small>}</h1>
        {description && <p className="stage-text">{description}</p>}
        <Figures items={meta} />
        {children}
        {actions && <div className="stage-actions no-print">{actions}</div>}
      </div>
      {reads && <p className="stage-reads">{reads}</p>}
    </header>
  );
}
