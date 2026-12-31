import Medusa from "@medusajs/js-sdk";
import type { HttpTypes } from "@medusajs/types";
import { loadConfig, type ConfigType } from "../config";
import { first } from "../first";

const CONFIG = loadConfig();

/** What the browser needs to talk to Medusa itself. */
export interface BrowserConfig {
  readonly apiUrl: ConfigType["apiUrl"];
  readonly publishableKey: string;
}

/**
 * Asks Medusa for its public key and hands it to the browser.
 * @returns Config that's safe to put into any page
 */
export async function browserConfig(): Promise<BrowserConfig> {
  const answer = await fetch(`${CONFIG.internalApiUrl}/publishable-key`);
  if (!answer.ok) throw new Error(`Medusa answered ${answer.status}`);
  const { publishable_key } = (await answer.json()) as {
    publishable_key: string;
  };
  return { apiUrl: CONFIG.apiUrl, publishableKey: publishable_key };
}

/**
 * The one place pages get their products from. Never sends anything about the customer,
 * so these pages are the same for everyone.
 * @param query Medusa's product filters
 * @returns Products with the price of the shop's first region
 */
export async function findProducts(
  query: HttpTypes.StoreProductListParams = {},
): Promise<HttpTypes.StoreProduct[]> {
  const { publishableKey } = await browserConfig();
  const sdk = new Medusa({
    baseUrl: CONFIG.internalApiUrl,
    publishableKey,
    auth: { type: "session" },
  });
  const { regions } = await sdk.store.region.list({ limit: 1 });
  if (regions.length === 0) return [];
  const { products } = await sdk.store.product.list({
    ...query,
    region_id: first(regions).id,
    fields: "*variants.calculated_price,+metadata",
  });
  return products;
}
