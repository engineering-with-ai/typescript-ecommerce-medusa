import { browserConfig } from "../shop.server";

/**
 * Lets search engines read everything and shows them the sitemap.
 * # Reason: don't block cart, checkout or account here. A blocked page is never read, so nobody would see its noindex
 * @returns robots.txt
 */
export async function loader(): Promise<Response> {
  const { pagesUrl } = await browserConfig();
  return new Response(
    `User-agent: *\nAllow: /\n\nSitemap: ${pagesUrl}/sitemap.xml\n`,
    { headers: { "Content-Type": "text/plain; charset=utf-8" } },
  );
}
