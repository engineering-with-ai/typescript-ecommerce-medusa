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
