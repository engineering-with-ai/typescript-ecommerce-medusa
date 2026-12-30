import type { MedusaRequest, MedusaResponse } from "@medusajs/framework/http";
import { ContainerRegistrationKeys } from "@medusajs/framework/utils";
import { first } from "../../first";

/**
 * Tells the pages which key to send with every store request. Not a secret: each browser gets it.
 * Reason: Medusa makes the key up on its first start, so it can't be in cfg.yml.
 * @param req Unused
 * @param res Answers with the oldest key that still works
 */
export async function GET(
  req: MedusaRequest,
  res: MedusaResponse,
): Promise<void> {
  const { data: keys } = await req.scope
    .resolve(ContainerRegistrationKeys.QUERY)
    .graph({
      entity: "api_key",
      fields: ["token"],
      filters: { type: "publishable", revoked_at: null },
      pagination: { take: 1, order: { created_at: "ASC" } },
    });
  res.json({ publishable_key: first(keys).token });
}
