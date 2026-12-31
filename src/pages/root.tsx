import type { ReactElement } from "react";
import {
  isRouteErrorResponse,
  Link,
  Links,
  Meta,
  Outlet,
  Scripts,
  ScrollRestoration,
  useLocation,
  useRouteLoaderData,
} from "react-router";
import type { Route } from "./+types/root";
import { languageOf } from "./language";
import { browserConfig, type BrowserConfig } from "./shop.server";

/**
 * Title for private pages and errors. Public pages bring their own.
 * @returns Tags for the head
 */
export const meta = (): Route.MetaDescriptors => [{ title: "Example shop" }];

/**
 * Loads what every page needs in the browser.
 * @returns Address and public key of the API
 */
export async function loader(): Promise<BrowserConfig> {
  return browserConfig();
}

/**
 * The config never changes while the page is open.
 * @returns Always false
 */
export const shouldRevalidate = (): boolean => false;

/**
 * HTML shell around every page, errors included.
 * @param props The page as children
 * @returns The document
 */
export function Layout({
  children,
}: {
  readonly children: ReactElement;
}): ReactElement {
  const config = useRouteLoaderData<typeof loader>("root");
  const { pathname } = useLocation();
  return (
    <html
      lang={languageOf(pathname)}
      data-api-url={config?.apiUrl}
      data-publishable-key={config?.publishableKey}
      data-stripe-publishable-key={config?.stripePublishableKey}
    >
      <head>
        <meta charSet="utf-8" />
        <meta name="viewport" content="width=device-width, initial-scale=1" />
        <Meta />
        <Links />
      </head>
      <body>
        <nav>
          <Link to="/">Shop</Link> <Link to="/about">About</Link>{" "}
          <Link to="/cart">Cart</Link> <Link to="/account">Account</Link>
        </nav>
        <main>{children}</main>
        <ScrollRestoration />
        <Scripts />
      </body>
    </html>
  );
}

/**
 * Renders the matching page.
 * @returns The page
 */
export default function Root(): ReactElement {
  return <Outlet />;
}

/**
 * What the visitor sees when a page fails.
 * @param props What went wrong
 * @returns The error page
 */
export function ErrorBoundary({
  error,
}: Route.ErrorBoundaryProps): ReactElement {
  const missing = isRouteErrorResponse(error) && error.status === 404;
  return (
    <h1>
      {missing ? "Page not found" : "Something went wrong, please try again"}
    </h1>
  );
}
