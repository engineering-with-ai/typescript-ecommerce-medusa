import type { ReactElement } from "react";
import { Link } from "react-router";
import { completeCart, SOLD_OUT } from "../../shop.client";
import type { Route } from "./+types/paid";

/**
 * Where Stripe sends the customer after paying. What the address says doesn't count, Medusa asks Stripe.
 * @returns Why there's no order
 * @throws A redirect to the order
 */
export async function clientLoader(): Promise<{ error: string }> {
  const result = await completeCart();
  if (result instanceof Response) throw result;
  return result;
}

/**
 * Only shown while there's no order. Some banks take a while, Stripe's message makes the order then.
 * If something sold out meanwhile, the same message makes Medusa pay the money back.
 * @param props Why there's no order
 * @returns The page
 */
export default function Paid({
  loaderData: { error },
}: Route.ComponentProps): ReactElement {
  if (error === SOLD_OUT)
    return (
      <>
        <h1>Payment</h1>
        <p role="alert">
          {SOLD_OUT}, so there&apos;s no order. If you&apos;ve already paid, you
          get all of it back.
        </p>
        <Link to="/cart">Back to cart</Link>
      </>
    );
  return (
    <>
      <h1>Payment</h1>
      <p role="alert">Your payment isn&apos;t confirmed yet.</p>
      <Link to="/checkout/paid" replace>
        Look again
      </Link>{" "}
      <Link to="/checkout/payment">Back to payment</Link>
    </>
  );
}
