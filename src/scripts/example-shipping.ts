import type { MedusaContainer } from "@medusajs/framework/types";
import { ContainerRegistrationKeys, Modules } from "@medusajs/framework/utils";
import {
  createShippingOptionsWorkflow,
  createShippingProfilesWorkflow,
  createStockLocationsWorkflow,
  linkSalesChannelsToStockLocationWorkflow,
} from "@medusajs/medusa/core-flows";
import { first } from "../first";

/**
 * Creates a warehouse that ships to Germany and the USA for a flat 5 EUR.
 * @param container Medusa container
 * @param channelId Sales channel the warehouse serves
 * @returns Shipping profile id for products
 */
export async function createShipping(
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
          name: "Germany and USA",
          geo_zones: [
            { type: "country", country_code: "de" },
            { type: "country", country_code: "us" },
          ],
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
