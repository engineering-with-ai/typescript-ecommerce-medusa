import type { ReactElement } from "react";
import { Outlet } from "react-router";

/**
 * Public pages are the same for everyone, so a CDN may keep them for a minute. Browsers always ask again.
 * # Reason: a longer time would show old prices. The cart never does, it asks Medusa
 * @returns Headers for every page below. Error pages don't get them
 */
export function headers(): HeadersInit {
  return { "Cache-Control": "public, max-age=0, s-maxage=60" };
}

/**
 * Renders the page below.
 * @returns The page
 */
export default function Public(): ReactElement {
  return <Outlet />;
}
