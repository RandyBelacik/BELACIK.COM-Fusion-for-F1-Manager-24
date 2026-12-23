/** Saves dropped on a page that is not the import page. They wait here, in memory, until that page takes them. */
let waiting: File[] = [];
export const DROPPED = "fusion:dropped";
export const isSave = (f: File) => /\.(sav|db|sqlite)$/i.test(f.name);

export function drop(files: File[]) {
  waiting = files;
  window.dispatchEvent(new Event(DROPPED));
}
/** Hands a save to the page that is opened next. The page in view is not told, or it would take the file back. */
export function handOver(files: File[]) {
  waiting = files;
}
export function takeDropped(): File[] {
  const files = waiting;
  waiting = [];
  return files;
}
