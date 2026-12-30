import type { ReactElement } from "react";
import { data } from "react-router";

/** Answers every unknown address with a real 404 status. */
export function loader(): never {
  throw data(null, { status: 404 });
}

/** Never rendered: the loader always throws. */
export default function NotFound(): null {
  return null;
}

/** What the visitor sees. */
export function ErrorBoundary(): ReactElement {
  return <h1>Page not found</h1>;
}
