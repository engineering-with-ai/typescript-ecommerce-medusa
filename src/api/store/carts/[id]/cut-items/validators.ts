import { z } from "@medusajs/framework/zod";

// Reason: strict, so a price sent by the browser is refused instead of silently dropped
export const CutItem = z.strictObject({
  variant_id: z.string(),
  quantity: z.number().int().positive(),
  length_cm: z.number().int().min(1).max(10_000),
});

export type CutItemType = z.infer<typeof CutItem>;
