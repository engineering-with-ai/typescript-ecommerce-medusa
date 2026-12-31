import type { HttpTypes } from "@medusajs/types";
import type { ReactElement } from "react";
import { data, Form, redirect } from "react-router";
import { SubmitButton } from "../../components/submit-button";
import { describePage } from "../../describe-page";
import { isSoldByLength, offersOf, productData } from "../../offers";
import { formatPrice } from "../../price";
import { addToCart, orError } from "../../shop.client";
import { findProducts } from "../../shop.server";
import { textOf } from "../../form";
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
 * Describes the product, for people who share it and for search engines.
 * @param args Route arguments
 * @returns Tags for the head
 */
export function meta({
  matches,
  loaderData: product,
}: Route.MetaArgs): Route.MetaDescriptors {
  const config = matches[0].loaderData;
  const path = `/products/${product.handle}`;
  return [
    ...describePage(config, {
      path,
      title: product.title,
      description: product.description ?? product.title,
      picture: product.thumbnail,
    }),
    productData(product, `${config.pagesUrl}${path}`),
  ];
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
  const byLength = isSoldByLength(product);
  return (
    <>
      <h1>{product.title}</h1>
      {product.thumbnail != null ? (
        // Reason: a fixed square, so nothing moves when the picture arrives
        <img
          src={product.thumbnail}
          alt={product.title}
          width={600}
          height={600}
          style={{
            maxWidth: "100%",
            height: "auto",
            aspectRatio: "1",
            objectFit: "contain",
          }}
        />
      ) : null}
      <p>{product.description}</p>
      {offersOf(product).map(({ variant, amount, currency, inStock }) => (
        <Form method="post" key={variant.id}>
          <input type="hidden" name="variant_id" value={variant.id} />
          <p>
            {variant.title}:{" "}
            <span data-testid="price">
              {formatPrice(amount, currency)}
              {byLength ? " per metre" : null}
            </span>
          </p>
          <p>{inStock ? "In stock" : "Sold out"}</p>
          {inStock && byLength ? (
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
          {inStock ? <SubmitButton>Add to cart</SubmitButton> : null}
        </Form>
      ))}
      {actionData ? <p role="alert">{actionData.error}</p> : null}
    </>
  );
}
