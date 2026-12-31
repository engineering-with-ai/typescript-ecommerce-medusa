import type { Page } from "@playwright/test";

const PASSWORD = "a-long-password";

/**
 * Creates an account through the page. Leaves the customer signed in.
 * @param page Browser page
 * @returns The customer's email
 */
export async function signUp(page: Page): Promise<string> {
  const email = `ada-${crypto.randomUUID()}@example.com`;
  await page.goto("/account");
  await submitCredentials(page, "Create account", email);
  await page.getByText(`Signed in as ${email}`).waitFor();
  return email;
}

/**
 * Signs in through the page.
 * @param page Browser page showing the account
 * @param email From signUp
 */
export async function signIn(page: Page, email: string): Promise<void> {
  await submitCredentials(page, "Sign in", email);
  await page.getByText(`Signed in as ${email}`).waitFor();
}

/**
 * Fills one of the two account forms.
 * @param page Browser page showing the account
 * @param form Name of the form
 * @param email Email to use
 */
async function submitCredentials(
  page: Page,
  form: string,
  email: string,
): Promise<void> {
  const credentials = page.getByRole("form", { name: form });
  await credentials.getByLabel("Email").fill(email);
  await credentials.getByLabel("Password").fill(PASSWORD);
  await credentials.getByRole("button").click();
}

/**
 * Goes from the start page to the last step of the checkout.
 * @param page Browser page of a signed-in customer
 */
export async function goToPayment(page: Page): Promise<void> {
  await page.goto("/");
  await page.getByRole("link", { name: "Example product" }).click();
  await page.getByRole("button", { name: "Add to cart" }).click();
  await page.getByRole("link", { name: "Checkout" }).click();
  await page.getByLabel("First name").fill("Ada");
  await page.getByLabel("Last name").fill("Example");
  await page.getByLabel("Address").fill("Street 1");
  await page.getByLabel("Postal code").fill("10115");
  await page.getByLabel("City").fill("Berlin");
  await page.getByLabel("Country").selectOption("Germany");
  await page.getByRole("button", { name: "Continue" }).click();
}
