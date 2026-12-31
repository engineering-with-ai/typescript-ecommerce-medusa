/**
 * Writes a price the same way on the server and in the browser.
 * @param amount Amount in the currency's main unit
 * @param currencyCode ISO code
 * @returns For example "€20.00"
 */
export function formatPrice(amount: number, currencyCode: string): string {
  return new Intl.NumberFormat("en", {
    style: "currency",
    currency: currencyCode,
  }).format(amount);
}
