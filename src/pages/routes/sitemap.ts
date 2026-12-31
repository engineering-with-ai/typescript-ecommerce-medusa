import { routes } from "virtual:react-router/server-build";
import { browserConfig, findHandles } from "../shop.server";

/**
 * Lists every public page: the routes in the public layout, and one address per product.
 * One file holds 50,000 addresses, a bigger shop has to split it.
 * @returns sitemap.xml
 */
export async function loader(): Promise<Response> {
  const [{ pagesUrl }, handles] = await Promise.all([
    browserConfig(),
    findHandles(),
  ]);
  const pages = Object.values(routes)
    .filter((route) => route?.parentId === "routes/public/layout")
    .map((route) => route?.path ?? "")
    .filter((path) => !path.includes(":"));
  const products = handles.map(
    (handle) => `products/${encodeURIComponent(handle)}`,
  );
  const urls = [...pages, ...products].map(
    (path) => `<url><loc>${pagesUrl}/${path}</loc></url>`,
  );
  return new Response(
    `<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">${urls.join("")}</urlset>\n`,
    { headers: { "Content-Type": "application/xml; charset=utf-8" } },
  );
}
