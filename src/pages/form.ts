/**
 * Reads a text field from a submitted form.
 * @param form Submitted form
 * @param name Name of the field
 * @returns What was typed
 * @throws Error if the form has no such text field
 */
export function textOf(form: FormData, name: string): string {
  const value = form.get(name);
  if (typeof value !== "string") throw new Error(`The form has no "${name}"`);
  return value;
}
