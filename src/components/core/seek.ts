/**
 * What is being searched for, told to the Core on the same page while it is typed. The search of the whole site and the
 * console speak to it; without a Core on the page nothing happens. Kept free of imports, so that every page can hold it.
 */
type Listener = { career: number; hear: (line: string | null, from: DOMRect | null) => void };
let listener: Listener | null = null;

export const seekable = (): number | null => listener?.career ?? null;
export function seek(line: string | null, from: Element | null | undefined = null) {
  listener?.hear(line, from?.getBoundingClientRect() ?? null);
}
export function listen(l: Listener): () => void {
  listener = l;
  return () => {
    if (listener === l) listener = null;
  };
}
