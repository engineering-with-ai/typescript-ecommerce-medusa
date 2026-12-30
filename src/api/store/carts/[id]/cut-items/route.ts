import type { MedusaRequest, MedusaResponse } from "@medusajs/framework/http";
import type { ProductVariantDTO } from "@medusajs/framework/types";
import {
  ContainerRegistrationKeys,
  MedusaError,
  QueryContext,
} from "@medusajs/framework/utils";
import { addToCartWorkflow } from "@medusajs/medusa/core-flows";
import { first } from "../../../../../first";
import { lengthPrice } from "../../../../../pricing/length-price";
import type { CutItemType } from "./validators";

// Reason: Medusa adds calculated_price at query time, so its generated type lacks it
type PricedVariant = ProductVariantDTO & {
  readonly calculated_price?: { readonly calculated_amount: number | null };
};

/**
 * Adds a piece cut to length. The price comes from the database, never from the request.
 * Medusa removes such items when the cart changes region, since their price was fixed in the old currency.
 * @param req Cart id in the path, CutItem as the body
 * @param res Answers with the updated cart
 */
export async function POST(
  req: MedusaRequest<CutItemType>,
  res: MedusaResponse,
): Promise<void> {
  const query = req.scope.resolve(ContainerRegistrationKeys.QUERY);
  const { variant_id, quantity, length_cm } = req.validatedBody;
  const { data: carts } = await query.graph(
    {
      entity: "cart",
      fields: ["id", "region_id", "currency_code"],
      filters: { id: req.params.id },
    },
    { throwIfKeyNotFound: true },
  );
  const cart = first(carts);
  const { data: variants } = await query.graph({
    entity: "variant",
    fields: ["id", "product.metadata", "calculated_price.*"],
    filters: { id: variant_id },
    context: {
      calculated_price: QueryContext({
        region_id: cart.region_id,
        currency_code: cart.currency_code,
      }),
    },
  });
  const variant = variants[0] as unknown as PricedVariant | undefined;
  const pricePerMetre = variant?.calculated_price?.calculated_amount;
  // Reason: otherwise any product could be bought as a 1 cm piece
  if (
    variant?.product?.metadata?.sold_by_length !== true ||
    pricePerMetre == null
  ) {
    throw new MedusaError(
      MedusaError.Types.INVALID_DATA,
      "This product isn't sold by length",
    );
  }

  await addToCartWorkflow(req.scope).run({
    input: {
      cart_id: cart.id,
      items: [
        {
          variant_id,
          quantity,
          unit_price: lengthPrice(pricePerMetre, length_cm, cart.currency_code),
          metadata: { length_cm },
        },
      ],
    },
  });
  const {
    data: [updated],
  } = await query.graph({
    entity: "cart",
    fields: ["id", "currency_code", "total", "items.*"],
    filters: { id: cart.id },
  });
  res.json({ cart: updated });
}
