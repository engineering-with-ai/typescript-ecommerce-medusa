import type { MedusaContainer } from "@medusajs/framework/types";
import { ContainerRegistrationKeys } from "@medusajs/framework/utils";
import { createInventoryLevelsWorkflow } from "@medusajs/medusa/core-flows";
import type { HttpTypes } from "@medusajs/types";
import { first } from "../../src/first";
import type { ExampleShop } from "../../src/scripts/example-shop";

interface RefusedRequest {
  readonly message: string;
  readonly config?: { readonly method?: string; readonly url?: string };
  readonly response?: { readonly status: number; readonly data: unknown };
}

/** What we use of the test runner's HTTP client, which comes without a type. */
interface Api {
  get<T>(url: string, config: object): Promise<{ data: T }>;
  post<T>(url: string, body: object, config: object): Promise<{ data: T }>;
  readonly interceptors: {
    readonly response: {
      use(answered: undefined, refused: (error: RefusedRequest) => never): void;
    };
  };
}

export const ADDRESS = {
  first_name: "Ada",
  last_name: "Example",
  address_1: "Street 1",
  postal_code: "10115",
  city: "Berlin",
  country_code: "de",
};

/**
 * Puts exactly one cart's worth of a product on the shelf.
 * @param container Medusa container
 * @param variantId Product that Medusa counts
 */
export async function stockForOneCart(
  container: MedusaContainer,
  variantId: string,
): Promise<void> {
  const query = container.resolve(ContainerRegistrationKeys.QUERY);
  const { data: variants } = await query.graph({
    entity: "variant",
    fields: ["inventory_items.inventory_item_id"],
    filters: { id: variantId },
  });
  const { data: locations } = await query.graph({
    entity: "stock_location",
    fields: ["id"],
  });
  const [item] = first(variants).inventory_items as {
    inventory_item_id: string;
  }[];
  await createInventoryLevelsWorkflow(container).run({
    input: {
      inventory_levels: [
        {
          inventory_item_id: item?.inventory_item_id ?? "",
          location_id: first(locations).id,
          stocked_quantity: 2,
        },
      ],
    },
  });
}

/**
 * Makes a refused request a plain error with Medusa's answer in it.
 * # Reason: Jest can't pass axios' own error between its processes and hangs
 * @param api HTTP client of the test runner
 */
export function showAnswers(api: Api): void {
  api.interceptors.response.use(undefined, ({ message, config, response }) => {
    throw new Error(
      `${config?.method} ${config?.url} → ${response?.status ?? message} ${JSON.stringify(response?.data)}`,
    );
  });
}

/**
 * Fills a cart up to the last step: 2 x 20 plus 5 shipping, and a way to pay.
 * @param api HTTP client of the test runner
 * @param shop From createExampleShop
 * @param providerId How the customer pays
 * @returns Ids of the cart, its payment collection and its payment session
 */
export async function cartToPay(
  api: Api,
  shop: ExampleShop,
  providerId: string,
): Promise<{ cartId: string; collectionId: string; sessionId: string }> {
  const store = { headers: { "x-publishable-api-key": shop.publishableKey } };
  const {
    data: { cart },
  } = await api.post<HttpTypes.StoreCartResponse>(
    "/store/carts",
    {
      region_id: shop.regionId,
      email: "ada@example.com",
      shipping_address: ADDRESS,
      billing_address: ADDRESS,
      items: [{ variant_id: shop.variantId, quantity: 2 }],
    },
    store,
  );
  const {
    data: { shipping_options: options },
  } = await api.get<HttpTypes.StoreShippingOptionListResponse>(
    `/store/shipping-options?cart_id=${cart.id}`,
    store,
  );
  await api.post(
    `/store/carts/${cart.id}/shipping-methods`,
    { option_id: first(options).id },
    store,
  );
  const {
    data: { payment_collection: payment },
  } = await api.post<HttpTypes.StorePaymentCollectionResponse>(
    "/store/payment-collections",
    { cart_id: cart.id },
    store,
  );
  const { data } = await api.post<HttpTypes.StorePaymentCollectionResponse>(
    `/store/payment-collections/${payment.id}/payment-sessions`,
    { provider_id: providerId },
    store,
  );
  return {
    cartId: cart.id,
    collectionId: payment.id,
    sessionId: first(data.payment_collection.payment_sessions ?? []).id,
  };
}

/**
 * Every order there is, with what was really paid for it.
 * @param container Medusa container
 * @returns Cart and amount per order
 */
export async function paidOrders(
  container: MedusaContainer,
): Promise<{ cartId?: string; paid: number }[]> {
  const { data } = await container
    .resolve(ContainerRegistrationKeys.QUERY)
    .graph({
      entity: "order",
      fields: ["cart.id", "payment_collections.captured_amount"],
    });
  return data.map((order) => ({
    cartId: order.cart?.id,
    paid: Number(order.payment_collections?.[0]?.captured_amount),
  }));
}
