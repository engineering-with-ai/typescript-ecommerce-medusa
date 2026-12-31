import type { HttpTypes } from "@medusajs/types";
import type { ReactElement } from "react";
import { Totals } from "../../components/totals";
import { SHOP } from "../../shop.client";
import type { Route } from "./+types/order";

/**
 * Loads one order.
 * @param args Route arguments
 * @returns The order
 */
export async function clientLoader({
  params,
}: Route.ClientLoaderArgs): Promise<HttpTypes.StoreOrder> {
  const { order } = await SHOP.store.order.retrieve(params.id);
  return order;
}

/**
 * Order page, also the "thank you" after buying.
 * @param props The order
 * @returns The page
 */
export default function Order({
  loaderData: order,
}: Route.ComponentProps): ReactElement {
  return (
    <>
      <h1>Order {order.display_id}</h1>
      <p>Thank you. We have your order.</p>
      <Totals of={order} />
    </>
  );
}
