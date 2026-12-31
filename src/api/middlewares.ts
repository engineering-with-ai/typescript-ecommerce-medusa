import {
  defineMiddlewares,
  validateAndTransformBody,
  type MedusaNextFunction,
  type MedusaRequest,
  type MedusaResponse,
} from "@medusajs/framework/http";
import { MedusaError } from "@medusajs/framework/utils";
import { z } from "@medusajs/framework/zod";
import { CutItem } from "./store/carts/[id]/cut-items/validators";

interface ItemBody {
  readonly metadata?: Record<string, unknown> | null;
  readonly items?: readonly ItemBody[];
}

/**
 * Keeps length_cm trustworthy: Medusa's own cart routes take any metadata, so a
 * shopper could pay for 50 cm and then ask for 500.
 * @param req Request to one of Medusa's cart routes
 * @param _res Unused
 * @param next Continues, or fails with 400
 */
function refuseLength(
  req: MedusaRequest,
  _res: MedusaResponse,
  next: MedusaNextFunction,
): void {
  const body = (req.body ?? {}) as ItemBody;
  const forged = [body, ...(body.items ?? [])].some(
    (item) => "length_cm" in (item.metadata ?? {}),
  );
  next(
    forged
      ? new MedusaError(
          MedusaError.Types.INVALID_DATA,
          "length_cm is set by cut-items only",
        )
      : undefined,
  );
}

export default defineMiddlewares({
  routes: [
    {
      matcher: "/store/carts/:id/cut-items",
      method: "POST",
      middlewares: [validateAndTransformBody(CutItem)],
    },
    // Reason: Medusa hands `data` from the browser on to Stripe. With capture_method "manual"
    // a shopper would get an order whose money is only reserved, never taken
    {
      matcher: "/store/payment-collections/:id/payment-sessions",
      method: "POST",
      middlewares: [
        validateAndTransformBody(z.strictObject({ provider_id: z.string() })),
      ],
    },
    { matcher: "/store/carts", method: "POST", middlewares: [refuseLength] },
    {
      matcher: "/store/carts/:id/line-items",
      method: "POST",
      middlewares: [refuseLength],
    },
    {
      matcher: "/store/carts/:id/line-items/:line_id",
      method: "POST",
      middlewares: [refuseLength],
    },
  ],
});
