import Medusa from "@medusajs/js-sdk";
import type { HttpTypes } from "@medusajs/types";
import { loadConfig, type ConfigType } from "../config";
import { first } from "../first";

const CONFIG = loadConfig();

/** What the browser needs to talk to Medusa itself. */
export interface BrowserConfig {
  readonly apiUrl: ConfigType["apiUrl"];
  readonly pagesUrl: ConfigType["pagesUrl"];
  readonly publishableKey: string;
  /** Only there when Stripe is on. */
  readonly stripePublishableKey?: ConfigType["stripePublishableKey"];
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
  return {
    apiUrl: CONFIG.apiUrl,
    pagesUrl: CONFIG.pagesUrl,
    publishableKey: publishable_key,
    stripePublishableKey: CONFIG.stripePublishableKey,
  };
}

/**
 * Talks to Medusa as nobody in particular.
 * @returns Client without a customer
 */
async function connect(): Promise<Medusa> {
  const { publishableKey } = await browserConfig();
  return new Medusa({
    baseUrl: CONFIG.internalApiUrl,
    publishableKey,
    auth: { type: "session" },
  });
}

/** Some of the shop's products, and how many there are in total. */
export interface ProductList {
  readonly products: HttpTypes.StoreProduct[];
  readonly count: number;
}

/**
 * The one place pages get their products from. Never sends anything about the customer,
 * so these pages are the same for everyone.
 * @param query Medusa's product filters. Without a limit Medusa stops at 50
 * @returns Products with the price of the shop's first region
 */
export async function findProducts(
  query: HttpTypes.StoreProductListParams,
): Promise<ProductList> {
  const sdk = await connect();
  const { regions } = await sdk.store.region.list({ limit: 1 });
  if (regions.length === 0) return { products: [], count: 0 };
  return sdk.store.product.list({
    ...query,
    region_id: first(regions).id,
    fields: "*variants.calculated_price,+variants.inventory_quantity,+metadata",
  });
}

const HANDLES_PER_REQUEST = 1000;

/**
 * Finds every product's handle, however many there are.
 * @param offset Where to go on
 * @returns All handles from there
 */
export async function findHandles(offset = 0): Promise<string[]> {
  const sdk = await connect();
  const { products, count } = await sdk.store.product.list({
    limit: HANDLES_PER_REQUEST,
    offset,
    order: "handle",
    fields: "handle",
  });
  const handles = products.map((product) => product.handle);
  const next = offset + HANDLES_PER_REQUEST;
  return next < count ? [...handles, ...(await findHandles(next))] : handles;
}
