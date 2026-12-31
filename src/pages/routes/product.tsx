import type { HttpTypes } from "@medusajs/types";
import type { ReactElement } from "react";
import { data, Form, redirect } from "react-router";
import { SubmitButton } from "../components/submit-button";
import { formatPrice } from "../price";
import { addToCart, orError } from "../shop.client";
import { findProducts } from "../shop.server";
import { textOf } from "../form";
import type { Route } from "./+types/product";

/**
 * Loads one product.
 * @param args Route arguments
 * @returns The product
 * @throws 404 if there is none
 */
export async function loader({
  params,
}: Route.LoaderArgs): Promise<HttpTypes.StoreProduct> {
  const { products } = await findProducts({ handle: params.handle, limit: 1 });
  const [product] = products;
  if (product === undefined) throw data(null, { status: 404 });
  return product;
}

/**
 * Adds the product to the cart, in the browser.
 * @param args Route arguments
 * @returns The way to the cart, or why it didn't work
 */
export async function clientAction({
  request,
}: Route.ClientActionArgs): Promise<Response | { error: string }> {
  const form = await request.formData();
  const length = form.get("length_cm");
  const result = await orError(() =>
    addToCart(
      textOf(form, "variant_id"),
      length === null ? undefined : Number(length),
    ),
  );
  return result ?? redirect("/cart");
}

/**
 * Product page.
 * @param props Product, and the error of the last try
 * @returns The page
 */
export default function Product({
  loaderData: product,
  actionData,
}: Route.ComponentProps): ReactElement {
  const byLength = product.metadata?.sold_by_length === true;
  return (
    <>
      <h1>{product.title}</h1>
      <p>{product.description}</p>
      {(product.variants ?? []).map((variant) => {
        const price = variant.calculated_price;
        if (price?.calculated_amount == null || price.currency_code == null)
          return null;
        return (
          <Form method="post" key={variant.id}>
            <input type="hidden" name="variant_id" value={variant.id} />
            <p>
              {variant.title}:{" "}
              {formatPrice(price.calculated_amount, price.currency_code)}
              {byLength ? " per metre" : null}
            </p>
            {byLength ? (
              <label>
                Length in cm{" "}
                <input
                  name="length_cm"
                  type="number"
                  min={1}
                  max={10_000}
                  required
                />
              </label>
            ) : null}
            <SubmitButton>Add to cart</SubmitButton>
          </Form>
        );
      })}
      {actionData ? <p role="alert">{actionData.error}</p> : null}
    </>
  );
}
