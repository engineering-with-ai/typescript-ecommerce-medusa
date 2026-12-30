import type { ReactElement } from "react";
import { Links, Meta, Outlet, Scripts, ScrollRestoration } from "react-router";

/**
 * HTML shell around every page.
 * @returns The document
 */
export default function Root(): ReactElement {
  return (
    <html lang="en">
      <head>
        <meta charSet="utf-8" />
        <meta name="viewport" content="width=device-width, initial-scale=1" />
        <Meta />
        <Links />
      </head>
      <body>
        <Outlet />
        <ScrollRestoration />
        <Scripts />
      </body>
    </html>
  );
}
