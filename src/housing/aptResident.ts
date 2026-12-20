/** Which rentable apartment the player lives in right now (or null). Buildings watch this to open their doors. */
let current: string | null = null;
const subs = new Set<() => void>();

export const residentUnit = (): string | null => current;

export function setResident(unitId: string | null): void {
  if (unitId === current) return;
  current = unitId;
  subs.forEach((f) => f());
}

export function onResidentChange(cb: () => void): () => void {
  subs.add(cb);
  return () => { subs.delete(cb); };
}
