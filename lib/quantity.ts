/** Most units of one item a single cart line accepts. */
export const MAX_LINE_QUANTITY = 99;

/**
 * Reads a quantity from a form field. Returns null for anything that isn't
 * a whole number (empty box, "1.5", "abc"), so callers can ignore it rather
 * than treat it as 0, which would delete the line. 0 or less means remove.
 */
export function parseQuantity(value: FormDataEntryValue | null): number | null {
  if (typeof value !== "string") return null;
  const trimmed = value.trim();
  if (!/^-?\d+$/.test(trimmed)) return null;
  const n = Number(trimmed);
  if (n <= 0) return 0;
  return Math.min(n, MAX_LINE_QUANTITY);
}
