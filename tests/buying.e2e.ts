import { expect, test } from "@playwright/test";
import { goToPayment, signIn, signUp } from "./fixtures/customer";

test("a new customer buys something and is still signed in after a reload", async ({
  page,
}) => {
  // Arrange
  const email = await signUp(page);
  await page.getByRole("button", { name: "Sign out" }).click();
  await signIn(page, email);

  // Act: 20 + 5 shipping
  await goToPayment(page);
  await expect(page.getByTestId("total")).toHaveText("€25.00");
  await page.getByRole("button", { name: "Place order" }).click();

  // Assert
  await expect(
    page.getByRole("heading", { name: /^Order \d+$/ }),
  ).toBeVisible();
  await expect(page.getByTestId("total")).toHaveText("€25.00");
  await page.goto("/account");
  await page.reload();
  await expect(page.getByText(`Signed in as ${email}`)).toBeVisible();
  await expect(page.getByRole("link", { name: /^Order \d+/ })).toHaveCount(1);
  // Reason: a token in localStorage is readable by any script on the page
  const stored = await page.evaluate(() => JSON.stringify({ ...localStorage }));
  expect(stored).not.toMatch(/token|eyJ/);
});

test("a cut piece costs its length, worked out by the server", async ({
  page,
}) => {
  await page.goto("/");
  await page.getByRole("link", { name: "Example by the metre" }).click();
  await page.getByLabel("Length in cm").fill("150");
  await page.getByRole("button", { name: "Add to cart" }).click();

  await expect(page.getByTestId("total")).toHaveText("€30.00");
});

test("signing out leaves nothing for the next person at this computer", async ({
  page,
}) => {
  await signUp(page);
  await goToPayment(page);
  await page.goto("/account");
  await page.getByRole("button", { name: "Sign out" }).click();
  await page.getByRole("form", { name: "Sign in" }).waitFor();

  await page.goto("/checkout");

  await expect(
    page.getByRole("heading", { name: "Your cart is empty" }),
  ).toBeVisible();
});

test("only a country with states asks for one, and then it's required", async ({
  page,
}) => {
  // Arrange
  const payment = page.getByRole("heading", { name: "Shipping and payment" });
  await signUp(page);
  await goToPayment(page);
  await payment.waitFor();
  await page.goto("/checkout");
  const country = page.getByLabel("Country");
  const state = page.getByLabel("State or province");
  const next = page.getByRole("button", { name: "Continue" });
  await expect(country).toHaveValue("de");
  await expect(state).toHaveCount(0);

  // Act and assert: no state, no next step
  await country.selectOption("United States");
  await next.click();
  await expect(state).toHaveJSProperty("validity.valueMissing", true);

  await state.selectOption("California");
  await next.click();
  await payment.waitFor();
  await page.goto("/checkout");
  await expect(country).toHaveValue("us");
  await expect(state).toHaveValue("us-ca");

  // The old state must not stay behind in another country
  await country.selectOption("Germany");
  await next.click();
  await payment.waitFor();
  await page.goto("/checkout");
  await country.selectOption("United States");
  await expect(state).toHaveValue("");
});
