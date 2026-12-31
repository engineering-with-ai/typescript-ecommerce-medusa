import type { HttpTypes } from "@medusajs/types";
import type { ReactElement } from "react";
import { data, Link } from "react-router";
import { findProducts } from "../shop.server";
import type { Route } from "./+types/home";

const PAGE_SIZE = 12;

interface ProductPage {
  readonly products: HttpTypes.StoreProduct[];
  readonly page: number;
  readonly lastPage: number;
}

/**
 * Loads one page of products.
 * @param args Route arguments
 * @returns The products and where we are
 * @throws 404 for a page that doesn't exist
 */
export async function loader({
  request,
}: Route.LoaderArgs): Promise<ProductPage> {
  const page = Number(new URL(request.url).searchParams.get("page") ?? 1);
  if (!Number.isInteger(page) || page < 1) throw data(null, { status: 404 });
  const { products, count } = await findProducts({
    limit: PAGE_SIZE,
    offset: (page - 1) * PAGE_SIZE,
    // Reason: handles are unique, so no product slips between two pages
    order: "handle",
  });
  const lastPage = Math.max(1, Math.ceil(count / PAGE_SIZE));
  if (page > lastPage) throw data(null, { status: 404 });
  return { products, page, lastPage };
}

/**
 * Start page with the products. Ordinary links lead to all of them.
 * @param props Products and where we are
 * @returns The page
 */
export default function Home({
  loaderData,
}: Route.ComponentProps): ReactElement {
  const { products, page, lastPage } = loaderData;
  return (
    <>
      <h1>Example shop</h1>
      <ul>
        {products.map((product) => (
          <li key={product.id}>
            <Link to={`/products/${product.handle}`}>{product.title}</Link>
          </li>
        ))}
      </ul>
      {page > 1 ? (
        <Link rel="prev" to={page === 2 ? "/" : `/?page=${page - 1}`}>
          Previous page
        </Link>
      ) : null}{" "}
      {page < lastPage ? (
        <Link rel="next" to={`/?page=${page + 1}`}>
          Next page
        </Link>
      ) : null}
    </>
  );
}
