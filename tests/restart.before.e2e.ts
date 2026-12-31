import { test } from "@playwright/test";
import { SIGNED_IN } from "../playwright.config";
import { goToPayment, signUp } from "./fixtures/customer";

test("a customer buys something", async ({ page }) => {
  await signUp(page);
  await goToPayment(page);
  await page.getByRole("button", { name: "Place order" }).click();
  await page.getByRole("heading", { name: /^Order \d+$/ }).waitFor();

  await page.context().storageState({ path: SIGNED_IN });
});
