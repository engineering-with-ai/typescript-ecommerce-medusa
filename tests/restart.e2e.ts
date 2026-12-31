import { execSync } from "child_process";
import { expect, test } from "@playwright/test";
import { goToPayment, signUp } from "./fixtures/customer";

test("order and sign-in are still there after the containers are recreated", async ({
  page,
}) => {
  test.setTimeout(180_000);
  // Arrange
  const email = await signUp(page);
  await goToPayment(page);
  await page.getByRole("button", { name: "Place order" }).click();
  await page.getByRole("heading", { name: /^Order \d+$/ }).waitFor();

  // Act
  execSync("docker compose --env-file secrets.env up -d --force-recreate", {
    stdio: "ignore",
  });

  // Assert
  await expect(async () => {
    await page.goto("/account");
    await expect(page.getByText(`Signed in as ${email}`)).toBeVisible();
  }).toPass({ timeout: 120_000 });
  await expect(page.getByRole("link", { name: /^Order \d+/ })).toHaveCount(1);
});
