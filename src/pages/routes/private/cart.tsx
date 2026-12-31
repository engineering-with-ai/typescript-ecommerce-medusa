import type { HttpTypes } from "@medusajs/types";
import type { ReactElement } from "react";
import { Form, Link } from "react-router";
import { SubmitButton } from "../../components/submit-button";
import { Totals } from "../../components/totals";
import { currentCart, SHOP } from "../../shop.client";
import { textOf } from "../../form";
import type { Route } from "./+types/cart";

/**
 * Loads the cart.
 * @returns The cart, if there is one
 */
export async function clientLoader(): Promise<HttpTypes.StoreCart | null> {
  return currentCart();
}

/**
 * Removes one item.
 * @param args Route arguments
 * @returns Nothing, the page loads the cart again
 */
export async function clientAction({
  request,
}: Route.ClientActionArgs): Promise<null> {
  const form = await request.formData();
  await SHOP.store.cart.deleteLineItem(
    textOf(form, "cart_id"),
    textOf(form, "item_id"),
  );
  return null;
}

/**
 * Cart page.
 * @param props The cart
 * @returns The page
 */
export default function Cart({
  loaderData: cart,
}: Route.ComponentProps): ReactElement {
  const items = cart?.items ?? [];
  if (cart === null || items.length === 0) return <h1>Your cart is empty</h1>;
  return (
    <>
      <h1>Cart</h1>
      <Totals of={cart} />
      {items.map((item) => (
        <Form
          method="post"
          key={item.id}
          aria-label={`Remove ${item.product_title}`}
        >
          <input type="hidden" name="cart_id" value={cart.id} />
          <input type="hidden" name="item_id" value={item.id} />
          <SubmitButton>{`Remove ${item.product_title}`}</SubmitButton>
        </Form>
      ))}
      <Link to="/checkout">Checkout</Link>
    </>
  );
}
