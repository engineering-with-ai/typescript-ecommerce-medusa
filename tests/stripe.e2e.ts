import { expect, test } from "@playwright/test";
import { goToPayment, signUp } from "./fixtures/customer";
import { pretendStripeIsOn, refuse } from "./fixtures/stripe-browser";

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

test("a customer who paid for something that's gone hears it, and that the money comes back", async ({
  page,
}) => {
  await signUp(page);
  await goToPayment(page);
  await refuse(page, "POST", "**/store/carts/*/complete", {
    type: "not_allowed",
    message: "Not enough stock available for item iitem_1 at location sloc_1",
  });
  await refuse(page, "DELETE", "**/store/carts/*/line-items/*", {
    type: "not_allowed",
    code: "payment_session_already_paid",
    message: "PaymentIntent pi_1 succeeded and wasn't refunded",
  });

  await page.goto("/checkout/paid");
  await expect(page.getByRole("alert")).toHaveText(
    "Sorry, something in your cart is sold out, so there's no order. If you've already paid, you get all of it back.",
  );
  await expect(page.getByRole("link", { name: "Look again" })).toHaveCount(0);

  // The money isn't back yet, so Medusa keeps the cart as it is
  await page.getByRole("link", { name: "Back to cart" }).click();
  await page.getByRole("button", { name: "Remove Example product" }).click();
  await expect(page.getByRole("alert")).toHaveText(
    "We're still checking your payment. Please try again in a minute.",
  );
});
