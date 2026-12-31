import { expect, test } from "@playwright/test";

test("order and sign-in are still there after the containers are recreated", async ({
  page,
}) => {
  test.setTimeout(150_000);

  await expect(async () => {
    await page.goto("/account");
    await expect(page.getByText("Signed in as")).toBeVisible();
  }).toPass({ timeout: 120_000 });

  await expect(page.getByRole("link", { name: /^Order \d+/ })).toHaveCount(1);
});
