import { medusaIntegrationTestRunner } from "@medusajs/test-utils";
import { createExampleShop } from "../src/scripts/example-shop";

jest.setTimeout(120_000);

const ADDRESS = {
  first_name: "Ada",
  last_name: "Example",
  address_1: "Street 1",
  postal_code: "10115",
  city: "Berlin",
  country_code: "de",
};

medusaIntegrationTestRunner({
  testSuite: ({ api, getContainer }) => {
    test("a cart becomes a paid-for order with product and shipping in the total", async () => {
      // Arrange
      const shop = await createExampleShop(getContainer());
      const store = {
        headers: { "x-publishable-api-key": shop.publishableKey },
      };
      const {
        data: { cart },
      } = await api.post(
        "/store/carts",
        {
          region_id: shop.regionId,
          email: "ada@example.com",
          shipping_address: ADDRESS,
          billing_address: ADDRESS,
        },
        store,
      );
      await api.post(
        `/store/carts/${cart.id}/line-items`,
        { variant_id: shop.variantId, quantity: 2 },
        store,
      );
      const {
        data: {
          shipping_options: [option],
        },
      } = await api.get(`/store/shipping-options?cart_id=${cart.id}`, store);
      await api.post(
        `/store/carts/${cart.id}/shipping-methods`,
        { option_id: option.id },
        store,
      );
      const {
        data: { payment_collection: payment },
      } = await api.post(
        "/store/payment-collections",
        { cart_id: cart.id },
        store,
      );
      await api.post(
        `/store/payment-collections/${payment.id}/payment-sessions`,
        { provider_id: "pp_system_default" },
        store,
      );

      // Act
      const { data: completed } = await api.post(
        `/store/carts/${cart.id}/complete`,
        {},
        store,
      );

      // Assert: 2 x 20 + 5 shipping
      expect(completed.type).toBe("order");
      const { data } = await api.get(
        `/store/orders/${completed.order.id}`,
        store,
      );
      expect(data.order).toMatchObject({
        email: "ada@example.com",
        total: 45,
        payment_status: "authorized",
      });
      expect(data.order.items).toEqual([
        expect.objectContaining({ variant_id: shop.variantId, quantity: 2 }),
      ]);
    });

    test("the server prices a cut piece, whatever the browser sends", async () => {
      // Arrange
      const shop = await createExampleShop(getContainer());
      const store = {
        headers: { "x-publishable-api-key": shop.publishableKey },
        validateStatus: (): boolean => true,
      };
      const {
        data: { cart },
      } = await api.post("/store/carts", { region_id: shop.regionId }, store);
      const url = `/store/carts/${cart.id}`;
      const piece = {
        variant_id: shop.byLengthVariantId,
        quantity: 1,
        length_cm: 150,
      };

      // Act
      const added = await api.post(`${url}/cut-items`, piece, store);
      const forgedPrice = await api.post(
        `${url}/cut-items`,
        { ...piece, unit_price: 1 },
        store,
      );
      const notByLength = await api.post(
        `${url}/cut-items`,
        { ...piece, variant_id: shop.variantId },
        store,
      );
      const item = `${url}/line-items/${added.data.cart?.items[0].id}`;
      const longerForFree = await api.post(
        item,
        { quantity: 1, metadata: { length_cm: 900 } },
        store,
      );
      const lengthWithoutPrice = await api.post(
        `${url}/line-items`,
        {
          variant_id: shop.byLengthVariantId,
          quantity: 1,
          metadata: { length_cm: 900 },
        },
        store,
      );
      const newCartWithLength = await api.post(
        "/store/carts",
        {
          region_id: shop.regionId,
          items: [
            {
              variant_id: shop.byLengthVariantId,
              quantity: 1,
              metadata: { length_cm: 900 },
            },
          ],
        },
        store,
      );
      const twoPieces = await api.post(item, { quantity: 2 }, store);

      // Assert: 20 per metre x 1.5
      expect(added.status).toBe(200);
      expect(added.data.cart.items).toEqual([
        expect.objectContaining({
          unit_price: 30,
          metadata: { length_cm: 150 },
        }),
      ]);
      const refused = {
        forgedPrice,
        notByLength,
        longerForFree,
        lengthWithoutPrice,
        newCartWithLength,
      };
      expect(
        Object.entries(refused)
          .filter(([, answer]) => answer.status !== 400)
          .map(([name]) => name),
      ).toEqual([]);
      expect(twoPieces.data.cart.items).toEqual([
        expect.objectContaining({
          quantity: 2,
          unit_price: 30,
          metadata: { length_cm: 150 },
        }),
      ]);

      // Reason: address and shipping make Medusa work the whole cart out again
      await api.post(
        url,
        { email: "ada@example.com", shipping_address: ADDRESS },
        store,
      );
      const { data: shipping } = await api.get(
        `/store/shipping-options?cart_id=${cart.id}`,
        store,
      );
      await api.post(
        `${url}/shipping-methods`,
        { option_id: shipping.shipping_options[0].id },
        store,
      );
      const { data: ready } = await api.get(url, store);
      expect(ready.cart).toMatchObject({
        item_total: 60,
        total: 65,
        items: [{ unit_price: 30 }],
      });
    });
  },
});
