"use client";

import type { ComponentProps } from "react";
import { useFits } from "@/lib/use-fits";

/** A box that scrolls sideways only while its content is wider than it is. `still`: it has a height of its own and always scrolls. */
export function FitBox({ still, ...rest }: ComponentProps<"div"> & { still?: boolean }) {
  return <div ref={useFits<HTMLDivElement>(still)} {...rest} />;
}
