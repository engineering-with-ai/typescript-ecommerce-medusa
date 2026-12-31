import type { HttpTypes } from "@medusajs/types";
import type { Page } from "@playwright/test";

const STRIPE = "pp_stripe_stripe";

/** Stripe.js as our page uses it. "Paying" goes straight to the return address, as a bank would. */
const STRIPE_JS = `
  window.Stripe = (key) => ({
    elements: ({ clientSecret }) => ({
      create: () => ({
        mount: (box) => { box.textContent = "Card form for " + clientSecret + " with " + key; },
        on: () => {}, off: () => {}, update: () => {}, destroy: () => {},
      }),
      update: () => {},
    }),
    confirmPayment: async ({ confirmParams }) => {
      location.href = confirmParams.return_url + "?payment_intent=pi_1";
    },
    createToken: () => {}, createPaymentMethod: () => {}, confirmCardPayment: () => {},
  });
`;

/**
 * Lets Medusa refuse something, with an answer that tests/stripe.test.ts got from the real one.
 * @param page Browser page
 * @param method Kind of request to refuse
 * @param path Address to refuse, as a pattern
 * @param json Medusa's answer
 */
export async function refuse(
  page: Page,
  method: string,
  path: string,
  json: { type: string; code?: string; message: string },
): Promise<void> {
  await page.route(path, async (route) => {
    if (route.request().method() !== method) {
      await route.fallback();
      return;
    }
    await route.fulfill({
      status: 400,
      headers: {
        "access-control-allow-origin": new URL(page.url()).origin,
        "access-control-allow-credentials": "true",
      },
      json,
    });
  });
}

/**
 * Makes the shop look like Stripe is on, without a key and without Stripe.
 * Everything else stays real: the order is made by Medusa, with its manual payment underneath.
 * @param page Browser page, before its first address
 */
export async function pretendStripeIsOn(page: Page): Promise<void> {
  await page.route("https://js.stripe.com/**", (route) =>
    route.fulfill({ contentType: "text/javascript", body: STRIPE_JS }),
  );
  // The server puts it there with stripePublishableKey in cfg.yml. Set before any script of the page runs
  await page.addInitScript(() => {
    new MutationObserver(() => {
      document.documentElement.dataset.stripePublishableKey =
        "pk_test_stand_in";
    }).observe(document, { childList: true });
  });
  await page.route("**/store/payment-providers?*", async (route) => {
    const response = await route.fetch();
    const { payment_providers } =
      (await response.json()) as HttpTypes.StorePaymentProviderListResponse;
    await route.fulfill({
      response,
      json: { payment_providers: [...payment_providers, { id: STRIPE }] },
    });
  });
  await page.route("**/payment-sessions", async (route) => {
    const { provider_id } = route.request().postDataJSON() as {
      provider_id: string;
    };
    if (provider_id !== STRIPE) {
      await route.fallback();
      return;
    }
    const response = await route.fetch({
      postData: { provider_id: "pp_system_default" },
    });
    const session = {
      provider_id: STRIPE,
      data: { client_secret: "pi_1_secret" },
    };
    await route.fulfill({
      response,
      json: { payment_collection: { payment_sessions: [session] } },
    });
  });
}
