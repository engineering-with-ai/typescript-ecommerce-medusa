import { createTaxRegionsWorkflow } from "@medusajs/medusa/core-flows";
import { medusaIntegrationTestRunner } from "@medusajs/test-utils";
import { first } from "../src/first";
import type STATES from "../src/pages/states.json";
import { createExampleShop } from "../src/scripts/example-shop";
import { ADDRESS, cartToPay, showAnswers } from "./fixtures/cart";

jest.setTimeout(120_000);

medusaIntegrationTestRunner({
  testSuite: ({ api, getContainer }) => {
    beforeAll(() => showAnswers(api));

    test("a cart becomes a paid-for order with product and shipping in the total", async () => {
      // Arrange
      const shop = await createExampleShop(getContainer());
      const store = {
        headers: { "x-publishable-api-key": shop.publishableKey },
      };
      const { cartId } = await cartToPay(api, shop, "pp_system_default");

      // Act
      const { data: completed } = await api.post(
        `/store/carts/${cartId}/complete`,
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

    test("the state decides the tax, and is gone when the country changes", async () => {
      // Arrange: 10% in California only, with the code the admin uses for it
      const container = getContainer();
      const shop = await createExampleShop(container);
      const store = {
        headers: { "x-publishable-api-key": shop.publishableKey },
      };
      const regions = await createTaxRegionsWorkflow(container).run({
        input: [{ country_code: "us", provider_id: "tp_system" }],
      });
      await createTaxRegionsWorkflow(container).run({
        input: [
          {
            country_code: "us",
            province_code: "US-CA",
            parent_id: first(regions.result).id,
            default_tax_rate: { name: "Sales tax", code: "ca", rate: 10 },
          },
        ],
      });
      const { cartId } = await cartToPay(api, shop, "pp_system_default");
      const taxFor = async (place: object): Promise<object> => {
        const { data } = await api.post(
          `/store/carts/${cartId}`,
          { shipping_address: { ...ADDRESS, ...place } },
          store,
        );
        const { tax_total, shipping_address } = data.cart;
        return { tax: tax_total, province: shipping_address.province };
      };

      // Act
      const california = await taxFor({
        country_code: "us",
        province: "us-ca" satisfies keyof (typeof STATES)["us"],
      });
      const germany = await taxFor({ country_code: "de" });

      // Assert: 10% of 2 x 20 + 5 shipping
      expect(california).toEqual({ tax: 4.5, province: "us-ca" });
      expect(germany).toEqual({ tax: 0, province: null });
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
