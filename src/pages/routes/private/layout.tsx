import type { ReactElement } from "react";
import { Outlet } from "react-router";

/**
 * Cart, checkout and account: never cached, never in a search engine.
 * Their content is loaded in the browser, so the server's answer holds nothing about the customer.
 * @returns Headers for every page below
 */
export function headers(): HeadersInit {
  return { "Cache-Control": "private, no-store", "X-Robots-Tag": "noindex" };
}

/**
 * Renders the page below.
 * @returns The page
 */
export default function Private(): ReactElement {
  return <Outlet />;
}
