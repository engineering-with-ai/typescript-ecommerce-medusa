import type { HttpTypes } from "@medusajs/types";
import type { ReactElement } from "react";
import { Link } from "react-router";
import { findProducts } from "../shop.server";
import type { Route } from "./+types/home";

/**
 * Loads all products.
 * @returns The products
 */
export async function loader(): Promise<HttpTypes.StoreProduct[]> {
  return findProducts();
}

/**
 * Start page with every product.
 * @param props Products
 * @returns The page
 */
export default function Home({
  loaderData: products,
}: Route.ComponentProps): ReactElement {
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
    </>
  );
}
