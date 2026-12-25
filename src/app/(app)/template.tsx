import { ViewTransition } from "react";

/** A page that is opened comes forward, the one that is left sinks back (`page-in`, `page-out` in globals.css). Changes within a page do not. */
export default function Template({ children }: { children: React.ReactNode }) {
  return <ViewTransition enter="page-in" exit="page-out" default="none">{children}</ViewTransition>;
}
