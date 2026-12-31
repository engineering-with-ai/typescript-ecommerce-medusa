import { medusaIntegrationTestRunner } from "@medusajs/test-utils";
import type { ConfigType } from "../src/config";
import {
  createExampleShop,
  type ExampleShop,
} from "../src/scripts/example-shop";
import {
  cartToPay,
  paidOrders,
  showAnswers,
  stockForOneCart,
} from "./fixtures/cart";
import {
  startStripe,
  WEBHOOK,
  WEBHOOK_SECRET,
  type StripeMessage,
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
      // Reason: Medusa's in-memory engine can break off a rollback on a busy machine, and then
      // nobody gets a refund (medusajs/medusa#17161). Production runs on Valkey, so does this
      redisUrl: process.env.TEST_REDIS_URL,
    }),
  };
});

const STRIPE = "pp_stripe_stripe";
// src/pages/shop.client.ts goes by these two
const SOLD_OUT = /^Not enough stock/;
const STILL_PAYING = "payment_session_already_paid";
const seconds = async (count: number): Promise<void> =>
  new Promise((next) => setTimeout(next, count * 1000));

interface Answer {
  readonly status: number;
  readonly data: {
    readonly type?: string;
    readonly code?: string;
    readonly message?: string;
    readonly order: { readonly id: string };
  };
}

medusaIntegrationTestRunner({
  testSuite: ({ api, getContainer }) => {
    let stripe: StripeStandIn;
    beforeAll(() => showAnswers(api));
    beforeEach(async () => (stripe = await startStripe(getContainer())));
    afterEach(() => stripe.stop());

    const orders = async (): Promise<unknown[]> => paidOrders(getContainer());

    const send = async (message: StripeMessage): Promise<void> =>
      api.post(WEBHOOK, message.body, { headers: message.headers });

    /** Requests from a shopper's browser. A refusal is an answer, not an error. */
    const from = (shop: ExampleShop): object => ({
      headers: { "x-publishable-api-key": shop.publishableKey },
      validateStatus: () => true,
    });

    /** The customer is back from Stripe, and the page asks for the order. */
    const comeBack = async (
      shop: ExampleShop,
      cartId: string,
    ): Promise<Answer> =>
      api.post(`/store/carts/${cartId}/complete`, {}, from(shop));

    /** Medusa handles a message 5 s after it came. */
    const untilHandled = async (count: number): Promise<void> => {
      for (let left = 40; left > 0 && (await orders()).length < count; left--)
        await seconds(0.5);
      // Time for a second order that shouldn't be there
      await seconds(2);
    };

    test("Stripe's signed message makes one paid order, even if it comes twice and the customer never returns", async () => {
      const shop = await createExampleShop(getContainer());
      const { cartId, sessionId } = await cartToPay(api, shop, STRIPE);
      const message = stripe.message(stripe.pay(sessionId));

      await Promise.all([send(message), send(message)]);
      await untilHandled(1);
      await send(message);
      await seconds(7);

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

      const tooEarly = await comeBack(shop, cartId);
      const nothingYet = await orders();
      const payment = stripe.pay(sessionId);
      const returned = await comeBack(shop, cartId);
      await send(stripe.message(payment));
      await untilHandled(2); // there's no second one, so this waits long enough for the message
      const again = await comeBack(shop, cartId);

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
        from(shop),
      );

      expect(answer.status).toBe(400);
      expect(stripe.captureMethods()).toEqual(["automatic"]);
    });

    test("two people pay for the last one: one order, and the other gets the money back once", async () => {
      const example = await createExampleShop(getContainer());
      await stockForOneCart(getContainer(), example.soldOutVariantId);
      const shop = { ...example, variantId: example.soldOutVariantId };
      const lucky = await cartToPay(api, shop, STRIPE);
      const returns = await cartToPay(api, shop, STRIPE);
      const staysAway = await cartToPay(api, shop, STRIPE);
      stripe.pay(lucky.sessionId);
      const paid = [returns, staysAway].map(({ sessionId }) =>
        stripe.pay(sessionId),
      );
      const refunds = paid.map(({ id }) => ({ payment: id, amount: 4500 }));
      const remove = async (): Promise<Answer> => {
        const url = `/store/carts/${returns.cartId}`;
        const { data } = await api.get(url, from(shop));
        return api.delete(
          `${url}/line-items/${data.cart.items[0].id}`,
          from(shop),
        );
      };

      // Act: one comes back before Stripe's message, empties the cart and tries again. One never comes back
      await comeBack(shop, lucky.cartId);
      const soldOut = await comeBack(shop, returns.cartId);
      const removedTooEarly = await remove();
      const beforeTheMessage = [...stripe.refunds()];
      for (const payment of paid) await send(stripe.message(payment));
      await seconds(9);
      const afterTheMessage = [...stripe.refunds()];
      for (const payment of paid) await send(stripe.message(payment));
      await seconds(8);
      await comeBack(shop, returns.cartId);
      const removed = await remove();

      // Assert
      expect(soldOut.status).toBe(400);
      expect(soldOut.data.message).toMatch(SOLD_OUT);
      expect(beforeTheMessage).toEqual([]);
      expect(afterTheMessage).toEqual(refunds);
      expect(stripe.refunds()).toEqual(refunds);
      // Reason: without its payment session, the message would find nobody to pay back
      expect(removedTooEarly.data.code).toBe(STILL_PAYING);
      expect(removed.status).toBe(200);
      expect(await orders()).toEqual([{ cartId: lucky.cartId, paid: 45 }]);
    });
  },
});
