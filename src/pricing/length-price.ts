/**
 * Price of a piece cut from goods sold by the metre.
 * @param pricePerMetre Variant price from the database
 * @param lengthCm Length in whole centimetres
 * @param currencyCode ISO code, decides how many decimals the price has
 * @returns Price of one piece, rounded to the currency's smallest unit
 */
export function lengthPrice(
  pricePerMetre: number,
  lengthCm: number,
  currencyCode: string,
): number {
  const decimals = new Intl.NumberFormat("en", {
    style: "currency",
    currency: currencyCode,
  }).resolvedOptions().maximumFractionDigits;
  return Number(((pricePerMetre * lengthCm) / 100).toFixed(decimals));
}
