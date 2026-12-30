import type { MedusaContainer } from "@medusajs/framework/types";
import { ContainerRegistrationKeys, Modules, ProductStatus } from "@medusajs/framework/utils";
import {
  createApiKeysWorkflow,
  createProductsWorkflow,
  createRegionsWorkflow,
  createSalesChannelsWorkflow,
  createShippingOptionsWorkflow,
  createShippingProfilesWorkflow,
  createStockLocationsWorkflow,
  linkSalesChannelsToApiKeyWorkflow,
  linkSalesChannelsToStockLocationWorkflow,
} from "@medusajs/medusa/core-flows";

export interface TestShop {
  readonly publishableKey: string;
  readonly regionId: string;
  readonly variantId: string;
  readonly byLengthVariantId: string;
}

/**
 * Fills an empty database with the least a shop needs to sell one product.
 * @param container Medusa container of the running app
 * @returns Ids the storefront would know
 */
export async function createTestShop(container: MedusaContainer): Promise<TestShop> {
  const { result: [channel] } = await createSalesChannelsWorkflow(container).run({
    input: { salesChannelsData: [{ name: "Web" }] },
  });
  const { result: [key] } = await createApiKeysWorkflow(container).run({
    input: { api_keys: [{ title: "Web", type: "publishable", created_by: "" }] },
  });
  await linkSalesChannelsToApiKeyWorkflow(container).run({ input: { id: key.id, add: [channel.id] } });
  const { result: [region] } = await createRegionsWorkflow(container).run({
    input: {
      regions: [{ name: "Test", currency_code: "eur", countries: ["de"], payment_providers: ["pp_system_default"] }],
    },
  });
  const profileId = await createShipping(container, channel.id);
  const common = {
    status: ProductStatus.PUBLISHED,
    shipping_profile_id: profileId,
    sales_channels: [{ id: channel.id }],
    options: [{ title: "Size", values: ["One"] }],
    variants: [
      { title: "One", options: { Size: "One" }, manage_inventory: false, prices: [{ amount: 20, currency_code: "eur" }] },
    ],
  };
  const { result: products } = await createProductsWorkflow(container).run({
    input: {
      products: [
        { ...common, title: "Example product" },
        { ...common, title: "Example by the metre", metadata: { sold_by_length: true } },
      ],
    },
  });
  const [piece, byLength] = ["Example product", "Example by the metre"].map(
    (title) => products.find((product) => product.title === title)!.variants[0].id,
  );
  return { publishableKey: key.token, regionId: region.id, variantId: piece, byLengthVariantId: byLength };
}

/**
 * Creates a warehouse that ships to Germany for a flat 5 EUR.
 * @param container Medusa container
 * @param channelId Sales channel the warehouse serves
 * @returns Shipping profile id for products
 */
async function createShipping(container: MedusaContainer, channelId: string): Promise<string> {
  const link = container.resolve(ContainerRegistrationKeys.LINK);
  const { result: [location] } = await createStockLocationsWorkflow(container).run({
    input: { locations: [{ name: "Warehouse", address: { address_1: "Street 1", country_code: "DE" } }] },
  });
  await linkSalesChannelsToStockLocationWorkflow(container).run({ input: { id: location.id, add: [channelId] } });
  const { result: [profile] } = await createShippingProfilesWorkflow(container).run({
    input: { data: [{ name: "Default", type: "default" }] },
  });
  const set = await container.resolve(Modules.FULFILLMENT).createFulfillmentSets({
    name: "Shipping",
    type: "shipping",
    service_zones: [{ name: "Germany", geo_zones: [{ type: "country", country_code: "de" }] }],
  });
  await link.create([
    { [Modules.STOCK_LOCATION]: { stock_location_id: location.id }, [Modules.FULFILLMENT]: { fulfillment_provider_id: "manual_manual" } },
    { [Modules.STOCK_LOCATION]: { stock_location_id: location.id }, [Modules.FULFILLMENT]: { fulfillment_set_id: set.id } },
  ]);
  await createShippingOptionsWorkflow(container).run({
    input: [
      {
        name: "Standard",
        price_type: "flat",
        provider_id: "manual_manual",
        service_zone_id: set.service_zones[0].id,
        shipping_profile_id: profile.id,
        type: { label: "Standard", description: "2-3 days", code: "standard" },
        prices: [{ currency_code: "eur", amount: 5 }],
      },
    ],
  });
  return profile.id;
}
