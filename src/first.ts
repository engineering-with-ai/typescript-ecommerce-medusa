/**
 * First row of a list that can't be empty.
 * @param rows Rows, usually from a Medusa workflow or query
 * @returns The first one
 * @throws Error if there is none
 */
export function first<T>(rows: readonly T[]): T {
  const [row] = rows;
  if (row === undefined) throw new Error("Expected at least one row");
  return row;
}
