import { expect, test } from "@playwright/test";
import { goToPayment, signUp } from "./fixtures/customer";
import { pretendStripeIsOn } from "./fixtures/stripe-browser";

test("without a key there's no Stripe: no choice and no request", async ({
  page,
}) => {
  const requests: string[] = [];
  page.on("request", (request) => requests.push(request.url()));

  await signUp(page);
  await goToPayment(page);

  await expect(page.getByRole("button", { name: "Place order" })).toBeVisible();
  await expect(page.getByRole("button", { name: "Pay online" })).toHaveCount(0);
  expect(requests.filter((url) => url.includes("stripe.com"))).toEqual([]);
});

test("with a key the customer pays at Stripe and comes back to the order", async ({
  page,
}) => {
  await pretendStripeIsOn(page);
  const requests: string[] = [];
  page.on("request", (request) => requests.push(request.url()));
  await signUp(page);
  await goToPayment(page);
  // Stripe only comes in when somebody wants to pay with it
  const early = requests.filter((url) => url.includes("stripe.com"));

  await page.getByRole("button", { name: "Pay online" }).click();
  await expect(
    page.getByText("Card form for pi_1_secret with pk_test_stand_in"),
  ).toBeVisible();
  await page.getByRole("button", { name: "Pay €25.00" }).click();

  expect(early).toEqual([]);
  await expect(
    page.getByRole("heading", { name: /^Order \d+$/ }),
  ).toBeVisible();
  await page.goto("/cart");
  await expect(
    page.getByRole("heading", { name: "Your cart is empty" }),
  ).toBeVisible();
});

test("a customer who comes back too early can look again, and keeps the cart", async ({
  page,
}) => {
  await signUp(page);
  await goToPayment(page);

  // Nothing was paid: this address is all somebody would need to try
  await page.goto(
    "/checkout/paid?payment_intent=pi_1&redirect_status=succeeded",
  );

  await expect(page.getByRole("alert")).toContainText("isn't confirmed yet");
  await expect(page.getByRole("link", { name: "Look again" })).toBeVisible();
  await page.goto("/account");
  await expect(page.getByRole("link", { name: /^Order \d+/ })).toHaveCount(0);
  await page.goto("/cart");
  await expect(page.getByRole("link", { name: "Checkout" })).toBeVisible();
});
