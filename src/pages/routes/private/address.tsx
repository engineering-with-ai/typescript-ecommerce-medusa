import type { HttpTypes } from "@medusajs/types";
import type { ReactElement } from "react";
import { Form, redirect } from "react-router";
import { SubmitButton } from "../../components/submit-button";
import { currentCart, currentCustomer, orError, SHOP } from "../../shop.client";
import type { Route } from "./+types/address";

const FIELDS = [
  { name: "first_name", label: "First name", autoComplete: "given-name" },
  { name: "last_name", label: "Last name", autoComplete: "family-name" },
  { name: "address_1", label: "Address", autoComplete: "address-line1" },
  { name: "postal_code", label: "Postal code", autoComplete: "postal-code" },
  { name: "city", label: "City", autoComplete: "address-level2" },
] as const;

interface Checkout {
  readonly cart: HttpTypes.StoreCart;
  readonly email: string;
}

/**
 * Loads the cart and, for a signed-in customer, their email.
 * @returns Both
 * @throws A redirect if there is nothing to buy
 */
export async function clientLoader(): Promise<Checkout> {
  const [cart, customer] = await Promise.all([
    currentCart(),
    currentCustomer(),
  ]);
  if (cart === null || (cart.items ?? []).length === 0) throw redirect("/cart");
  return { cart, email: customer?.email ?? cart.email ?? "" };
}

/**
 * Saves where the order goes.
 * @param args Route arguments
 * @returns The way to payment, or why it didn't work
 */
export async function clientAction({
  request,
}: Route.ClientActionArgs): Promise<Response | { error: string }> {
  const { cart_id, email, ...address } = Object.fromEntries(
    await request.formData(),
  ) as Record<string, string>;
  const result = await orError(() =>
    SHOP.store.cart.update(cart_id ?? "", {
      email,
      shipping_address: address,
      billing_address: address,
    }),
  );
  return "error" in result ? result : redirect("/checkout/payment");
}

/**
 * First step of the checkout.
 * @param props Cart and email, and the error of the last try
 * @returns The page
 */
export default function Address({
  loaderData,
  actionData,
}: Route.ComponentProps): ReactElement {
  const { cart, email } = loaderData;
  return (
    <>
      <h1>Where should it go?</h1>
      <Form method="post">
        <input type="hidden" name="cart_id" value={cart.id} />
        <label>
          Email{" "}
          <input
            name="email"
            type="email"
            autoComplete="email"
            defaultValue={email}
            required
          />
        </label>
        {FIELDS.map(({ name, label, autoComplete }) => (
          <label key={name}>
            {label}{" "}
            <input
              name={name}
              autoComplete={autoComplete}
              defaultValue={cart.shipping_address?.[name] ?? ""}
              required
            />
          </label>
        ))}
        <label>
          Country{" "}
          <select name="country_code" autoComplete="country">
            {(cart.region?.countries ?? []).map((country) => (
              <option key={country.iso_2} value={country.iso_2}>
                {country.display_name}
              </option>
            ))}
          </select>
        </label>
        <SubmitButton>Continue</SubmitButton>
      </Form>
      {actionData ? <p role="alert">{actionData.error}</p> : null}
    </>
  );
}
