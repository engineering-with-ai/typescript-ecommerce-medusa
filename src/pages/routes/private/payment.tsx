import type { HttpTypes } from "@medusajs/types";
import type { ReactElement } from "react";
import { Form, redirect } from "react-router";
import { SubmitButton } from "../../components/submit-button";
import { Totals } from "../../components/totals";
import { textOf } from "../../form";
import { formatPrice } from "../../price";
import { currentCart, forgetCart, orError, SHOP } from "../../shop.client";
import type { Route } from "./+types/payment";

const MANUAL_PAYMENT = "pp_system_default";

interface Payment {
  readonly cart: HttpTypes.StoreCart;
  readonly options: HttpTypes.StoreCartShippingOption[];
}

/**
 * Loads cart and shipping options. Picks the first option, so the total is always complete.
 * @returns Both
 * @throws A redirect if a step is missing
 */
export async function clientLoader(): Promise<Payment> {
  const cart = await currentCart();
  if (cart === null || (cart.items ?? []).length === 0) throw redirect("/cart");
  if ((cart.shipping_address?.address_1 ?? "") === "")
    throw redirect("/checkout");
  const { shipping_options: options } =
    await SHOP.store.fulfillment.listCartOptions({ cart_id: cart.id });
  const [option] = options;
  if ((cart.shipping_methods ?? []).length > 0 || option === undefined)
    return { cart, options };
  await SHOP.store.cart.addShippingMethod(cart.id, { option_id: option.id });
  return { cart: (await currentCart()) ?? cart, options };
}

/**
 * Changes the shipping, or pays and turns the cart into an order.
 * @param args Route arguments
 * @returns The way to the order, or why it didn't work
 */
export async function clientAction({
  request,
}: Route.ClientActionArgs): Promise<Response | { error: string } | null> {
  const form = await request.formData();
  const cart = await currentCart();
  if (cart === null) return redirect("/cart");
  if (form.has("option_id")) {
    const changed = await orError(() =>
      SHOP.store.cart.addShippingMethod(cart.id, {
        option_id: textOf(form, "option_id"),
      }),
    );
    return "error" in changed ? changed : null;
  }
  const result = await orError(async () => {
    await SHOP.store.payment.initiatePaymentSession(cart, {
      provider_id: MANUAL_PAYMENT,
    });
    return SHOP.store.cart.complete(cart.id);
  });
  if ("type" in result && result.type === "order") {
    forgetCart();
    return redirect(`/orders/${result.order.id}`);
  }
  return {
    error:
      typeof result.error === "string" ? result.error : result.error.message,
  };
}

/**
 * Last step of the checkout.
 * @param props Cart and shipping options, and the error of the last try
 * @returns The page
 */
export default function PaymentPage({
  loaderData,
  actionData,
}: Route.ComponentProps): ReactElement {
  const { cart, options } = loaderData;
  const chosen = cart.shipping_methods?.[0]?.shipping_option_id;
  return (
    <>
      <h1>Shipping and payment</h1>
      {options.length === 0 ? (
        <p role="alert">We don&apos;t ship to this address</p>
      ) : null}
      {options
        .filter((option) => option.id !== chosen)
        .map((option) => (
          <Form method="post" key={option.id}>
            <input type="hidden" name="option_id" value={option.id} />
            <SubmitButton>{`Ship with ${option.name}, ${formatPrice(option.amount, cart.currency_code)}`}</SubmitButton>
          </Form>
        ))}
      <Totals of={cart} />
      {chosen === undefined ? null : (
        <Form method="post">
          <SubmitButton>Place order</SubmitButton>
        </Form>
      )}
      {actionData ? <p role="alert">{actionData.error}</p> : null}
    </>
  );
}
