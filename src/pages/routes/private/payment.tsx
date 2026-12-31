import type { HttpTypes } from "@medusajs/types";
import type { ReactElement } from "react";
import { Form, redirect } from "react-router";
import { StripeForm } from "../../components/stripe-form";
import { SubmitButton } from "../../components/submit-button";
import { Totals } from "../../components/totals";
import { textOf } from "../../form";
import { formatPrice } from "../../price";
import {
  completeCart,
  currentCart,
  orError,
  SHOP,
  STRIPE_KEY,
} from "../../shop.client";
import type { Route } from "./+types/payment";

const MANUAL_PAYMENT = "pp_system_default";
const STRIPE = "pp_stripe_stripe";

interface Payment {
  readonly cart: HttpTypes.StoreCart;
  readonly options: HttpTypes.StoreCartShippingOption[];
  /** Ways to pay, as switched on for the cart's region in the admin */
  readonly providers: string[];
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
  const [{ shipping_options: options }, { payment_providers }] =
    await Promise.all([
      SHOP.store.fulfillment.listCartOptions({ cart_id: cart.id }),
      SHOP.store.payment.listPaymentProviders({
        region_id: cart.region_id ?? "",
      }),
    ]);
  const providers = payment_providers.map(({ id }) => id);
  const [option] = options;
  if ((cart.shipping_methods ?? []).length > 0 || option === undefined)
    return { cart, options, providers };
  await SHOP.store.cart.addShippingMethod(cart.id, { option_id: option.id });
  return { cart: (await currentCart()) ?? cart, options, providers };
}

/**
 * Changes the shipping, or starts the payment. The manual one is done at once, Stripe needs its form first.
 * @param args Route arguments
 * @returns The way to the order, what Stripe's form needs, or why it didn't work
 */
export async function clientAction({
  request,
}: Route.ClientActionArgs): Promise<
  Response | { error: string } | { clientSecret: string } | null
> {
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
  const providerId = textOf(form, "provider_id");
  const started = await orError(() =>
    SHOP.store.payment.initiatePaymentSession(cart, {
      provider_id: providerId,
    }),
  );
  if ("error" in started) return started;
  if (providerId !== STRIPE) return completeCart();
  const session = started.payment_collection.payment_sessions?.find(
    ({ provider_id }) => provider_id === STRIPE,
  );
  return { clientSecret: String(session?.data.client_secret) };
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
  const { cart, options, providers } = loaderData;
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
      {chosen !== undefined && providers.includes(MANUAL_PAYMENT) ? (
        <Form method="post">
          <input type="hidden" name="provider_id" value={MANUAL_PAYMENT} />
          <SubmitButton>Place order</SubmitButton>
        </Form>
      ) : null}
      {chosen !== undefined &&
      providers.includes(STRIPE) &&
      STRIPE_KEY !== undefined ? (
        <Form method="post">
          <input type="hidden" name="provider_id" value={STRIPE} />
          <SubmitButton>Pay online</SubmitButton>
        </Form>
      ) : null}
      {actionData &&
      "clientSecret" in actionData &&
      STRIPE_KEY !== undefined ? (
        <StripeForm
          publishableKey={STRIPE_KEY}
          clientSecret={actionData.clientSecret}
          label={`Pay ${formatPrice(cart.total, cart.currency_code)}`}
        />
      ) : null}
      {actionData && "error" in actionData ? (
        <p role="alert">{actionData.error}</p>
      ) : null}
    </>
  );
}
