export type Language = "en" | "de";

/**
 * German pages live under /de, everything else is English.
 * @param pathname Path of the page
 * @returns The page's language
 */
export function languageOf(pathname: string): Language {
  return pathname.startsWith("/de/") ? "de" : "en";
}
