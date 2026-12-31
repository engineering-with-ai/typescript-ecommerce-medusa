import { data } from "react-router";

/** Answers every unknown address with a real 404. The page itself is root's ErrorBoundary. */
export const loader = (): never => {
  throw data(null, { status: 404 });
};

/**
 * Never shown, the loader always throws.
 * # Reason: without a component React Router takes this for a data route and answers with JSON
 * @returns Nothing
 */
export default function NotFound(): null {
  return null;
}
