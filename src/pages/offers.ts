import type { HttpTypes } from "@medusajs/types";
import type { MetaDescriptor } from "react-router";

/** One thing to buy. The page and the search engines both read it, so they can't disagree. */
export interface Offer {
  readonly variant: HttpTypes.StoreProductVariant;
  readonly amount: number;
  readonly currency: string;
  readonly inStock: boolean;
}

/**
 * Tells if a product is sold by length, with a price per metre.
 * @param product From findProducts
 * @returns True if the customer enters a length
 */
export const isSoldByLength = (product: HttpTypes.StoreProduct): boolean =>
  product.metadata?.sold_by_length === true;

/**
 * Lists what can be bought of a product. Variants without a price can't.
 * @param product From findProducts
 * @returns One offer per variant
 */
export function offersOf(product: HttpTypes.StoreProduct): Offer[] {
  return (product.variants ?? []).flatMap((variant) => {
    const price = variant.calculated_price;
    if (price?.calculated_amount == null || price.currency_code == null)
      return [];
    return {
      variant,
      amount: price.calculated_amount,
      currency: price.currency_code,
      inStock:
        variant.manage_inventory !== true ||
        variant.allow_backorder === true ||
        (variant.inventory_quantity ?? 0) > 0,
    };
  });
}

/**
 * Describes a product as schema.org data, for prices and stock in search results.
 * @param product From findProducts
 * @param address Full address of the product page
 * @returns JSON-LD tag for the head. React Router escapes it
 */
export function productData(
  product: HttpTypes.StoreProduct,
  address: string,
): MetaDescriptor {
  return {
    "script:ld+json": {
      "@context": "https://schema.org",
      "@type": "Product",
      name: product.title,
      description: product.description ?? undefined,
      image: product.thumbnail ?? undefined,
      offers: offersOf(product).map((offer) => ({
        "@type": "Offer",
        name: offer.variant.title ?? undefined,
        sku: offer.variant.sku ?? undefined,
        url: address,
        availability: `https://schema.org/${offer.inStock ? "InStock" : "OutOfStock"}`,
        ...priceOf(offer, isSoldByLength(product)),
      })),
    },
  };
}

/**
 * Writes the price the way schema.org wants it.
 * @param offer From offersOf
 * @param perMetre True if the price is for one metre
 * @returns Properties of a schema.org Offer
 */
function priceOf(
  offer: Offer,
  perMetre: boolean,
): Record<string, string | number | object> {
  const price = {
    price: offer.amount,
    priceCurrency: offer.currency.toUpperCase(),
  };
  if (!perMetre) return price;
  return {
    priceSpecification: {
      "@type": "UnitPriceSpecification",
      ...price,
      // MTR is the metre in UN/CEFACT's list, which schema.org uses
      referenceQuantity: {
        "@type": "QuantitativeValue",
        value: 1,
        unitCode: "MTR",
      },
    },
  };
}
