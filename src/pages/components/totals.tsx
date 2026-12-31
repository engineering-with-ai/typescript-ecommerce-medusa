import type { HttpTypes } from "@medusajs/types";
import type { ReactElement } from "react";
import { formatPrice } from "../price";

interface Props {
  readonly of: HttpTypes.StoreCart | HttpTypes.StoreOrder;
}

/**
 * Items, shipping and total of a cart or an order.
 * @param props Cart or order
 * @returns The list
 */
export function Totals({ of }: Props): ReactElement {
  const price = (amount: number): string =>
    formatPrice(amount, of.currency_code);
  return (
    <>
      <ul>
        {(of.items ?? []).map((item) => (
          <li key={item.id}>
            {item.quantity} × {item.product_title}
            {typeof item.metadata?.length_cm === "number"
              ? `, ${item.metadata.length_cm} cm`
              : null}
            : {price(item.unit_price * item.quantity)}
          </li>
        ))}
        {(of.shipping_methods ?? []).map((method) => (
          <li key={method.id}>
            {method.name}: {price(method.amount)}
          </li>
        ))}
      </ul>
      <p>
        Total: <strong data-testid="total">{price(of.total)}</strong>
      </p>
    </>
  );
}
