import { data } from "react-router";

/** Answers every unknown address with a real 404. The page itself is root's ErrorBoundary. */
export const loader = (): never => {
  throw data(null, { status: 404 });
};
