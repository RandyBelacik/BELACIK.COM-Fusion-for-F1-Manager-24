/**
 * What is being searched for, told to the Core on the same page while it is typed. The search of the whole site and the
 * console speak to it; without a Core on the page nothing happens. Kept free of imports, so that every page can hold it.
 */
/** Place in the session for a line that only the Core itself can carry out, such as `replay`, on the way there. */
export const TAKEN = "core:line";

type Listener = { career: number; /** The Core itself: things open in it. Behind a page it only shows where they are. */ opens: boolean; hear: (line: string | null, from: DOMRect | null) => void };
let listener: Listener | null = null;

export const seekable = (): number | null => (listener?.opens ? listener.career : null);
/** Whether a thing of this career would be seen lighting up. */
export const seen = (career: number | null | undefined) => career != null && listener?.career === career;
export function seek(line: string | null, from: Element | null | undefined = null) {
  listener?.hear(line, from?.getBoundingClientRect() ?? null);
}
export function listen(l: Listener): () => void {
  listener = l;
  return () => {
    if (listener === l) listener = null;
  };
}
