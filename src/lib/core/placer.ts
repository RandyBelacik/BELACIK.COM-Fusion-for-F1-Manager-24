import type { FormationId } from "./layout";

// On its own, so that the files of the shapes do not need the file that needs them.
/** Writes places into the arrays of a few shapes. The arrays are looked up once, not for each of a hundred thousand points. */
export function placer<K extends FormationId>(to: Record<FormationId, Float32Array>, ids: readonly K[]): (id: K, i: number, p: readonly number[]) => void {
  const own = {} as Record<K, Float32Array>;
  for (const id of ids) own[id] = to[id];
  return (id, i, p) => {
    const a = own[id];
    a[i * 3] = p[0];
    a[i * 3 + 1] = p[1];
    a[i * 3 + 2] = p[2];
  };
}
