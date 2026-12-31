import type { APIRequestContext } from "@playwright/test";
import { parseConfig } from "../../src/config";
import { first } from "../../src/first";
import * as fs from "fs";

const { apiUrl } = parseConfig(fs.readFileSync("cfg.yml", "utf8"), "e2e");
// tests/browsers.sh creates this one, in a shop that's thrown away afterwards
const ADMIN = { email: "admin@example.com", password: "e2e-password" };

/**
 * Changes a product's price the way the admin page does.
 * @param request Playwright's HTTP client
 * @param handle Product with one variant
 * @param amount New price in euros
 */
export async function changePrice(
  request: APIRequestContext,
  handle: string,
  amount: number,
): Promise<void> {
  const signIn = await request.post(`${apiUrl}/auth/user/emailpass`, {
    data: ADMIN,
  });
  const { token } = (await signIn.json()) as { token: string };
  const headers = { Authorization: `Bearer ${token}` };
  const found = await request.get(`${apiUrl}/admin/products?handle=${handle}`, {
    headers,
  });
  const { products } = (await found.json()) as {
    products: { id: string; variants: { id: string }[] }[];
  };
  const product = first(products);
  const answer = await request.post(
    `${apiUrl}/admin/products/${product.id}/variants/${first(product.variants).id}`,
    { headers, data: { prices: [{ currency_code: "eur", amount }] } },
  );
  if (!answer.ok()) throw new Error(await answer.text());
}
