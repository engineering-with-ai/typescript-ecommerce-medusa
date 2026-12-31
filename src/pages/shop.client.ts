import Medusa, { FetchError } from "@medusajs/js-sdk";
import type { HttpTypes } from "@medusajs/types";
import { redirect } from "react-router";
import { first } from "../first";

const CART_KEY = "cart_id";
const { apiUrl, publishableKey, stripePublishableKey } =
  document.documentElement.dataset;

/** Stripe's public key, if Stripe is on. */
export const STRIPE_KEY = stripePublishableKey;

/** Medusa, as seen from the browser. The customer is a cookie that scripts can't read. */
export const SHOP = new Medusa({
  baseUrl: apiUrl ?? "",
  publishableKey,
  // Reason: signing up parks a token in localStorage unless told otherwise
  auth: { type: "session", jwtTokenStorageMethod: "memory" },
});

/** What the page says when somebody else got the last one. */
export const SOLD_OUT = "Sorry, something in your cart is sold out";

/**
 * Turns Medusa's refusal into something a customer understands.
 * # Reason: there's no code for sold out, only the text. tests/stripe.test.ts notices if either changes
 * @param refusal What the SDK throws
 * @returns A sentence for the page
 */
function sentenceFor({ code, message }: FetchError): string {
  if (message.startsWith("Not enough stock")) return SOLD_OUT;
  if (code === "payment_session_already_paid")
    return "We're still checking your payment. Please try again in a minute.";
  return message;
}

/**
 * Runs a request and turns Medusa's refusal into a sentence for the page.
 * @param work Request to run
 * @returns Its result, or what went wrong
 */
export async function orError<T>(
  work: () => Promise<T>,
): Promise<T | { error: string }> {
  try {
    return await work();
  } catch (error) {
    if (error instanceof FetchError) return { error: sentenceFor(error) };
    throw error;
  }
}

/**
 * Who is signed in.
 * @returns The customer, or null for a guest
 */
export async function currentCustomer(): Promise<HttpTypes.StoreCustomer | null> {
  try {
    return (await SHOP.store.customer.retrieve()).customer;
  } catch (error) {
    if (error instanceof FetchError && error.status === 401) return null;
    throw error;
  }
}

/**
 * The cart this browser is filling.
 * @returns The cart, or null if there is none or it became an order
 */
export async function currentCart(): Promise<HttpTypes.StoreCart | null> {
  const id = localStorage.getItem(CART_KEY);
  if (id === null) return null;
  try {
    const { cart } = await SHOP.store.cart.retrieve(id, {
      fields:
        "+completed_at,*items,*shipping_methods,*region.countries,*shipping_address",
    });
    // Reason: the SDK's type leaves completed_at out
    const { completed_at } = cart as { completed_at?: string | null };
    return completed_at == null ? cart : null;
  } catch (error) {
    if (error instanceof FetchError && error.status === 404) return null;
    throw error;
  }
}

/**
 * Turns the cart into an order. Medusa refuses if it isn't paid, and answers with the same order if asked twice.
 * @returns The way to the order, or why there is none
 */
export async function completeCart(): Promise<Response | { error: string }> {
  const id = localStorage.getItem(CART_KEY);
  if (id === null) return redirect("/cart");
  const result = await orError(() => SHOP.store.cart.complete(id));
  if ("type" in result && result.type === "order") {
    forgetCart();
    return redirect(`/orders/${result.order.id}`);
  }
  return {
    error:
      typeof result.error === "string" ? result.error : result.error.message,
  };
}

/** Starts over with an empty cart. */
export function forgetCart(): void {
  localStorage.removeItem(CART_KEY);
}

/**
 * Puts a product into the cart. The server works out the price.
 * @param variantId What to add
 * @param lengthCm Only for products sold by length
 */
export async function addToCart(
  variantId: string,
  lengthCm?: number,
): Promise<void> {
  const id = (await currentCart())?.id ?? (await startCart());
  if (lengthCm === undefined) {
    await SHOP.store.cart.createLineItem(id, {
      variant_id: variantId,
      quantity: 1,
    });
    return;
  }
  await SHOP.client.fetch(`/store/carts/${id}/cut-items`, {
    method: "POST",
    body: { variant_id: variantId, quantity: 1, length_cm: lengthCm },
  });
}

/**
 * Creates the cart. Medusa ties it to the customer if one is signed in.
 * @returns Its id
 */
async function startCart(): Promise<string> {
  const { regions } = await SHOP.store.region.list({ limit: 1 });
  const { cart } = await SHOP.store.cart.create({
    region_id: first(regions).id,
  });
  localStorage.setItem(CART_KEY, cart.id);
  return cart.id;
}
