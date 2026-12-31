import type { ReactElement } from "react";
import { Link } from "react-router";
import { completeCart } from "../../shop.client";

/**
 * Where Stripe sends the customer after paying. What the address says doesn't count, Medusa asks Stripe.
 * @returns Nothing if the payment isn't confirmed yet
 * @throws A redirect to the order
 */
export async function clientLoader(): Promise<null> {
  const result = await completeCart();
  if (result instanceof Response) throw result;
  return null;
}

/**
 * Only shown while there's no order. Some banks take a while, Stripe's message makes the order then.
 * @returns The page
 */
export default function Paid(): ReactElement {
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
