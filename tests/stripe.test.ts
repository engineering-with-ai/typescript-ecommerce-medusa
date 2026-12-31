import { ContainerRegistrationKeys } from "@medusajs/framework/utils";
import { medusaIntegrationTestRunner } from "@medusajs/test-utils";
import type { ConfigType } from "../src/config";
import { createExampleShop } from "../src/scripts/example-shop";
import { cartToPay, showAnswers } from "./fixtures/cart";
import {
  startStripe,
  WEBHOOK_SECRET,
  type StripeStandIn,
} from "./fixtures/stripe";

jest.setTimeout(120_000);

// Switches Stripe on the way cfg.yml and secrets.env would
Object.assign(process.env, {
  STRIPE_API_KEY: "sk_test_stand_in",
  STRIPE_WEBHOOK_SECRET: WEBHOOK_SECRET,
});
jest.mock("../src/config", () => {
  const config =
    jest.requireActual<typeof import("../src/config")>("../src/config");
  return {
    ...config,
    loadConfig: (): ConfigType => ({
      ...config.loadConfig(),
      stripePublishableKey: "pk_test_stand_in",
    }),
  };
});

const STRIPE = "pp_stripe_stripe";

interface Answer {
  readonly status: number;
  readonly data: { type?: string; order: { id: string } };
}

medusaIntegrationTestRunner({
  testSuite: ({ api, getContainer }) => {
    let stripe: StripeStandIn;
    beforeAll(() => showAnswers(api));
    beforeEach(async () => (stripe = await startStripe(getContainer())));
    afterEach(() => stripe.stop());

    /** Every order there is, with what was really paid for it. */
    const orders = async (): Promise<unknown[]> => {
      const { data } = await getContainer()
        .resolve(ContainerRegistrationKeys.QUERY)
        .graph({
          entity: "order",
          fields: ["cart.id", "payment_collections.captured_amount"],
        });
      return data.map((order) => ({
        cartId: order.cart?.id,
        paid: Number(order.payment_collections?.[0]?.captured_amount),
      }));
    };

    const send = async ({
      body,
      signature,
    }: ReturnType<StripeStandIn["message"]>): Promise<void> =>
      api.post("/hooks/payment/stripe_stripe", body, {
        headers: {
          "content-type": "application/json",
          "stripe-signature": signature,
        },
      });

    /** Medusa handles a message 5 s after it came. */
    const untilHandled = async (count: number): Promise<void> => {
      for (let left = 40; left > 0 && (await orders()).length < count; left--)
        await new Promise((next) => setTimeout(next, 500));
      // Time for a second order that shouldn't be there
      await new Promise((next) => setTimeout(next, 2000));
    };

    test("Stripe's signed message makes one paid order, even if it comes twice and the customer never returns", async () => {
      const shop = await createExampleShop(getContainer());
      const { cartId, sessionId } = await cartToPay(api, shop, STRIPE);
      const message = stripe.message(stripe.pay(sessionId));

      await Promise.all([send(message), send(message)]);
      await untilHandled(1);
      await send(message);
      await new Promise((next) => setTimeout(next, 7000));

      expect(await orders()).toEqual([{ cartId, paid: 45 }]);
    });

    test("a forged message makes no order", async () => {
      const shop = await createExampleShop(getContainer());
      const forged = await cartToPay(api, shop, STRIPE);
      const real = await cartToPay(api, shop, STRIPE);

      // Reason: both are paid at Stripe, so only the signature makes the difference
      await send(stripe.message(stripe.pay(forged.sessionId), "whsec_guessed"));
      await send(stripe.message(stripe.pay(real.sessionId)));
      await untilHandled(1);

      expect(await orders()).toEqual([{ cartId: real.cartId, paid: 45 }]);
    });

    test("a customer who returns gets the order only if Stripe says it's paid", async () => {
      const shop = await createExampleShop(getContainer());
      const { cartId, sessionId } = await cartToPay(api, shop, STRIPE);
      const complete = async (): Promise<Answer> =>
        api.post(
          `/store/carts/${cartId}/complete`,
          {},
          {
            headers: { "x-publishable-api-key": shop.publishableKey },
            validateStatus: () => true,
          },
        );

      const tooEarly = await complete();
      const nothingYet = await orders();
      const payment = stripe.pay(sessionId);
      const returned = await complete();
      await send(stripe.message(payment));
      await untilHandled(2); // there's no second one, so this waits long enough for the message
      const again = await complete();

      expect(tooEarly.status).toBe(400);
      expect(nothingYet).toEqual([]);
      expect(returned.data.type).toBe("order");
      expect(again.data.order.id).toBe(returned.data.order.id);
      expect(await orders()).toEqual([{ cartId, paid: 45 }]);
    });

    test("the browser can't change how Stripe takes the money", async () => {
      const shop = await createExampleShop(getContainer());
      const { collectionId } = await cartToPay(api, shop, STRIPE);

      const answer: Answer = await api.post(
        `/store/payment-collections/${collectionId}/payment-sessions`,
        // Only reserves the money, so there'd be an order nobody has paid
        { provider_id: STRIPE, data: { capture_method: "manual" } },
        {
          headers: { "x-publishable-api-key": shop.publishableKey },
          validateStatus: () => true,
        },
      );

      expect(answer.status).toBe(400);
      expect(stripe.captureMethods()).toEqual(["automatic"]);
    });
  },
});
