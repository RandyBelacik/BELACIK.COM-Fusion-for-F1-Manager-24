import clsx from "clsx";
import { STATUS_HINT, STATUS_LABEL, type FieldStatus } from "@/ingestion/registry/types";

/** Shape and colour both carry the status, so it also reads without colour. */
export function StatusMark({ status, label }: { status: FieldStatus; label?: boolean }) {
  return (
    <span className="inline-flex items-center gap-1.5 whitespace-nowrap" title={`${STATUS_LABEL[status]}. ${STATUS_HINT[status]}`}>
      <span
        aria-hidden
        className={clsx(
          "size-2 shrink-0",
          status === "confirmed" && "rounded-full bg-pos",
          status === "probable" && "rounded-full border-2 border-pos",
          status === "unknown" && "rounded-[1px] bg-warn",
          status === "not_investigated" && "rounded-[1px] border border-fg-3",
          status === "deprecated" && "h-0.5 bg-fg-3",
        )}
      />
      {label ? <span>{STATUS_LABEL[status]}</span> : <span className="sr-only">{STATUS_LABEL[status]}</span>}
    </span>
  );
}
