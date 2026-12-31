import type { MetaDescriptor } from "react-router";
import type { Language } from "./language";
import type { BrowserConfig } from "./shop.server";

export interface PageDescription {
  /** Path with only the parameters that change the content */
  readonly path: string;
  readonly title: string;
  readonly description: string;
  /** Full address of the picture for shared links */
  readonly picture?: string | null;
  /** Paths of this page in every language, its own included */
  readonly languages?: Record<Language, string>;
}

/**
 * What search engines and shared links show for a public page.
 * @param config Loaded by root
 * @param page The page
 * @returns Tags for the head
 */
export function describePage(
  { pagesUrl }: BrowserConfig,
  { path, title, description, picture, languages }: PageDescription,
): MetaDescriptor[] {
  const address = `${pagesUrl}${path}`;
  const alternates = languages
    ? Object.entries({ ...languages, "x-default": languages.en })
    : [];
  return [
    { title },
    { name: "description", content: description },
    { tagName: "link", rel: "canonical", href: address },
    { property: "og:type", content: "website" },
    { property: "og:url", content: address },
    { property: "og:title", content: title },
    { property: "og:description", content: description },
    { property: "og:image", content: picture ?? `${pagesUrl}/share.png` },
    { name: "twitter:card", content: "summary_large_image" },
    ...alternates.map(([hrefLang, alternate]) => ({
      tagName: "link" as const,
      rel: "alternate",
      hrefLang,
      href: `${pagesUrl}${alternate}`,
    })),
  ];
}
