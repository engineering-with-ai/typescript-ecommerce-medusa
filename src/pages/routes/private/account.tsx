import type { HttpTypes } from "@medusajs/types";
import type { ReactElement } from "react";
import { Form, Link } from "react-router";
import { match } from "ts-pattern";
import { SubmitButton } from "../../components/submit-button";
import { formatPrice } from "../../price";
import {
  currentCart,
  currentCustomer,
  forgetCart,
  orError,
  SHOP,
} from "../../shop.client";
import { textOf } from "../../form";
import type { Route } from "./+types/account";

interface Account {
  readonly customer: HttpTypes.StoreCustomer;
  readonly orders: HttpTypes.StoreOrder[];
}

interface Credentials {
  readonly email: string;
  readonly password: string;
}

/**
 * Loads the customer and their orders.
 * @returns Both, or null for a guest
 */
export async function clientLoader(): Promise<Account | null> {
  const customer = await currentCustomer();
  if (customer === null) return null;
  const { orders } = await SHOP.store.order.list({ order: "-created_at" });
  return { customer, orders };
}

/**
 * Signs in and takes a cart filled as a guest along.
 * @param credentials Email and password
 */
async function signIn(credentials: Credentials): Promise<void> {
  await SHOP.auth.login("customer", "emailpass", credentials);
  const cart = await currentCart();
  if (cart !== null) await SHOP.store.cart.transferCart(cart.id);
}

/**
 * Creates the account, then signs in.
 * @param credentials Email and password
 */
async function signUp(credentials: Credentials): Promise<void> {
  const token = await SHOP.auth.register("customer", "emailpass", credentials);
  // Reason: this token only says "may create a customer", so it isn't a session yet
  await SHOP.store.customer.create(
    { email: credentials.email },
    {},
    { authorization: `Bearer ${token}` },
  );
  await signIn(credentials);
}

/** Signs out. The cart holds an email and an address, so it goes too. */
async function signOut(): Promise<void> {
  await SHOP.auth.logout();
  forgetCart();
}

/**
 * Signs in, up or out.
 * @param args Route arguments
 * @returns Why it didn't work, if it didn't
 */
export async function clientAction({
  request,
}: Route.ClientActionArgs): Promise<{ error: string } | undefined> {
  const form = await request.formData();
  const credentials = (): Credentials => ({
    email: textOf(form, "email"),
    password: textOf(form, "password"),
  });
  const result = await orError(() =>
    match(form.get("intent"))
      .with("sign-up", () => signUp(credentials()))
      .with("sign-in", () => signIn(credentials()))
      .otherwise(signOut),
  );
  return result ?? undefined;
}

/**
 * Orders for a customer, sign-in and sign-up for a guest.
 * @param props Customer and orders, and the error of the last try
 * @returns The page
 */
export default function AccountPage({
  loaderData,
  actionData,
}: Route.ComponentProps): ReactElement {
  return (
    <>
      <h1>Account</h1>
      {loaderData === null ? <Guest /> : <Customer {...loaderData} />}
      {actionData ? <p role="alert">{actionData.error}</p> : null}
    </>
  );
}

/**
 * Orders and the way out.
 * @param props Customer and orders
 * @returns That part of the page
 */
function Customer({ customer, orders }: Account): ReactElement {
  return (
    <>
      <p>Signed in as {customer.email}</p>
      <ul>
        {orders.map((order) => (
          <li key={order.id}>
            <Link to={`/orders/${order.id}`}>
              Order {order.display_id},{" "}
              {formatPrice(order.total, order.currency_code)}
            </Link>
          </li>
        ))}
      </ul>
      <Form method="post">
        <input type="hidden" name="intent" value="sign-out" />
        <SubmitButton>Sign out</SubmitButton>
      </Form>
    </>
  );
}

/**
 * Both forms for a guest.
 * @returns That part of the page
 */
function Guest(): ReactElement {
  return (
    <>
      <CredentialsForm
        intent="sign-in"
        label="Sign in"
        autoComplete="current-password"
      />
      <CredentialsForm
        intent="sign-up"
        label="Create account"
        autoComplete="new-password"
      />
    </>
  );
}

/**
 * Email, password and a button.
 * @param props What it does, how it's called and what the browser may fill in
 * @returns The form
 */
function CredentialsForm(props: {
  readonly intent: "sign-in" | "sign-up";
  readonly label: string;
  readonly autoComplete: "current-password" | "new-password";
}): ReactElement {
  const { intent, label, autoComplete } = props;
  return (
    <Form method="post" aria-label={label}>
      <input type="hidden" name="intent" value={intent} />
      <label>
        Email <input name="email" type="email" autoComplete="email" required />
      </label>
      <label>
        Password{" "}
        <input
          name="password"
          type="password"
          autoComplete={autoComplete}
          minLength={8}
          required
        />
      </label>
      <SubmitButton>{label}</SubmitButton>
    </Form>
  );
}
