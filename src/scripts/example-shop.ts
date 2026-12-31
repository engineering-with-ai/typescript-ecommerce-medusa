import type { MedusaContainer } from "@medusajs/framework/types";
import {
  ContainerRegistrationKeys,
  Modules,
  ProductStatus,
} from "@medusajs/framework/utils";
import {
  createDefaultsWorkflow,
  createProductsWorkflow,
  createRegionsWorkflow,
  createShippingOptionsWorkflow,
  createShippingProfilesWorkflow,
  createStockLocationsWorkflow,
  linkSalesChannelsToStockLocationWorkflow,
} from "@medusajs/medusa/core-flows";
import { loadConfig } from "../config";
import { first } from "../first";

const CONFIG = loadConfig();

export interface ExampleShop {
  readonly publishableKey: string;
  readonly regionId: string;
  readonly variantId: string;
  readonly byLengthVariantId: string;
}

/**
 * Fills an empty database with the least a shop needs to sell something.
 * @param container Medusa container of the running app
 * @returns Ids the pages would know
 */
export async function createExampleShop(
  container: MedusaContainer,
): Promise<ExampleShop> {
  // Medusa's own defaults: a sales channel and a publishable key linked to it
  await createDefaultsWorkflow(container).run();
  const { data: keys } = await container
    .resolve(ContainerRegistrationKeys.QUERY)
    .graph({
      entity: "api_key",
      fields: ["token", "sales_channels_link.sales_channel_id"],
      filters: { type: "publishable" },
    });
  const key = first(keys);
  const channelId = first(
    key.sales_channels_link as { sales_channel_id: string }[],
  ).sales_channel_id;
  const regions = await createRegionsWorkflow(container).run({
    input: {
      regions: [
        {
          name: "Germany",
          currency_code: "eur",
          countries: ["de"],
          payment_providers: [
            "pp_system_default",
            ...(CONFIG.stripePublishableKey === undefined
              ? []
              : ["pp_stripe_stripe"]),
          ],
        },
      ],
    },
  });
  const profileId = await createShipping(container, channelId);
  const common = {
    status: ProductStatus.PUBLISHED,
    thumbnail: `${CONFIG.pagesUrl}/share.png`,
    shipping_profile_id: profileId,
    sales_channels: [{ id: channelId }],
    options: [{ title: "Size", values: ["One"] }],
    variants: [
      {
        title: "One",
        options: { Size: "One" },
        manage_inventory: false,
        prices: [{ amount: 20, currency_code: "eur" }],
      },
    ],
  };
  const { result: products } = await createProductsWorkflow(container).run({
    input: {
      products: [
        {
          ...common,
          title: "Example product",
          description: "Shows how a product with one price looks.",
        },
        {
          ...common,
          title: "Example sold out",
          description: "Medusa counts this one, and there are none.",
          variants: common.variants.map((variant) => ({
            ...variant,
            manage_inventory: true,
          })),
        },
        {
          ...common,
          title: "Example by the metre",
          description: "Shows how a product cut to length looks.",
          metadata: { sold_by_length: true },
        },
        // Enough for a second page
        ...Array.from({ length: 11 }, (_none, index) => ({
          ...common,
          title: `More example ${index + 1}`,
        })),
      ],
    },
  });
  const variantOf = (title: string): string =>
    first(first(products.filter((product) => product.title === title)).variants)
      .id;
  return {
    publishableKey: key.token,
    regionId: first(regions.result).id,
    variantId: variantOf("Example product"),
    byLengthVariantId: variantOf("Example by the metre"),
  };
}

/**
 * Creates a warehouse that ships to Germany for a flat 5 EUR.
 * @param container Medusa container
 * @param channelId Sales channel the warehouse serves
 * @returns Shipping profile id for products
 */
async function createShipping(
  container: MedusaContainer,
  channelId: string,
): Promise<string> {
  const locations = await createStockLocationsWorkflow(container).run({
    input: {
      locations: [
        {
          name: "Warehouse",
          address: { address_1: "Street 1", country_code: "DE" },
        },
      ],
    },
  });
  const location = first(locations.result);
  await linkSalesChannelsToStockLocationWorkflow(container).run({
    input: { id: location.id, add: [channelId] },
  });
  const profiles = await createShippingProfilesWorkflow(container).run({
    input: { data: [{ name: "Example", type: "example" }] },
  });
  const profile = first(profiles.result);
  const set = await container
    .resolve(Modules.FULFILLMENT)
    .createFulfillmentSets({
      name: "Shipping",
      type: "shipping",
      service_zones: [
        {
          name: "Germany",
          geo_zones: [{ type: "country", country_code: "de" }],
        },
      ],
    });
  const stock = {
    [Modules.STOCK_LOCATION]: { stock_location_id: location.id },
  };
  await container.resolve(ContainerRegistrationKeys.LINK).create([
    {
      ...stock,
      [Modules.FULFILLMENT]: { fulfillment_provider_id: "manual_manual" },
    },
    { ...stock, [Modules.FULFILLMENT]: { fulfillment_set_id: set.id } },
  ]);
  await createShippingOptionsWorkflow(container).run({
    input: [
      {
        name: "Standard",
        price_type: "flat",
        provider_id: "manual_manual",
        service_zone_id: first(set.service_zones).id,
        shipping_profile_id: profile.id,
        type: { label: "Standard", description: "2-3 days", code: "standard" },
        prices: [{ currency_code: "eur", amount: 5 }],
      },
    ],
  });
  return profile.id;
}

/**
 * Entry point for `medusa exec ./src/scripts/example-shop.ts`.
 * @param args Given by Medusa
 * @param args.container Medusa container
 */
export default async function exampleShop({
  container,
}: {
  container: MedusaContainer;
}): Promise<void> {
  const existing = await container
    .resolve(Modules.PRODUCT)
    .listProducts({}, { take: 1 });
  if (existing.length > 0)
    throw new Error("This database already has products");
  await createExampleShop(container);
}
